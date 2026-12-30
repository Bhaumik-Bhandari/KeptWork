import { randomUUID } from 'node:crypto';
import { applyPlan } from '../apply/apply.js';
import { fingerprint } from '../core/fingerprint.js';
import { isValidBranchName, runGit } from '../core/git.js';
import { makeSandbox } from '../core/sandbox.js';
import type { Candidate, Plan, Result } from '../core/types.js';
import { analyzeAffected } from './affected.js';
import { readTreeHashes, verifyRehearsal } from './checks.js';
import { collectPlanDiffs } from './diff.js';

export type BuildPlansOptions = {
  /** Base commit SHA when offering wrong-branch move (F10). */
  wrongBranchBase?: string;
  /** Old branch name for wrong-branch plan (defaults to current branch). */
  oldBranch?: string;
  /** Custom name for the recovered branch. */
  branchName?: string;
};

export type RehearseOptions = {
  oldBranch?: string;
};

async function getCurrentBranch(repoPath: string): Promise<string | null> {
  const res = await runGit(['symbolic-ref', '--quiet', '--short', 'HEAD'], {
    cwd: repoPath,
    allowFailure: true,
  });
  return res.exitCode === 0 ? res.stdout.trim() : null;
}

async function getHeadSha(repoPath: string): Promise<string | null> {
  const res = await runGit(['rev-parse', '--verify', 'HEAD'], {
    cwd: repoPath,
    allowFailure: true,
  });
  return res.exitCode === 0 ? res.stdout.trim() : null;
}

async function branchExists(repoPath: string, branch: string): Promise<boolean> {
  const res = await runGit(['show-ref', '--verify', '--quiet', `refs/heads/${branch}`], {
    cwd: repoPath,
    allowFailure: true,
  });
  return res.exitCode === 0;
}

async function isAncestor(repoPath: string, ancestor: string, descendant: string): Promise<boolean> {
  const res = await runGit(['merge-base', '--is-ancestor', ancestor, descendant], {
    cwd: repoPath,
    allowFailure: true,
  });
  return res.exitCode === 0;
}

