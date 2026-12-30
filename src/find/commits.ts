import { runGit } from '../core/git.js';
import type { Candidate, Commit, Sandbox } from '../core/types.js';
import { rankCandidates } from './rank.js';

function sandboxPathOf(sandbox: Sandbox | string): string {
  return typeof sandbox === 'string' ? sandbox : sandbox.path;
}

async function readCommit(repoPath: string, sha: string): Promise<Commit | null> {
  const showRes = await runGit(['show', '-s', '--format=%H%x00%an%x00%at%x00%s', sha], {
    cwd: repoPath,
    sandbox: true,
    allowFailure: true,
  });
  if (showRes.exitCode !== 0) {
    return null;
  }
  const [fullSha, author = 'Unknown', timeStr = '0', subject = ''] = showRes.stdout
    .trimEnd()
    .split('\0');
  if (!fullSha) {
    return null;
  }

  const filesRes = await runGit(['diff-tree', '--no-commit-id', '--name-only', '-r', '--root', fullSha], {
    cwd: repoPath,
    sandbox: true,
    allowFailure: true,
  });
  const files =
    filesRes.exitCode === 0
      ? filesRes.stdout
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter(Boolean)
      : [];

  const remoteRes = await runGit(['branch', '-r', '--contains', fullSha], {
    cwd: repoPath,
    sandbox: true,
    allowFailure: true,
  });
  const pushed = remoteRes.exitCode === 0 && remoteRes.stdout.trim().length > 0;

  return {
    sha: fullSha,
    author,
    time: Number(timeStr) || 0,
    subject,
    files,
    pushed,
  };
}

async function getReachableFromBranches(repoPath: string): Promise<Set<string>> {
  const reachable = new Set<string>();
  const res = await runGit(['rev-list', '--branches', '--tags', '--remotes'], {
    cwd: repoPath,
    sandbox: true,
    allowFailure: true,
  });
  if (res.exitCode !== 0) {
    return reachable;
  }
  for (const line of res.stdout.split(/\r?\n/)) {
    const sha = line.trim();
    if (sha) {
      reachable.add(sha);
    }
  }
  return reachable;
}

function extractBranchHint(reflogMsg: string): string | undefined {
  const checkoutMatch = reflogMsg.match(/^checkout: moving from (.+?) to (.+)$/);
  if (checkoutMatch?.[1] && !/^[0-9a-f]{40}$/i.test(checkoutMatch[1])) {
    return checkoutMatch[1];
  }
  return undefined;
}

function describeReflogReason(reflogMsg: string, nextMsg: string | undefined): string {
  if (nextMsg && /^reset:/i.test(nextMsg)) {
    return 'Was at HEAD right before a reset moved the branch back.';
  }
  if (/^checkout: moving from (.+?) to /i.test(reflogMsg)) {
    return 'You were on this commit just before switching branches.';
  }
  if (/^commit/i.test(reflogMsg)) {
    return 'Recent commit recorded in your project history log.';
  }
  return 'Found in your local history log (reflog).';
}

/**
 * Finds lost commits and deleted branch tips inside a sandbox (F2, spec section 6.6).
 * Checks HEAD reflog first, then `git fsck --unreachable --no-reflogs`.
 * Returns candidates ranked by deterministic rules (D2).
 */
export async function findCandidates(sandbox: Sandbox | string): Promise<Candidate[]> {
  const repoPath = sandboxPathOf(sandbox);
  const reachable = await getReachableFromBranches(repoPath);
  const candidatesBySha = new Map<string, Candidate>();

  // 1. Scan HEAD reflog (newest first).
  const reflogRes = await runGit(['reflog', 'show', '--format=%H%x00%gs', 'HEAD'], {
    cwd: repoPath,
    sandbox: true,
    allowFailure: true,
  });
  if (reflogRes.exitCode === 0) {
    const lines = reflogRes.stdout
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    const entries = lines.map((line) => {
      const [sha = '', msg = ''] = line.split('\0');
      return { sha, msg };
    });

    for (let i = 0; i < entries.length; i += 1) {
      const entry = entries[i];
      if (!entry || !entry.sha) {
        continue;
      }
      if (reachable.has(entry.sha)) {
        continue;
      }
      // entry[i - 1] is the *newer* action that moved away from entry[i].
      const newerMsg = i > 0 ? entries[i - 1]?.msg : undefined;
      const branchHint =
        (newerMsg ? extractBranchHint(newerMsg) : undefined) ?? extractBranchHint(entry.msg);

      const existing = candidatesBySha.get(entry.sha);
      if (existing) {
        if (!existing.branchHint && branchHint) {
          existing.branchHint = branchHint;
        }
        if (newerMsg && /^reset:/i.test(newerMsg)) {
          existing.reason = 'Was at HEAD right before a reset moved the branch back.';
        }
        continue;
      }

      const commit = await readCommit(repoPath, entry.sha);
      if (!commit) {
        continue;
      }
      candidatesBySha.set(commit.sha, {
        commit,
        source: 'reflog',
        ...(branchHint ? { branchHint } : {}),
        reason: describeReflogReason(entry.msg, newerMsg),
      });
    }
  }

  // 2. Scan unreachable commits via `git fsck --unreachable --no-reflogs`.
  const fsckRes = await runGit(['fsck', '--unreachable', '--no-reflogs', '--no-progress'], {
    cwd: repoPath,
    sandbox: true,
    allowFailure: true,
  });
  if (fsckRes.exitCode === 0 || fsckRes.stdout.length > 0) {
    for (const line of fsckRes.stdout.split(/\r?\n/)) {
      const match = line.trim().match(/^unreachable commit ([0-9a-f]{40})$/i);
      const sha = match?.[1];
      if (!sha || reachable.has(sha) || candidatesBySha.has(sha)) {
        continue;
      }
      const commit = await readCommit(repoPath, sha);
      if (!commit) {
        continue;
      }
      candidatesBySha.set(commit.sha, {
        commit,
        source: 'unreachable',
        reason: 'Unreachable commit found in Git object storage (likely from a deleted branch or reset).',
      });
    }
  }

  return rankCandidates([...candidatesBySha.values()]);
}
