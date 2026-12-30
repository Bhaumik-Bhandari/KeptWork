import path from 'node:path';
import { compareFingerprints, fingerprint } from '../core/fingerprint.js';
import { runGit } from '../core/git.js';
import type { ApplyOutcome } from '../core/types.js';
import { findIgnoredFileConflicts } from './apply.js';
import {
  findInterruptedApplies,
  findLastAppliedEntry,
  updateJournalEntry,
} from './journal.js';

async function getCurrentBranch(repoPath: string): Promise<string | null> {
  const res = await runGit(['symbolic-ref', '--quiet', '--short', 'HEAD'], {
    cwd: repoPath,
    allowFailure: true,
  });
  return res.exitCode === 0 ? res.stdout.trim() : null;
}

async function getRefSha(repoPath: string, fullRef: string): Promise<string | null> {
  const res = await runGit(['rev-parse', '--verify', fullRef], {
    cwd: repoPath,
    allowFailure: true,
  });
  return res.exitCode === 0 ? res.stdout.trim() : null;
}

/**
 * Reverses the last applied Keptwork action if nothing changed since (spec section 6.5).
 * Reports interrupted applies left in a pending state.
 */
export async function undoLast(repoPath: string): Promise<ApplyOutcome> {
  const repoRoot = path.resolve(repoPath);

  const interrupted = findInterruptedApplies(repoRoot);
  if (interrupted.length > 0) {
    const ids = interrupted.map((e) => e.id).join(', ');
    return {
      ok: false,
      exitCode: 1,
      message: `An earlier apply was interrupted (${ids}). Inspect refs/keptwork/backup/ before retrying.`,
      verified: [],
    };
  }

  const entry = findLastAppliedEntry(repoRoot);
  if (!entry) {
    return {
      ok: false,
      exitCode: 2,
      message: 'Nothing to undo. No applied Keptwork plan was found.',
      verified: [],
    };
  }

  if (entry.fingerprintAfter) {
    const currentFp = await fingerprint(repoRoot);
    if (!compareFingerprints(currentFp, entry.fingerprintAfter)) {
      return {
        ok: false,
        exitCode: 3,
        message: 'The repository changed since the last apply. Refusing automatic undo to protect newer work.',
        verified: [],
      };
    }
  }

  const { plan } = entry;
  const currentBranch = await getCurrentBranch(repoRoot);
  const verified: string[] = [];

  try {
    if (plan.kind === 'new-branch') {
      if (currentBranch === plan.branch) {
        return {
          ok: false,
          exitCode: 2,
          message: `Cannot delete branch "${plan.branch}" while it is checked out. Switch branches first.`,
          verified: [],
        };
      }
      await runGit(['update-ref', '-d', `refs/heads/${plan.branch}`, plan.target], {
        cwd: repoRoot,
      });
      verified.push(`Removed branch "${plan.branch}" (previously at ${plan.target.slice(0, 7)}).`);
    } else if (plan.kind === 'restore') {
      const tipSha = await getRefSha(repoRoot, 'HEAD');
      if (currentBranch !== plan.branch || tipSha !== plan.target) {
        return {
          ok: false,
          exitCode: 3,
          message: `Expected branch "${plan.branch}" at ${plan.target.slice(0, 7)}, found "${currentBranch ?? 'detached'}" at ${tipSha?.slice(0, 7) ?? 'missing'}.`,
          verified: [],
        };
      }
      const oldSha = entry.previousHead;
      // CRITICAL (spec 6.9): git reset --keep overwrites ignored files, so check first!
      const conflicts = await findIgnoredFileConflicts(repoRoot, tipSha, oldSha);
      if (conflicts.length > 0) {
        return {
          ok: false,
          exitCode: 2,
          message: `Undo refused because untracked or ignored files would be overwritten: ${conflicts.join(', ')}.`,
          verified: [],
        };
      }
      await runGit(['reset', '--keep', oldSha], { cwd: repoRoot });
      const afterHead = await getRefSha(repoRoot, 'HEAD');
      if (afterHead !== oldSha) {
        throw new Error(`Undo verification failed: HEAD is ${afterHead ?? 'missing'}, expected ${oldSha}.`);
      }
      verified.push(`Restored "${plan.branch}" back to ${oldSha.slice(0, 7)}.`);
      verified.push('Note: git reset --keep keeps file edits, but any staged changes become unstaged.');
    } else if (plan.kind === 'wrong-branch') {
      const oldBranch = entry.previousBranch;
      const tipSha = plan.target;
      const baseSha = plan.base;
      if (!oldBranch || !baseSha) {
        return {
          ok: false,
          exitCode: 1,
          message: 'Journal entry is missing old branch details needed to undo.',
          verified: [],
        };
      }

      const oldCurrentSha = await getRefSha(repoRoot, `refs/heads/${oldBranch}`);
      if (oldCurrentSha === baseSha) {
        // Restore OLD branch back to TIP (only succeeds if OLD is still at BASE).
        await runGit(['update-ref', `refs/heads/${oldBranch}`, tipSha, baseSha], {
          cwd: repoRoot,
        });
        verified.push(`Restored "${oldBranch}" back to ${tipSha.slice(0, 7)}.`);
      } else if (oldCurrentSha === tipSha) {
        verified.push(`"${oldBranch}" was already at ${tipSha.slice(0, 7)} (pushed case).`);
      } else {
        return {
          ok: false,
          exitCode: 3,
          message: `Branch "${oldBranch}" moved unexpectedly since apply. Refusing undo.`,
          verified: [],
        };
      }

      await runGit(['switch', oldBranch], { cwd: repoRoot });
      await runGit(['update-ref', '-d', `refs/heads/${plan.branch}`, tipSha], {
        cwd: repoRoot,
      });
      verified.push(`Switched back to "${oldBranch}" and removed "${plan.branch}".`);
    }

    updateJournalEntry(repoRoot, entry.id, { status: 'undone' });
    return {
      ok: true,
      exitCode: 0,
      message: verified[0] ?? 'Undo complete.',
      backupRef: entry.backupRef,
      verified,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      exitCode: 1,
      message: `Undo failed: ${msg}`,
      verified,
    };
  }
}
