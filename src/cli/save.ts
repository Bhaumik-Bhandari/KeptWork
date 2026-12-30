import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { runGit, runGitBuffer } from '../core/git.js';
import type { SaveOutcome, SnapshotInfo } from '../core/types.js';

/**
 * Returns true if a relative file path matches a secret pattern skipped by
 * Safety Net snapshots (spec section 6.8): `.env*`, `*.pem`, `*.key`.
 */
export function isExcludedSecretPath(relPath: string): boolean {
  const base = path.posix.basename(relPath.replace(/\\/g, '/')).toLowerCase();
  if (base.startsWith('.env')) {
    return true;
  }
  if (base.endsWith('.pem') || base.endsWith('.key')) {
    return true;
  }
  return false;
}

function readIndexBytes(repoRoot: string): Buffer | null {
  const idx = path.join(repoRoot, '.git', 'index');
  if (!fs.existsSync(idx)) {
    return null;
  }
  return fs.readFileSync(idx);
}

/**
 * Safety Net snapshot (F11, spec section 6.8).
 * Uses a temporary index (`GIT_INDEX_FILE`) so the real `.git/index` stays byte-identical.
 * Skips ignored files, `.env*`, `*.pem`, and `*.key`.
 * Never pushes refs/keptwork/snap/*.
 */