async function pickFreeBranchName(repoPath: string, preferred: string, shortSha: string): Promise<string> {
  const cleaned = preferred.trim().replace(/^refs\/heads\//, '');
  if (cleaned && (await isValidBranchName(cleaned, repoPath)) && !(await branchExists(repoPath, cleaned))) {
    return cleaned;
  }
  const baseCandidate = `keptwork/recovered-${shortSha}`;
  if (!(await branchExists(repoPath, baseCandidate))) {
    return baseCandidate;
  }
  for (let i = 2; i < 100; i += 1) {
    const attempt = `${baseCandidate}-${i}`;
    if (!(await branchExists(repoPath, attempt))) {
      return attempt;
    }
  }
  return `keptwork/recovered-${shortSha}-${randomUUID().slice(0, 4)}`;
}

/**
 * Builds candidate recovery plans for a chosen commit (tasks B1, B3, B5).
 * If history diverged, offers only "new-branch" (spec section 6.5).
 * Never returns a git reset --hard plan.
 */
export async function buildPlans(
  candidate: Candidate,
  repoPath: string,
  options: BuildPlansOptions = {},
): Promise<Plan[]> {
  const fp = await fingerprint(repoPath);
  const currentBranch = await getCurrentBranch(repoPath);
  const headSha = await getHeadSha(repoPath);
  const shortSha = candidate.commit.sha.slice(0, 7);

  const preferred =
    options.branchName ??
    candidate.branchHint ??
    `keptwork/recovered-${shortSha}`;
  const newBranchName = await pickFreeBranchName(repoPath, preferred, shortSha);

  const plans: Plan[] = [];

  // Always offer the safest plan first: create a new branch at the lost commit.
  plans.push({
    id: `plan-new-${shortSha}-${randomUUID().slice(0, 6)}`,
    kind: 'new-branch',
    target: candidate.commit.sha,
    branch: newBranchName,
    ...(headSha ? { base: headSha } : {}),
    recommended: true,
    fingerprint: fp,
  });

  // Stretch F9: restore current branch if HEAD is a strict ancestor of target (fast-forward).
  if (currentBranch && headSha && headSha !== candidate.commit.sha) {
    const canFf = await isAncestor(repoPath, headSha, candidate.commit.sha);
    if (canFf) {
      plans.push({
        id: `plan-restore-${shortSha}-${randomUUID().slice(0, 6)}`,
        kind: 'restore',
        target: candidate.commit.sha,
        branch: currentBranch,
        base: headSha,
        recommended: false,
        fingerprint: fp,
      });
    }
  }

  // Stretch F10: move commits off wrong branch when caller supplies the base commit.
  if (options.wrongBranchBase && headSha && options.wrongBranchBase !== candidate.commit.sha) {
    const movedBranchName = await pickFreeBranchName(
      repoPath,
      options.branchName ?? `keptwork/moved-${shortSha}`,
      shortSha,
    );
    plans.push({
      id: `plan-wrong-${shortSha}-${randomUUID().slice(0, 6)}`,
      kind: 'wrong-branch',
      target: candidate.commit.sha,
      branch: movedBranchName,
      base: options.wrongBranchBase,
      recommended: false,
      fingerprint: fp,
    });
  }

  return plans;
}

/**
 * Rehearses a plan inside a fresh isolated sandbox copy (F3, tasks B1-B5).
 * Original repository is never modified.
 */
export async function rehearse(
  plan: Plan,
  repoPath: string,
  options: RehearseOptions = {},
): Promise<Result> {
  const sandbox = await makeSandbox(repoPath);
  try {
    const beforeHeadRes = await runGit(['rev-parse', '--verify', 'HEAD'], {
      cwd: sandbox.path,
      sandbox: true,
      allowFailure: true,
    });
    const beforeHeadSha = beforeHeadRes.exitCode === 0 ? beforeHeadRes.stdout.trim() : '';
    const beforeBranchRes = await runGit(['symbolic-ref', '--quiet', '--short', 'HEAD'], {
      cwd: sandbox.path,
      sandbox: true,
      allowFailure: true,
    });
    const beforeBranch =
      beforeBranchRes.exitCode === 0 ? beforeBranchRes.stdout.trim() : undefined;

    const beforeTree = await readTreeHashes(sandbox.path, 'HEAD', true);

    // Detect staged edits before applying restore plan so user is warned about undo behavior (spec 6.9).
    let hasStagedEdits = false;
    if (plan.kind === 'restore') {
      const stagedRes = await runGit(['diff', '--cached', '--name-only'], {
        cwd: sandbox.path,
        sandbox: true,
        allowFailure: true,
      });
      hasStagedEdits = stagedRes.exitCode === 0 && stagedRes.stdout.trim().length > 0;
    }

    const oldBranch = options.oldBranch ?? beforeBranch;
    let pushed = false;
    if (plan.kind === 'wrong-branch') {
      const remoteRes = await runGit(['branch', '-r', '--contains', plan.target], {
        cwd: sandbox.path,
        sandbox: true,
        allowFailure: true,
      });
      pushed = remoteRes.exitCode === 0 && remoteRes.stdout.trim().length > 0;
    }

    const outcome = await applyPlan(plan, sandbox.path, {
      sandbox: true,
      ...(oldBranch ? { oldBranch } : {}),
    });

    if (!outcome.ok) {
      return {
        plan,
        goalMet: false,
        kept: [],
        changed: [],
        lost: [],
        affected: [],
        warnings: [outcome.message],
      };
    }

    const checks = await verifyRehearsal(sandbox.path, plan, beforeTree, beforeHeadSha, {
      ...(oldBranch ? { oldBranch } : {}),
      pushed,
    });
    const warnings = [...checks.warnings];

    if (plan.kind === 'restore' && hasStagedEdits) {
      warnings.push(
        'Note: staged changes exist. Undoing this restore runs git reset --keep, which keeps file edits but unstages them.',
      );
    }

    let affectedGroups: Result['affected'] = [];
    if (plan.kind === 'wrong-branch' && plan.base) {
      if (pushed) {
        warnings.push(
          `Commit appears pushed to a remote; only the new branch "${plan.branch}" will be created and "${oldBranch ?? 'the old branch'}" will stay untouched.`,
        );
      } else {
        const affectedReport = await analyzeAffected(sandbox.path, plan.target, plan.base, {
          sandbox: true,
          ...(oldBranch ? { movedBranch: oldBranch } : {}),
        });
        affectedGroups = affectedReport.groups;
        warnings.push(affectedReport.note);
        if (affectedReport.reachableElsewhere.length > 0) {
          warnings.push(
            `${affectedReport.reachableElsewhere.length} moved commit(s) remain reachable from another branch or ref.`,
          );
        }
      }
    }

    const diffs = await collectPlanDiffs(sandbox.path, plan, beforeHeadSha);

    return {
      plan,
      goalMet: checks.goalMet,
      kept: checks.kept,
      changed: checks.changed,
      lost: checks.lost,
      affected: affectedGroups,
      warnings,
      diffs,
    };
  } finally {
    sandbox.cleanup();
  }
}

/**
 * Generates an informational warning showing what the unsafe command
 * `git reset --hard <sha>` would lose. Keptwork never executes it.
 */
export async function describeUnsafeHardReset(
  repoPath: string,
  targetSha: string,
): Promise<string[]> {
  const notes: string[] = [
    `Note (never applied by Keptwork): running \`git reset --hard ${targetSha.slice(0, 7)}\` directly would discard uncommitted tracked edits and staged changes.`,
  ];
  const statusRes = await runGit(['status', '--porcelain'], {
    cwd: repoPath,
    allowFailure: true,
  });
  if (statusRes.exitCode === 0 && statusRes.stdout.trim()) {
    const count = statusRes.stdout.trim().split(/\r?\n/).length;
    notes.push(`It would overwrite or drop ${count} file(s) with local changes right now.`);
  }
  return notes;
}
