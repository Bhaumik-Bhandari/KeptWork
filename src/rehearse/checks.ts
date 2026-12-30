import { runGit } from '../core/git.js';
import type { Plan } from '../core/types.js';

export type RehearsalChecks = {
  goalMet: boolean;
  kept: string[];
  changed: string[];
  lost: string[];
  warnings: string[];
  fsckOk: boolean;
};

async function readTreeHashes(
  repoPath: string,
  ref: string,
  sandbox: boolean,
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const res = await runGit(['ls-tree', '-r', '-z', ref], {
    cwd: repoPath,
    sandbox,
    allowFailure: true,
  });
  if (res.exitCode !== 0) {
    return map;
  }
  for (const entry of res.stdout.split('\0')) {
    if (!entry) {
      continue;
    }
    const tabIdx = entry.indexOf('\t');
    if (tabIdx === -1) {
      continue;
    }
    const meta = entry.slice(0, tabIdx).split(/\s+/);
    const filePath = entry.slice(tabIdx + 1);
    const sha = meta[2];
    if (filePath && sha) {
      map.set(filePath, sha);
    }
  }
  return map;
}

export function diffTrees(
  before: ReadonlyMap<string, string>,
  after: ReadonlyMap<string, string>,
): { kept: string[]; changed: string[]; lost: string[] } {
  const kept: string[] = [];
  const changed: string[] = [];
  const lost: string[] = [];

  for (const [file, beforeHash] of before.entries()) {
    const afterHash = after.get(file);
    if (afterHash === undefined) {
      lost.push(file);
    } else if (afterHash === beforeHash) {
      kept.push(file);
    } else {
      changed.push(file);
    }
  }
  for (const file of after.keys()) {
    if (!before.has(file)) {
      changed.push(file);
    }
  }

  return {
    kept: kept.sort(),
    changed: changed.sort(),
    lost: lost.sort(),
  };
}

/**
 * Verifies a rehearsed sandbox after applying a plan (task B2):
 * - target commit is reachable from the resulting branch or HEAD
 * - tree file hashes match expectations (kept / changed / lost)
 * - git fsck reports no corruption
 */
export async function verifyRehearsal(
  sandboxPath: string,
  plan: Plan,
  beforeTree: ReadonlyMap<string, string>,
  beforeHeadSha: string,
  options: { oldBranch?: string; pushed?: boolean } = {},
): Promise<RehearsalChecks> {
  const warnings: string[] = [];
  let goalMet = true;

  // 1. Check reachability of target commit from the resulting branch.
  const targetRef =
    plan.kind === 'new-branch' || plan.kind === 'wrong-branch'
      ? `refs/heads/${plan.branch}`
      : 'HEAD';

  const resolveRes = await runGit(['rev-parse', '--verify', targetRef], {
    cwd: sandboxPath,
    sandbox: true,
    allowFailure: true,
  });
  if (resolveRes.exitCode !== 0) {
    goalMet = false;
    warnings.push(`Expected reference ${targetRef} was not found after rehearsal.`);
  } else {
    const isReachable = await runGit(
      ['merge-base', '--is-ancestor', plan.target, resolveRes.stdout.trim()],
      { cwd: sandboxPath, sandbox: true, allowFailure: true },
    );
    if (isReachable.exitCode !== 0) {
      goalMet = false;
      warnings.push(`Target commit ${plan.target.slice(0, 7)} is not reachable from ${targetRef}.`);
    }
  }

  // 2. Compare file hashes before vs after.
  const afterTree = await readTreeHashes(sandboxPath, targetRef, true);
  const { kept, changed, lost } = diffTrees(beforeTree, afterTree);

  // Confirm target commit's own blob hashes actually exist in the resulting tree.
  const targetTree = await readTreeHashes(sandboxPath, plan.target, true);
  for (const [file, expectedSha] of targetTree.entries()) {
    if (afterTree.get(file) !== expectedSha) {
      goalMet = false;
      warnings.push(`File hash mismatch for ${file} after rehearsal.`);
    }
  }

  // For new-branch plans, ensure original HEAD did not move unexpectedly.
  if (plan.kind === 'new-branch') {
    const afterHeadRes = await runGit(['rev-parse', '--verify', 'HEAD'], {
      cwd: sandboxPath,
      sandbox: true,
      allowFailure: true,
    });
    if (afterHeadRes.exitCode === 0 && afterHeadRes.stdout.trim() !== beforeHeadSha) {
      goalMet = false;
      warnings.push('HEAD moved unexpectedly during a new-branch rehearsal.');
    }
  }

  // For wrong-branch plans, verify oldBranch stayed at target (pushed) or rewound to base (unpushed).
  if (plan.kind === 'wrong-branch' && options.oldBranch && plan.base) {
    const oldBranchRes = await runGit(['rev-parse', '--verify', `refs/heads/${options.oldBranch}`], {
      cwd: sandboxPath,
      sandbox: true,
      allowFailure: true,
    });
    const actualOldTip = oldBranchRes.exitCode === 0 ? oldBranchRes.stdout.trim() : '';
    const expectedOldTip = options.pushed ? plan.target : plan.base;
    if (actualOldTip !== expectedOldTip) {
      goalMet = false;
      warnings.push(
        `Branch "${options.oldBranch}" ended at ${actualOldTip ? actualOldTip.slice(0, 7) : 'missing'}, expected ${expectedOldTip.slice(0, 7)}.`,
      );
    }
  }

  // 3. Integrity check via git fsck (read-only).
  const fsckRes = await runGit(['fsck', '--no-progress'], {
    cwd: sandboxPath,
    sandbox: true,
    allowFailure: true,
  });
  // fsck exits non-zero only on corruption/errors (dangling objects are printed to stdout with exit 0).
  const fsckOk = fsckRes.exitCode === 0;
  if (!fsckOk) {
    goalMet = false;
    warnings.push(`git fsck reported an integrity problem: ${fsckRes.stderr.trim() || fsckRes.stdout.trim()}`);
  }

  return {
    goalMet,
    kept,
    changed,
    lost,
    warnings,
    fsckOk,
  };
}

export { readTreeHashes };
