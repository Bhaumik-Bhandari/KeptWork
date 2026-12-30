import fs from 'node:fs';
import path from 'node:path';
import { runGit } from './git.js';
import type { GateResult } from './types.js';

export const DEFAULT_MAX_COPY_BYTES = 500 * 1024 * 1024; // 500 MB per spec 6.2

export type GateOptions = {
  maxBytes?: number;
};

function hasFilterAttribute(content: string): boolean {
  const lines = content.split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) {
      continue;
    }
    if (/(?:^|\s)filter=[^\s]+/.test(line)) {
      return true;
    }
  }
  return false;
}

function directorySizeBytes(dirPath: string, skipNames: Set<string> = new Set()): number {
  let total = 0;
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dirPath, { withFileTypes: true });
  } catch {
    return 0;
  }
  for (const entry of entries) {
    if (skipNames.has(entry.name)) {
      continue;
    }
    const full = path.join(dirPath, entry.name);
    if (entry.isSymbolicLink()) {
      continue;
    }
    if (entry.isDirectory()) {
      total += directorySizeBytes(full);
    } else if (entry.isFile()) {
      try {
        total += fs.statSync(full).size;
      } catch {
        // Ignore transient or unreadable files while estimating.
      }
    }
  }
  return total;
}

function isInsideRoot(candidate: string, rootReal: string): boolean {
  const rel = path.relative(rootReal, candidate);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

function findEscapingSymlinks(repoRoot: string, relPaths: readonly string[]): string[] {
  const rootReal = fs.realpathSync(repoRoot);
  const escaping: string[] = [];

  for (const relPath of relPaths) {
    if (!relPath) {
      continue;
    }
    const full = path.join(repoRoot, relPath);
    let stat: fs.Stats;
    try {
      stat = fs.lstatSync(full);
    } catch {
      continue;
    }
    if (!stat.isSymbolicLink()) {
      continue;
    }
    try {
      const targetReal = fs.realpathSync(full);
      if (!isInsideRoot(targetReal, rootReal)) {
        escaping.push(relPath);
      }
    } catch {
      // Broken symlink: check resolved raw target against rootReal.
      try {
        const rawTarget = fs.readlinkSync(full);
        const resolved = path.resolve(path.dirname(full), rawTarget);
        if (!isInsideRoot(resolved, rootReal)) {
          escaping.push(relPath);
        }
      } catch {
        escaping.push(relPath);
      }
    }
  }

  return escaping;
}

async function listCandidateWorkingFiles(repoRoot: string): Promise<string[]> {
  const res = await runGit(['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
    cwd: repoRoot,
    allowFailure: true,
  });
  if (res.exitCode !== 0) {
    return [];
  }
  const seen = new Set<string>();
  for (const entry of res.stdout.split('\0')) {
    if (entry) {
      seen.add(entry);
    }
  }
  return [...seen];
}

function findAllGitAttributesFiles(repoRoot: string, relPaths: readonly string[], gitDir: string): string[] {
  const files: string[] = [];
  const infoAttrs = path.join(gitDir, 'info', 'attributes');
  if (fs.existsSync(infoAttrs)) {
    files.push(infoAttrs);
  }
  for (const rel of relPaths) {
    if (path.basename(rel) === '.gitattributes') {
      const full = path.join(repoRoot, rel);
      if (fs.existsSync(full)) {
        files.push(full);
      }
    }
  }
  return files;
}

/**
 * Safety check (F1, spec section 6.2).
 * Inspects a repository without modifying it and explains every refusal reason.
 */
export async function checkRepo(repoPath: string, options: GateOptions = {}): Promise<GateResult> {
  const reasons: string[] = [];
  const absInput = path.resolve(repoPath);
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_COPY_BYTES;

  if (!fs.existsSync(absInput)) {
    return {
      ok: false,
      reasons: [`Folder does not exist: ${absInput}`],
      repoRoot: absInput,
      gitDir: '',
    };
  }

  const stat = fs.statSync(absInput);
  if (!stat.isDirectory()) {
    return {
      ok: false,
      reasons: [`Path is not a directory: ${absInput}`],
      repoRoot: absInput,
      gitDir: '',
    };
  }

  // Check if bare repo before asking for show-toplevel.
  const bareCheck = await runGit(['rev-parse', '--is-bare-repository'], {
    cwd: absInput,
    allowFailure: true,
  });
  if (bareCheck.exitCode !== 0) {
    return {
      ok: false,
      reasons: ['This folder is not a Git repository.'],
      repoRoot: absInput,
      gitDir: '',
    };
  }
  if (bareCheck.stdout.trim() === 'true') {
    reasons.push('Bare repositories are not supported.');
    return { ok: false, reasons, repoRoot: absInput, gitDir: absInput };
  }

  // Check core.worktree BEFORE show-toplevel, because show-toplevel returns the external worktree path.
  const worktreeCfgEarly = await runGit(['config', '--get', 'core.worktree'], {
    cwd: absInput,
    allowFailure: true,
  });
  if (worktreeCfgEarly.exitCode === 0 && worktreeCfgEarly.stdout.trim()) {
    reasons.push('Repositories with core.worktree set are not supported.');
  }

  // Resolve toplevel and git dir.
  const topRes = await runGit(['rev-parse', '--show-toplevel'], {
    cwd: absInput,
    allowFailure: true,
  });
  if (topRes.exitCode !== 0 || !topRes.stdout.trim()) {
    if (reasons.length === 0) {
      reasons.push('Could not determine repository root folder.');
    }
    return { ok: false, reasons, repoRoot: absInput, gitDir: '' };
  }
  const repoRoot = path.resolve(topRes.stdout.trim());

  const gitDirRes = await runGit(['rev-parse', '--git-dir'], {
    cwd: repoRoot,
    allowFailure: true,
  });
  const gitCommonRes = await runGit(['rev-parse', '--git-common-dir'], {
    cwd: repoRoot,
    allowFailure: true,
  });

  const gitDir =
    gitDirRes.exitCode === 0 && gitDirRes.stdout.trim()
      ? path.resolve(repoRoot, gitDirRes.stdout.trim())
      : path.join(repoRoot, '.git');
  const gitCommonDir =
    gitCommonRes.exitCode === 0 && gitCommonRes.stdout.trim()
      ? path.resolve(repoRoot, gitCommonRes.stdout.trim())
      : gitDir;

  // 1. Linked worktree check
  const dotGitPath = path.join(repoRoot, '.git');
  let dotGitIsFile = false;
  if (fs.existsSync(dotGitPath)) {
    try {
      dotGitIsFile = fs.lstatSync(dotGitPath).isFile();
    } catch {
      dotGitIsFile = false;
    }
  }
  let gitDirReal = gitDir;
  let gitCommonReal = gitCommonDir;
  try {
    gitDirReal = fs.realpathSync(gitDir);
    gitCommonReal = fs.realpathSync(gitCommonDir);
  } catch {
    // Keep resolved paths.
  }
  if (dotGitIsFile || gitDirReal !== gitCommonReal) {
    reasons.push('Linked worktrees (where .git is a file or points elsewhere) are not supported.');
  }

  // 2. core.worktree is already checked above before show-toplevel.

  // 3. SHA-256 object format check
  const objFormatRes = await runGit(['rev-parse', '--show-object-format'], {
    cwd: repoRoot,
    allowFailure: true,
  });
  if (objFormatRes.exitCode === 0 && objFormatRes.stdout.trim().toLowerCase() === 'sha256') {
    reasons.push('SHA-256 repositories are not supported yet.');
  } else {
    const extFormatCfg = await runGit(['config', '--get', 'extensions.objectformat'], {
      cwd: repoRoot,
      allowFailure: true,
    });
    if (extFormatCfg.exitCode === 0 && extFormatCfg.stdout.trim().toLowerCase() === 'sha256') {
      reasons.push('SHA-256 repositories are not supported yet.');
    }
  }

  // 4. Shallow clone check
  if (fs.existsSync(path.join(gitDir, 'shallow'))) {
    reasons.push('Shallow clones are not supported because history is incomplete.');
  }

  // 5. Object alternates check
  const alternatesPath = path.join(gitDir, 'objects', 'info', 'alternates');
  if (fs.existsSync(alternatesPath)) {
    const content = fs.readFileSync(alternatesPath, 'utf8').trim();
    if (content.length > 0) {
      reasons.push('Repositories using object alternates are not supported.');
    }
  }

  // 6. Operations in progress
  const opChecks: Array<[string, string]> = [
    ['MERGE_HEAD', 'A merge is currently in progress. Finish or abort it first.'],
    ['rebase-merge', 'A rebase is currently in progress. Finish or abort it first.'],
    ['rebase-apply', 'A rebase or am operation is currently in progress. Finish or abort it first.'],
    ['CHERRY_PICK_HEAD', 'A cherry-pick is currently in progress. Finish or abort it first.'],
    ['REVERT_HEAD', 'A revert is currently in progress. Finish or abort it first.'],
    ['BISECT_LOG', 'A bisect is currently in progress. Finish or abort it first.'],
  ];
  for (const [marker, reason] of opChecks) {
    if (fs.existsSync(path.join(gitDir, marker))) {
      reasons.push(reason);
    }
  }

  // Gather tracked + non-ignored untracked files once for multiple checks.
  const relFiles = await listCandidateWorkingFiles(repoRoot);

  // 7. Submodules check (.gitmodules, .git/modules, or mode 160000 in index)
  const hasGitModules = fs.existsSync(path.join(repoRoot, '.gitmodules'));
  const modulesDir = path.join(gitDir, 'modules');
  let hasModulesDir = false;
  if (fs.existsSync(modulesDir)) {
    try {
      hasModulesDir = fs.readdirSync(modulesDir).length > 0;
    } catch {
      hasModulesDir = false;
    }
  }
  const indexRes = await runGit(['ls-files', '-s'], { cwd: repoRoot, allowFailure: true });
  const hasGitlink =
    indexRes.exitCode === 0 && indexRes.stdout.split(/\r?\n/).some((line) => line.startsWith('160000 '));
  if (hasGitModules || hasModulesDir || hasGitlink) {
    reasons.push('Repositories with submodules are not supported.');
  }

  // 8. Git LFS or any filter= attribute check
  let filterDetected = false;
  const attrFiles = findAllGitAttributesFiles(repoRoot, relFiles, gitDir);
  for (const attrFile of attrFiles) {
    try {
      const content = fs.readFileSync(attrFile, 'utf8');
      if (hasFilterAttribute(content)) {
        filterDetected = true;
        break;
      }
    } catch {
      // Ignore unreadable attribute file.
    }
  }
  if (!filterDetected) {
    const lfsCfg = await runGit(['config', '--get-regexp', '^filter\\..*'], {
      cwd: repoRoot,
      allowFailure: true,
    });
    if (lfsCfg.exitCode === 0 && lfsCfg.stdout.trim().length > 0) {
      filterDetected = true;
    }
  }
  if (!filterDetected && fs.existsSync(path.join(gitDir, 'lfs'))) {
    filterDetected = true;
  }
  if (filterDetected) {
    reasons.push('Repositories using Git LFS or custom filter= attributes are not supported.');
  }

  // 9. Symlinks leaving the repository folder
  const escaping = findEscapingSymlinks(repoRoot, relFiles);
  if (escaping.length > 0) {
    reasons.push(
      `Symlinks pointing outside the repository are not supported: ${escaping.slice(0, 5).join(', ')}.`,
    );
  }

  // 10. Copy size limit (default 500 MB)
  let copyBytes = directorySizeBytes(gitDir, new Set(['config', 'hooks']));
  for (const rel of relFiles) {
    const full = path.join(repoRoot, rel);
    try {
      const st = fs.lstatSync(full);
      if (st.isFile()) {
        copyBytes += st.size;
      }
    } catch {
      // Missing or deleted tracked file contributes 0 bytes.
    }
    if (copyBytes > maxBytes) {
      break;
    }
  }
  if (copyBytes > maxBytes) {
    const mbLimit = Math.round(maxBytes / (1024 * 1024));
    reasons.push(`Repository exceeds the ${mbLimit} MB safety copy limit.`);
  }

  return {
    ok: reasons.length === 0,
    reasons,
    repoRoot,
    gitDir,
  };
}
