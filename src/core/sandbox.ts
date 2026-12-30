import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runGit } from './git.js';
import type { Sandbox } from './types.js';

const SANDBOX_PREFIX = 'keptwork-sandbox-';
const CARRY_OVER_CONFIG_KEYS = [
  'core.autocrlf',
  'core.eol',
  'core.filemode',
  'core.ignorecase',
  'core.symlinks',
  'core.precomposeunicode',
] as const;

const activeSandboxes = new Map<string, string>();
let exitCleanupRegistered = false;

function registerExitCleanup(): void {
  if (exitCleanupRegistered) {
    return;
  }
  exitCleanupRegistered = true;
  process.once('exit', () => {
    for (const dir of activeSandboxes.values()) {
      try {
        fs.rmSync(dir, { recursive: true, force: true });
      } catch {
        // Best-effort cleanup.
      }
    }
    activeSandboxes.clear();
  });
}

function isPidAlive(pid: number): boolean {
  if (!Number.isInteger(pid) || pid <= 0) {
    return false;
  }
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    const code = (err as NodeJS.ErrnoException).code;
    return code === 'EPERM';
  }
}

/**
 * Removes leftover sandbox folders from earlier crashed or interrupted runs.
 * Never deletes sandboxes owned by another live process/worker.
 */
export function cleanLeftoverSandboxes(tempRoot: string = os.tmpdir()): number {
  let removed = 0;
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(tempRoot, { withFileTypes: true });
  } catch {
    return 0;
  }
  for (const entry of entries) {
    if (!entry.isDirectory() || !entry.name.startsWith(SANDBOX_PREFIX)) {
      continue;
    }
    const full = path.join(tempRoot, entry.name);
    if (activeSandboxes.has(full)) {
      continue;
    }
    const pidFile = path.join(full, '.git', 'keptwork-owner-pid');
    if (fs.existsSync(pidFile)) {
      const ownerPid = Number(fs.readFileSync(pidFile, 'utf8').trim());
      if (isPidAlive(ownerPid)) {
        continue;
      }
    } else {
      try {
        const ageMs = Date.now() - fs.statSync(full).mtimeMs;
        if (ageMs < 60_000) {
          continue;
        }
      } catch {
        continue;
      }
    }
    try {
      fs.rmSync(full, { recursive: true, force: true });
      removed += 1;
    } catch {
      // Skip folders still locked by another process.
    }
  }
  return removed;
}

function copyDirRecursive(srcDir: string, destDir: string, skipTopNames: Set<string>): void {
  fs.mkdirSync(destDir, { recursive: true, mode: 0o700 });
  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    if (skipTopNames.has(entry.name)) {
      continue;
    }
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isSymbolicLink()) {
      const target = fs.readlinkSync(srcPath);
      fs.symlinkSync(target, destPath);
    } else if (entry.isDirectory()) {
      copyDirRecursive(srcPath, destPath, new Set());
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
      try {
        const mode = fs.statSync(srcPath).mode;
        fs.chmodSync(destPath, mode);
      } catch {
        // Skip permission preservation on filesystems that do not support chmod.
      }
    }
  }
}

async function readCarryOverConfig(repoPath: string): Promise<Array<[string, string]>> {
  const result: Array<[string, string]> = [];
  for (const key of CARRY_OVER_CONFIG_KEYS) {
    const res = await runGit(['config', '--get', key], {
      cwd: repoPath,
      allowFailure: true,
    });
    if (res.exitCode === 0) {
      const value = res.stdout.trim();
      if (value) {
        result.push([key.replace(/^core\./, ''), value]);
      }
    }
  }
  return result;
}

function writeMinimalConfig(gitDir: string, coreEntries: ReadonlyArray<[string, string]>): void {
  const lines = ['[core]', '\trepositoryformatversion = 0'];
  for (const [key, value] of coreEntries) {
    // Reject newlines to prevent injecting extra config directives.
    if (/[\r\n]/.test(value)) {
      continue;
    }
    lines.push(`\t${key} = ${value}`);
  }
  lines.push('');
  fs.writeFileSync(path.join(gitDir, 'config'), lines.join('\n'), { mode: 0o600 });
}

/**
 * Creates an isolated owner-only sandbox copy of a repository (spec section 6.3).
 * Never copies original .git/config or .git/hooks/, and keeps .git/logs/ (reflog).
 */
export async function makeSandbox(repoPath: string): Promise<Sandbox> {
  cleanLeftoverSandboxes();
  registerExitCleanup();

  const sourceRoot = path.resolve(repoPath);
  const srcGitDir = path.join(sourceRoot, '.git');
  if (!fs.existsSync(srcGitDir) || !fs.statSync(srcGitDir).isDirectory()) {
    throw new Error(`Expected a standard .git directory at ${srcGitDir}`);
  }

  // Read only safe effective formatting/filesystem settings before isolating.
  const coreEntries = await readCarryOverConfig(sourceRoot);

  // List tracked and non-ignored untracked files from source without writing to it.
  const filesRes = await runGit(['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
    cwd: sourceRoot,
  });
  const relFiles = [...new Set(filesRes.stdout.split('\0').filter(Boolean))];

  const id = randomUUID().slice(0, 8);
  const sandboxPath = fs.mkdtempSync(path.join(os.tmpdir(), `${SANDBOX_PREFIX}${id}-`));
  try {
    fs.chmodSync(sandboxPath, 0o700);
  } catch {
    // Windows ACLs already scope user temp folders.
  }
  const destGitDir = path.join(sandboxPath, '.git');
  copyDirRecursive(srcGitDir, destGitDir, new Set(['config', 'hooks']));
  fs.mkdirSync(path.join(destGitDir, 'hooks'), { recursive: true, mode: 0o700 });
  fs.writeFileSync(path.join(destGitDir, 'keptwork-owner-pid'), String(process.pid), {
    mode: 0o600,
  });
  activeSandboxes.set(sandboxPath, sandboxPath);
  writeMinimalConfig(destGitDir, coreEntries);

  const rootReal = fs.realpathSync(sourceRoot);

  for (const rel of relFiles) {
    const srcFile = path.join(sourceRoot, rel);
    const destFile = path.join(sandboxPath, rel);
    let stat: fs.Stats;
    try {
      stat = fs.lstatSync(srcFile);
    } catch {
      // File may be tracked in index but deleted on disk.
      continue;
    }

    fs.mkdirSync(path.dirname(destFile), { recursive: true });
    if (stat.isSymbolicLink()) {
      const target = fs.readlinkSync(srcFile);
      try {
        const real = fs.realpathSync(srcFile);
        const relCheck = path.relative(rootReal, real);
        if (relCheck.startsWith('..') || path.isAbsolute(relCheck)) {
          continue;
        }
      } catch {
        // Allow broken relative symlinks that stay inside root.
      }
      if (!fs.existsSync(destFile)) {
        fs.symlinkSync(target, destFile);
      }
    } else if (stat.isFile()) {
      fs.copyFileSync(srcFile, destFile);
      try {
        fs.chmodSync(destFile, stat.mode);
      } catch {
        // Ignore on filesystems without POSIX mode bits.
      }
    }
  }

  activeSandboxes.set(sandboxPath, sandboxPath);

  const cleanup = (): void => {
    if (fs.existsSync(sandboxPath)) {
      try {
        fs.rmSync(sandboxPath, { recursive: true, force: true });
      } catch {
        // Best-effort cleanup.
      }
    }
    activeSandboxes.delete(sandboxPath);
  };

  return {
    id,
    path: sandboxPath,
    gitDir: destGitDir,
    sourcePath: sourceRoot,
    cleanup,
  };
}
