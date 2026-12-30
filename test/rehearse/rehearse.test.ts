import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { fingerprint } from '../../src/core/fingerprint.js';
import { makeSandbox } from '../../src/core/sandbox.js';
import { findCandidates } from '../../src/find/commits.js';
import { analyzeAffected } from '../../src/rehearse/affected.js';
import { buildPlans, describeUnsafeHardReset, rehearse } from '../../src/rehearse/plans.js';
import {
  createDeletedBranchRepo,
  createLostCommitRepo,
  createTeammateCommitsRepo,
  createWrongBranchRepo,
  fixtureGit,
} from '../fixtures/index.js';

describe('src/rehearse/ (B1-B5)', () => {
  it('rehearses new-branch on lost-commit fixture without changing original repo', async () => {
    const repo = createLostCommitRepo();
    try {
      const fpBefore = await fingerprint(repo.path);
      const sandbox = await makeSandbox(repo.path);
      let candidate;
      try {
        const candidates = await findCandidates(sandbox);
        candidate = candidates[0];
      } finally {
        sandbox.cleanup();
      }
      expect(candidate).toBeDefined();

      const plans = await buildPlans(candidate!, repo.path);
      expect(plans.length).toBeGreaterThanOrEqual(1);
      expect(plans[0]?.kind).toBe('new-branch');
      expect(plans[0]?.recommended).toBe(true);

      const result = await rehearse(plans[0]!, repo.path);
      expect(result.goalMet).toBe(true);
      expect(result.lost).toEqual([]);
      expect(result.changed).toContain(repo.lostFile);
      expect(await fingerprint(repo.path)).toBe(fpBefore);

      const resetNote = await describeUnsafeHardReset(repo.path, repo.lostSha);
      expect(resetNote[0]).toMatch(/never applied/i);
    } finally {
      repo.cleanup();
    }
  });

  it('reports goalMet=false when rehearsing a broken plan target', async () => {
    const repo = createLostCommitRepo();
    try {
      const fp = await fingerprint(repo.path);
      const broken = await rehearse(
        {
          id: 'broken-plan',
          kind: 'new-branch',
          target: 'f'.repeat(40),
          branch: 'keptwork/broken',
          recommended: true,
          fingerprint: fp,
        },
        repo.path,
      );
      expect(broken.goalMet).toBe(false);
      expect(broken.warnings.length).toBeGreaterThan(0);
    } finally {
      repo.cleanup();
    }
  });

  it('offers only new-branch when history diverged (deleted branch)', async () => {
    const repo = createDeletedBranchRepo();
    try {
      const sandbox = await makeSandbox(repo.path);
      let candidate;
      try {
        const candidates = await findCandidates(sandbox);
        candidate = candidates.find((c) => c.commit.sha === repo.deletedTipSha);
      } finally {
        sandbox.cleanup();
      }
      expect(candidate).toBeDefined();

      const plans = await buildPlans(candidate!, repo.path);
      expect(plans[0]?.kind).toBe('new-branch');
      const result = await rehearse(plans[0]!, repo.path);
      expect(result.goalMet).toBe(true);
      expect(result.changed).toContain(repo.file);

      // Now advance main so history truly diverged; only new-branch may be offered (spec 6.5).
      fs.writeFileSync(path.join(repo.path, 'main-work.txt'), 'diverged commit\n', 'utf8');
      fixtureGit(repo.path, ['add', '--', 'main-work.txt']);
      fixtureGit(repo.path, ['commit', '-m', 'Advance main']);
      const divergedPlans = await buildPlans(candidate!, repo.path);
      expect(divergedPlans.length).toBe(1);
      expect(divergedPlans.every((p) => p.kind === 'new-branch')).toBe(true);
    } finally {
      repo.cleanup();
    }
  });

  it('groups affected teammate commits and notes last fetch time (F7)', async () => {
    const repo = createTeammateCommitsRepo();
    try {
      const report = await analyzeAffected(repo.path, repo.tipSha, repo.baseSha, {
        movedBranch: 'main',
      });
      const authors = report.groups.map((g) => g.author);
      expect(authors).toEqual(['Maya', 'Noah']);
      expect(report.note).toMatch(/as of last fetch/i);
      expect(report.note.toLowerCase()).not.toContain('nobody is affected');
      expect(report.lastFetchTime).not.toBeNull();
    } finally {
      repo.cleanup();
    }
  });

  it('warns on pushed wrong-branch rehearsal instead of rewinding old branch', async () => {
    const repo = createWrongBranchRepo({ pushed: true });
    try {
      const fp = await fingerprint(repo.path);
      const result = await rehearse(
        {
          id: 'wrong-pushed-rehearse',
          kind: 'wrong-branch',
          target: repo.tipSha,
          branch: 'feature/safe-copy',
          base: repo.baseSha,
          recommended: false,
          fingerprint: fp,
        },
        repo.path,
        { oldBranch: 'main' },
      );
      expect(result.goalMet).toBe(true);
      expect(result.warnings.some((w) => /pushed/i.test(w))).toBe(true);
    } finally {
      repo.cleanup();
    }
  });

  it('warns during restore rehearsal when staged edits would be unstaged by undo', async () => {
    const repo = createLostCommitRepo();
    try {
      const stagedPath = path.join(repo.path, 'staged-note.txt');
      fs.writeFileSync(stagedPath, 'keep this staged edit\n', 'utf8');
      fixtureGit(repo.path, ['add', '--', 'staged-note.txt']);

      const fp = await fingerprint(repo.path);
      const result = await rehearse(
        {
          id: 'restore-staged-warn',
          kind: 'restore',
          target: repo.lostSha,
          branch: 'main',
          base: repo.baseSha,
          recommended: false,
          fingerprint: fp,
        },
        repo.path,
      );
      expect(result.goalMet).toBe(true);
      expect(result.warnings.some((w) => /reset --keep/i.test(w) && /unstag/i.test(w))).toBe(true);
    } finally {
      repo.cleanup();
    }
  });

  it('verifies unpushed wrong-branch rehearsal rewinds old branch cleanly', async () => {
    const repo = createWrongBranchRepo({ pushed: false });
    try {
      const fp = await fingerprint(repo.path);
      const result = await rehearse(
        {
          id: 'wrong-unpushed-rehearse',
          kind: 'wrong-branch',
          target: repo.tipSha,
          branch: 'feature/moved-copy',
          base: repo.baseSha,
          recommended: false,
          fingerprint: fp,
        },
        repo.path,
        { oldBranch: 'main' },
      );
      expect(result.goalMet).toBe(true);
      // Original repo remains untouched.
      expect(fixtureGit(repo.path, ['rev-parse', 'refs/heads/main'])).toBe(repo.tipSha);
    } finally {
      repo.cleanup();
    }
  });
});