export async function saveSnapshot(repoPath: string): Promise<SaveOutcome> {
  const repoRoot = path.resolve(repoPath);
  const indexBefore = readIndexBytes(repoRoot);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'keptwork-snap-'));
  const tempIndexPath = path.join(tmpDir, 'index');

  try {
    // List tracked + non-ignored untracked files (read-only).
    const listRes = await runGit(
      ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
      { cwd: repoRoot },
    );
    const allFiles = [...new Set(listRes.stdout.split('\0').filter(Boolean))].sort();

    const savedFiles: string[] = [];
    const skippedFiles: string[] = [];
    for (const rel of allFiles) {
      if (isExcludedSecretPath(rel)) {
        skippedFiles.push(rel);
      } else {
        savedFiles.push(rel);
      }
    }

    const tempEnv = { GIT_INDEX_FILE: tempIndexPath };

    // Stage only allowed existing files (and skip broken symlinks/missing files).
    const toAdd: string[] = [];
    for (const rel of savedFiles) {
      try {
        const st = fs.lstatSync(path.join(repoRoot, rel));
        if (st.isFile() || st.isSymbolicLink()) {
          toAdd.push(rel);
        }
      } catch {
        // File was deleted from disk since index was written.
      }
    }

    if (toAdd.length > 0) {
      await runGit(['add', '--', ...toAdd], {
        cwd: repoRoot,
        env: tempEnv,
      });
    }

    const treeRes = await runGit(['write-tree'], {
      cwd: repoRoot,
      env: tempEnv,
    });
    const treeSha = treeRes.stdout.trim();

    const headRes = await runGit(['rev-parse', '--verify', 'HEAD'], {
      cwd: repoRoot,
      allowFailure: true,
    });
    const parentArgs = headRes.exitCode === 0 && headRes.stdout.trim() ? ['-p', headRes.stdout.trim()] : [];

    const nowStamp = new Date().toISOString().replace(/[:.]/g, '-').replace('Z', '');
    const commitRes = await runGit(
      ['commit-tree', treeSha, ...parentArgs, '-m', `Keptwork safety snapshot ${nowStamp}`],
      {
        cwd: repoRoot,
        env: {
          ...tempEnv,
          GIT_AUTHOR_NAME: 'Keptwork Snapshot',
          GIT_AUTHOR_EMAIL: 'snapshot@local',
          GIT_COMMITTER_NAME: 'Keptwork Snapshot',
          GIT_COMMITTER_EMAIL: 'snapshot@local',
        },
      },
    );
    const commitSha = commitRes.stdout.trim();

    const snapRef = `refs/keptwork/snap/${nowStamp}-${randomUUID().slice(0, 4)}`;
    await runGit(['update-ref', snapRef, commitSha], { cwd: repoRoot });

    // Verify real .git/index remained byte-identical.
    const indexAfter = readIndexBytes(repoRoot);
    const unchanged =
      (indexBefore === null && indexAfter === null) ||
      (indexBefore !== null && indexAfter !== null && indexBefore.equals(indexAfter));
    if (!unchanged) {
      return {
        ok: false,
        ref: snapRef,
        sha: commitSha,
        savedFiles,
        skippedFiles,
        message: 'Warning: .git/index changed unexpectedly during snapshot.',
      };
    }

    return {
      ok: true,
      ref: snapRef,
      sha: commitSha,
      savedFiles,
      skippedFiles,
      message: `Saved ${savedFiles.length} file(s) to ${snapRef} (skipped ${skippedFiles.length} secret/excluded file(s)). Real index unchanged.`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      savedFiles: [],
      skippedFiles: [],
      message: `Snapshot failed: ${msg}`,
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

/**
 * Restores files from a refs/keptwork/snap/* commit into a NEW empty folder only.
 */
export async function restoreSnapshotToFolder(
  repoPath: string,
  snapRef: string,
  outputDir: string,
): Promise<string[]> {
  if (!snapRef.startsWith('refs/keptwork/snap/')) {
    throw new Error('Only refs/keptwork/snap/* references can be restored with this helper.');
  }
  const repoRoot = path.resolve(repoPath);
  const absOut = path.resolve(outputDir);
  if (fs.existsSync(absOut) && fs.readdirSync(absOut).length > 0) {
    throw new Error(`Output folder must be new or empty: ${absOut}`);
  }
  fs.mkdirSync(absOut, { recursive: true });

  const listRes = await runGit(['ls-tree', '-r', '--name-only', '-z', snapRef], { cwd: repoRoot });
  const files = listRes.stdout.split('\0').filter(Boolean);
  const restored: string[] = [];

  for (const rel of files) {
    const blobRes = await runGitBuffer(['show', `${snapRef}:${rel}`], { cwd: repoRoot });
    const dest = path.resolve(absOut, rel);
    const check = path.relative(absOut, dest);
    if (check.startsWith('..') || path.isAbsolute(check)) {
      throw new Error(`Refusing unsafe path in snapshot: ${rel}`);
    }
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, blobRes.stdout);
    restored.push(rel);
  }
  return restored;
}

/**
 * Lists all safety snapshots stored under refs/keptwork/snap/*, newest first (read-only).
 */
export async function listSnapshots(repoPath: string): Promise<SnapshotInfo[]> {
  const repoRoot = path.resolve(repoPath);
  const res = await runGit(
    [
      'for-each-ref',
      '--sort=-creatordate',
      '--format=%(refname)%00%(objectname)%00%(creatordate:iso-strict)%00%(subject)',
      'refs/keptwork/snap',
    ],
    { cwd: repoRoot, allowFailure: true },
  );
  if (res.exitCode !== 0 || !res.stdout.trim()) {
    return [];
  }

  const snaps: SnapshotInfo[] = [];
  for (const rawLine of res.stdout.split(/\r?\n/)) {
    if (!rawLine.trim()) continue;
    const parts = rawLine.split('\x00');
    const ref = parts[0]?.trim() ?? '';
    const sha = parts[1]?.trim() ?? '';
    const createdAt = parts[2]?.trim() ?? '';
    const message = parts[3]?.trim() ?? '';
    if (!ref.startsWith('refs/keptwork/snap/') || !sha) continue;

    const treeRes = await runGit(['ls-tree', '-r', '--name-only', '-z', sha], {
      cwd: repoRoot,
      allowFailure: true,
    });
    const fileCount =
      treeRes.exitCode === 0 ? treeRes.stdout.split('\0').filter(Boolean).length : 0;

    snaps.push({
      ref,
      sha,
      createdAt,
      message,
      fileCount,
    });
  }
  return snaps;
}
