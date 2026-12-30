import fs from 'node:fs';
import path from 'node:path';
import { compareFingerprints, fingerprint } from '../core/fingerprint.js';
import { isValidBranchName, runGit } from '../core/git.js';
import { ZERO_SHA, type ApplyOutcome, type JournalEntry, type Plan } from '../core/types.js';
import { appendJournalEntry, createBackupRef, updateJournalEntry } from './journal.js';

export type ApplyOptions = {
  /** Required when applying a wrong-branch plan to move an existing branch back to plan.base. */
  oldBranch?: string;
  /** Skip fingerprint check (never true in normal CLI use; reserved for internal sandbox rehearsals). */
  sandbox?: boolean;
};

/**
 * Checks whether moving from currentRef to targetRef would add files that
 * already exist untracked (including ignored files) on disk (spec section 6.5).
 */
export async function findIgnoredFileConflicts(
  repoPath: string,
  currentRef: string,
  targetRef: string,
  sandbox = false,
): Promise<string[]> {
  const diffRes = await runGit(
    ['diff', '--name-only', '--diff-filter=A', '-z', currentRef, targetRef],
    { cwd: repoPath, sandbox, allowFailure: true },
  );
  if (diffRes.exitCode !== 0) {
    return [];
  }
  const conflicts: string[] = [];
  for (const rel of diffRes.stdout.split('\0').filter(Boolean)) {
    const full = path.join(repoPath, rel);
    if (!fs.existsSync(full)) {
      continue;
    }
    // Check if the path is untracked (ignored or not) via ls-files.
    const trackedRes = await runGit(['ls-files', '--error-unmatch', '--', rel], {
      cwd: repoPath,
      sandbox,
      allowFailure: true,
    });
    if (trackedRes.exitCode !== 0) {
      conflicts.push(rel);
    }
  }
  return conflicts;
}

async function getCurrentBranch(repoPath: string, sandbox = false): Promise<string | null> {
  const res = await runGit(['symbolic-ref', '--quiet', '--short', 'HEAD'], {
    cwd: repoPath,
    sandbox,
    allowFailure: true,
  });
  return res.exitCode === 0 ? res.stdout.trim() : null;
}

async function getHeadSha(repoPath: string, sandbox = false): Promise<string | null> {
  const res = await runGit(['rev-parse', '--verify', 'HEAD'], {
    cwd: repoPath,
    sandbox,
    allowFailure: true,
  });
  return res.exitCode === 0 ? res.stdout.trim() : null;
}

async function refExists(repoPath: string, fullRef: string, sandbox = false): Promise<boolean> {
  const res = await runGit(['show-ref', '--verify', '--quiet', fullRef], {
    cwd: repoPath,
    sandbox,
    allowFailure: true,
  });
  return res.exitCode === 0;
}

async function isCommitPushed(repoPath: string, sha: string, sandbox = false): Promise<boolean> {
  const res = await runGit(['branch', '-r', '--contains', sha], {
    cwd: repoPath,
    sandbox,
    allowFailure: true,
  });
  return res.exitCode === 0 && res.stdout.trim().length > 0;
}

async function isAncestor(
  repoPath: string,
  ancestor: string,
  descendant: string,
  sandbox = false,
): Promise<boolean> {
  const res = await runGit(['merge-base', '--is-ancestor', ancestor, descendant], {
    cwd: repoPath,
    sandbox,
    allowFailure: true,
  });
  return res.exitCode === 0;
}

/**
 * Applies a rehearsed plan to repoPath following spec section 6.5 (tasks A1, A2, A4).
 * Never uses reset --hard, clean, push, gc, prune, stash pop/drop, or --force.
 */
