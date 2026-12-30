import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { runGit } from './git.js';

export type FingerprintOptions = {
  sandbox?: boolean;
};

function updateFileState(hash: ReturnType<typeof createHash>, repoRoot: string, relPath: string, tag: string): void {
  const full = path.join(repoRoot, relPath);
  hash.update(`${tag}:${relPath}\0`);
  let stat: fs.Stats;
  try {
    stat = fs.lstatSync(full);
  } catch {
    hash.update('MISSING\0');
    return;
  }

  if (stat.isSymbolicLink()) {
    hash.update(`SYMLINK:${fs.readlinkSync(full)}\0`);
  } else if (stat.isFile()) {
    hash.update(`FILE:${(stat.mode & 0o111).toString(8)}:`);
    const content = fs.readFileSync(full);
    hash.update(String(content.length));
    hash.update(':');
    hash.update(content);
    hash.update('\0');
  } else {
    hash.update(`OTHER:${stat.mode}\0`);
  }
}

/**
 * Computes a deterministic SHA-256 state fingerprint (spec section 6.4):
 * - current branch and HEAD object ID
 * - all refs except refs/keptwork/
 * - git ls-files -s
 * - content/mode/state of modified tracked and non-ignored untracked files
 */
export async function fingerprint(repoPath: string, options: FingerprintOptions = {}): Promise<string> {
  const repoRoot = path.resolve(repoPath);
  const hash = createHash('sha256');
  const gitOpts = { cwd: repoRoot, sandbox: Boolean(options.sandbox), allowFailure: true };

  // 1. Current branch and HEAD ID
  const branchRes = await runGit(['symbolic-ref', '--quiet', '--short', 'HEAD'], gitOpts);
  const branch = branchRes.exitCode === 0 ? branchRes.stdout.trim() : 'DETACHED';
  const headRes = await runGit(['rev-parse', '--verify', 'HEAD'], gitOpts);
  const headSha = headRes.exitCode === 0 ? headRes.stdout.trim() : 'UNBORN';
  hash.update(`BRANCH:${branch}\0HEAD:${headSha}\0`);

  // 2. All refs except refs/keptwork/
  const refsRes = await runGit(
    ['for-each-ref', '--format=%(refname) %(objectname)'],
    gitOpts,
  );
  if (refsRes.exitCode === 0) {
    const filteredRefs = refsRes.stdout
      .split(/\r?\n/)
      .filter((line) => line.length > 0 && !line.startsWith('refs/keptwork/'))
      .sort();
    hash.update(`REFS:\n${filteredRefs.join('\n')}\0`);
  }

  // 3. Index entries (git ls-files -s)
  const indexRes = await runGit(['ls-files', '-s'], gitOpts);
  if (indexRes.exitCode === 0) {
    hash.update(`INDEX:\n${indexRes.stdout}\0`);
  }

  // 4. Modified (including deleted) tracked files relative to index
  const modifiedRes = await runGit(['diff', '--name-only', '-z'], gitOpts);
  if (modifiedRes.exitCode === 0) {
    const modifiedFiles = [...new Set(modifiedRes.stdout.split('\0').filter(Boolean))].sort();
    for (const rel of modifiedFiles) {
      updateFileState(hash, repoRoot, rel, 'MOD');
    }
  }

  // 5. Non-ignored untracked files
  const untrackedRes = await runGit(
    ['ls-files', '--others', '--exclude-standard', '-z'],
    gitOpts,
  );
  if (untrackedRes.exitCode === 0) {
    const untrackedFiles = [...new Set(untrackedRes.stdout.split('\0').filter(Boolean))].sort();
    for (const rel of untrackedFiles) {
      updateFileState(hash, repoRoot, rel, 'UNTRACKED');
    }
  }

  return hash.digest('hex');
}

export function compareFingerprints(a: string, b: string): boolean {
  return a === b;
}
