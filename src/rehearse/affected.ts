import fs from 'node:fs';
import path from 'node:path';
import { runGit } from '../core/git.js';
import type { AffectedGroup, AffectedReport, Commit } from '../core/types.js';

function readLastFetchTime(repoPath: string): number | null {
  const fetchHead = path.join(path.resolve(repoPath), '.git', 'FETCH_HEAD');
  if (!fs.existsSync(fetchHead)) {
    return null;
  }
  try {
    return fs.statSync(fetchHead).mtimeMs;
  } catch {
    return null;
  }
}

async function readCommitInfo(repoPath: string, sha: string, sandbox: boolean): Promise<Commit> {
  const res = await runGit(['show', '-s', '--format=%H%x00%an%x00%at%x00%s', sha], {
    cwd: repoPath,
    sandbox,
  });
  const [fullSha = sha, author = 'Unknown', timeStr = '0', subject = ''] = res.stdout
    .trimEnd()
    .split('\0');

  const filesRes = await runGit(['diff-tree', '--no-commit-id', '--name-only', '-r', sha], {
    cwd: repoPath,
    sandbox,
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
    sandbox,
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

/**
 * Who Is Affected (F7, spec section 6.7).
 * Lists commits in NEWTIP..OLDTIP grouped by author, notes commits still reachable
 * from another ref, and never claims "nobody is affected".
 */
export async function analyzeAffected(
  repoPath: string,
  oldTip: string,
  newTip: string,
  options: { sandbox?: boolean; movedBranch?: string } = {},
): Promise<AffectedReport> {
  const sandbox = Boolean(options.sandbox);
  const lastFetchTime = readLastFetchTime(repoPath);

  if (!oldTip || !newTip || oldTip === newTip) {
    return {
      groups: [],
      reachableElsewhere: [],
      lastFetchTime,
      note: lastFetchTime
        ? `No affected commits found as of last fetch (${new Date(lastFetchTime).toISOString()}).`
        : 'None found as of last fetch (no local fetch record found).',
    };
  }

  const revRes = await runGit(['rev-list', `${newTip}..${oldTip}`], {
    cwd: repoPath,
    sandbox,
    allowFailure: true,
  });
  if (revRes.exitCode !== 0) {
    return {
      groups: [],
      reachableElsewhere: [],
      lastFetchTime,
      note: 'Could not compare commit ranges; check teammates manually.',
    };
  }

  const shas = revRes.stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (shas.length === 0) {
    return {
      groups: [],
      reachableElsewhere: [],
      lastFetchTime,
      note: lastFetchTime
        ? `None found as of last fetch (${new Date(lastFetchTime).toISOString()}).`
        : 'None found as of last fetch (no local fetch record found).',
    };
  }

  const byAuthor = new Map<string, Commit[]>();
  const reachableElsewhere: string[] = [];

  for (const sha of shas) {
    const commit = await readCommitInfo(repoPath, sha, sandbox);
    const list = byAuthor.get(commit.author) ?? [];
    list.push(commit);
    byAuthor.set(commit.author, list);

    // Check if commit is still reachable from any ref outside refs/keptwork/ and movedBranch.
    const refsRes = await runGit(
      ['for-each-ref', '--contains', sha, '--format=%(refname)'],
      { cwd: repoPath, sandbox, allowFailure: true },
    );
    if (refsRes.exitCode === 0) {
      const otherRefs = refsRes.stdout
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter((ref) => {
          if (!ref || ref.startsWith('refs/keptwork/')) {
            return false;
          }
          if (options.movedBranch && ref === `refs/heads/${options.movedBranch}`) {
            return false;
          }
          return true;
        });
      if (otherRefs.length > 0) {
        reachableElsewhere.push(sha);
      }
    }
  }

  const groups: AffectedGroup[] = [...byAuthor.entries()]
    .map(([author, commits]) => ({
      author,
      commits: commits.sort((a, b) => b.time - a.time),
    }))
    .sort((a, b) => a.author.localeCompare(b.author));

  const fetchSuffix = lastFetchTime
    ? `as of last fetch (${new Date(lastFetchTime).toISOString()})`
    : 'as of last fetch (no local fetch record found)';

  return {
    groups,
    reachableElsewhere,
    lastFetchTime,
    note: `${shas.length} commit(s) by ${groups.length} author(s) would move (${fetchSuffix}).`,
  };
}