export async function applyPlan(
  plan: Plan,
  repoPath: string,
  options: ApplyOptions = {},
): Promise<ApplyOutcome> {
  const repoRoot = path.resolve(repoPath);
  const sandbox = Boolean(options.sandbox);

  // 1. Validate branch name using git check-ref-format --branch.
  if (!(await isValidBranchName(plan.branch, repoRoot))) {
    return {
      ok: false,
      exitCode: 2,
      message: `Invalid branch name "${plan.branch}".`,
      verified: [],
    };
  }

  // 2. Verify repository state has not changed since rehearsal (exit code 3).
  if (!sandbox) {
    const currentFp = await fingerprint(repoRoot);
    if (!compareFingerprints(currentFp, plan.fingerprint)) {
      return {
        ok: false,
        exitCode: 3,
        message: 'The repository changed since rehearsal. Rehearse the plan again before applying.',
        verified: [],
      };
    }
  }

  const headSha = await getHeadSha(repoRoot, sandbox);
  if (!headSha) {
    return {
      ok: false,
      exitCode: 2,
      message: 'Repository has no commits yet (unborn HEAD).',
      verified: [],
    };
  }
  const currentBranch = await getCurrentBranch(repoRoot, sandbox);

  // 3. Plan-specific preconditions before writing backup/journal.
  if (plan.kind === 'new-branch') {
    if (await refExists(repoRoot, `refs/heads/${plan.branch}`, sandbox)) {
      return {
        ok: false,
        exitCode: 2,
        message: `Branch "${plan.branch}" already exists. Choose a different branch name.`,
        verified: [],
      };
    }
  } else if (plan.kind === 'restore') {
    if (currentBranch !== plan.branch) {
      return {
        ok: false,
        exitCode: 2,
        message: `Expected to be on branch "${plan.branch}", but currently on "${currentBranch ?? 'detached HEAD'}".`,
        verified: [],
      };
    }
    const canFastForward = await isAncestor(repoRoot, headSha, plan.target, sandbox);
    if (!canFastForward) {
      return {
        ok: false,
        exitCode: 2,
        message: 'History has diverged. Only creating a new branch is safe here.',
        verified: [],
      };
    }
    const conflicts = await findIgnoredFileConflicts(repoRoot, headSha, plan.target, sandbox);
    if (conflicts.length > 0) {
      return {
        ok: false,
        exitCode: 2,
        message: `Refused because untracked or ignored files would be overwritten: ${conflicts.join(', ')}.`,
        verified: [],
      };
    }
  } else if (plan.kind === 'wrong-branch') {
    if (await refExists(repoRoot, `refs/heads/${plan.branch}`, sandbox)) {
      return {
        ok: false,
        exitCode: 2,
        message: `Branch "${plan.branch}" already exists. Choose a different branch name.`,
        verified: [],
      };
    }
    const oldBranch = options.oldBranch ?? currentBranch;
    if (!oldBranch || !plan.base) {
      return {
        ok: false,
        exitCode: 2,
        message: 'Wrong-branch plan requires both an old branch name and a base commit.',
        verified: [],
      };
    }
    if (currentBranch !== oldBranch) {
      return {
        ok: false,
        exitCode: 2,
        message: `Expected to be on "${oldBranch}", but currently on "${currentBranch ?? 'detached HEAD'}".`,
        verified: [],
      };
    }
    if (headSha !== plan.target) {
      return {
        ok: false,
        exitCode: 3,
        message: `Branch "${oldBranch}" moved since rehearsal. Rehearse again.`,
        verified: [],
      };
    }
  }

  // 4. Write backup ref and pending journal BEFORE changing any branch or HEAD.
  const backupRef = sandbox
    ? `refs/keptwork/backup/${plan.id}`
    : await createBackupRef(repoRoot, plan.id, headSha);

  const fpBefore = sandbox ? plan.fingerprint : await fingerprint(repoRoot);
  const oldBranchForJournal = plan.kind === 'wrong-branch' ? (options.oldBranch ?? currentBranch) : currentBranch;
  const journalEntry: JournalEntry = {
    id: plan.id,
    plan: { ...plan, base: plan.base ?? headSha },
    backupRef,
    previousHead: headSha,
    previousBranch: oldBranchForJournal,
    previousBranchTip: headSha,
    fingerprintBefore: fpBefore,
    fingerprintAfter: null,
    createdAt: Date.now(),
    status: 'pending',
  };
  const journalPath = sandbox ? '' : appendJournalEntry(repoRoot, journalEntry);

  const verified: string[] = [];

  try {
    if (plan.kind === 'new-branch') {
      // Expected old value is 40 zeros so Git refuses if the branch was created concurrently.
      await runGit(['update-ref', `refs/heads/${plan.branch}`, plan.target, ZERO_SHA], {
        cwd: repoRoot,
        sandbox,
      });
      const checkRes = await runGit(['rev-parse', `refs/heads/${plan.branch}`], {
        cwd: repoRoot,
        sandbox,
      });
      if (checkRes.stdout.trim() !== plan.target) {
        throw new Error(`Verification failed: refs/heads/${plan.branch} does not match ${plan.target}.`);
      }
      verified.push(`Created branch "${plan.branch}" at ${plan.target.slice(0, 7)}.`);
      verified.push(`Current branch "${currentBranch ?? 'detached HEAD'}" was not changed.`);
    } else if (plan.kind === 'restore') {
      // --no-overwrite-ignore prevents silent clobbering of ignored local files (spec 6.9).
      await runGit(['merge', '--ff-only', '--no-overwrite-ignore', plan.target], {
        cwd: repoRoot,
        sandbox,
      });
      const newHead = await getHeadSha(repoRoot, sandbox);
      if (newHead !== plan.target) {
        throw new Error(`Verification failed: HEAD is ${newHead ?? 'missing'}, expected ${plan.target}.`);
      }
      verified.push(`Fast-forwarded branch "${plan.branch}" to ${plan.target.slice(0, 7)}.`);
      verified.push('Verified no ignored files were overwritten.');
    } else if (plan.kind === 'wrong-branch') {
      const oldBranch = oldBranchForJournal;
      const baseSha = plan.base ?? '';
      if (!oldBranch || !baseSha) {
        throw new Error('Missing old branch or base commit for wrong-branch plan.');
      }
      const pushed = await isCommitPushed(repoRoot, plan.target, sandbox);

      // Step 1: Create and switch to NEW branch first.
      await runGit(['switch', '-c', plan.branch], {
        cwd: repoRoot,
        sandbox,
      });
      const switchedBranch = await getCurrentBranch(repoRoot, sandbox);
      if (switchedBranch !== plan.branch) {
        throw new Error(`Verification failed: expected to be on "${plan.branch}".`);
      }
      verified.push(`Created and switched to branch "${plan.branch}" at ${plan.target.slice(0, 7)}.`);

      // Step 2: ONLY if switch -c succeeded AND the commit is not pushed, rewind OLD.
      if (!pushed) {
        await runGit(['update-ref', `refs/heads/${oldBranch}`, baseSha, plan.target], {
          cwd: repoRoot,
          sandbox,
        });
        const oldCheck = await runGit(['rev-parse', `refs/heads/${oldBranch}`], {
          cwd: repoRoot,
          sandbox,
        });
        if (oldCheck.stdout.trim() !== baseSha) {
          throw new Error(`Verification failed: "${oldBranch}" was not rewound to ${baseSha}.`);
        }
        verified.push(`Moved "${oldBranch}" back to ${baseSha.slice(0, 7)}.`);
      } else {
        verified.push(
          `Commit appears pushed to a remote; left "${oldBranch}" where it is for teammate safety.`,
        );
      }
    }

    if (!sandbox) {
      const fpAfter = await fingerprint(repoRoot);
      updateJournalEntry(repoRoot, plan.id, {
        status: 'applied',
        fingerprintAfter: fpAfter,
      });
      verified.push(`Backup saved at ${backupRef}.`);
    }

    return {
      ok: true,
      exitCode: 0,
      message: verified[0] ?? 'Plan applied.',
      backupRef,
      ...(journalPath ? { journalPath } : {}),
      verified,
      undoHint: 'Run `keptwork undo` to reverse this change (if nothing changes in the meantime).',
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (!sandbox) {
      updateJournalEntry(repoRoot, plan.id, {
        status: 'failed',
        error: msg,
      });
    }
    return {
      ok: false,
      exitCode: 1,
      message: `Apply failed: ${msg}`,
      backupRef,
      ...(journalPath ? { journalPath } : {}),
      verified,
    };
  }
}
