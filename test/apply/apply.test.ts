import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyPlan } from '../../src/apply/apply.js';
import { appendJournalEntry, listBackupRefs } from '../../src/apply/journal.js';
import { undoLast } from '../../src/apply/undo.js';
import { fingerprint } from '../../src/core/fingerprint.js';
import type { Plan } from '../../src/core/types.js';
import {
  createHostileConfigRepo,
  createIgnoredFileRepo,
  createLostCommitRepo,
  createWrongBranchRepo,
  fixtureGit,
} from '../fixtures/index.js';

describe('src/apply/ (A1, A2, A3, A4)', () => {
  it('applies and undoes a new-branch plan with backup ref and journal', async () => {
    const repo = createLostCommitRepo();
    try {
      const fp = await fingerprint(repo.path);
      const plan: Plan = {
        id: 'test-new-1',
        kind: 'new-branch',
        target: repo.lostSha,
        branch: 'keptwork/recovered-test',
        recommended: true,
        fingerprint: fp,
      };

      const applied = await applyPlan(plan, repo.path);
      expect(applied.ok).toBe(true);
      expect(applied.exitCode).toBe(0);
      expect(fixtureGit(repo.path, ['rev-parse', 'refs/heads/keptwork/recovered-test'])).toBe(
        repo.lostSha,
      );
      expect(await listBackupRefs(repo.path)).toContain('refs/keptwork/backup/test-new-1');

      const undone = await undoLast(repo.path);
      expect(undone.ok).toBe(true);
      expect(undone.exitCode).toBe(0);
      expect(await fingerprint(repo.path)).toBe(fp);
    } finally {
      repo.cleanup();
    }
  });

  it('refuses name clash and exits 3 if repo state changed since rehearsal', async () => {
    const repo = createLostCommitRepo();
    try {
      const fp = await fingerprint(repo.path);
      const clashPlan: Plan = {
        id: 'test-clash',
        kind: 'new-branch',
        target: repo.lostSha,
        branch: 'main',
        recommended: true,
        fingerprint: fp,
      };
      const clashRes = await applyPlan(clashPlan, repo.path);
      expect(clashRes.ok).toBe(false);
      expect(clashRes.exitCode).toBe(2);

      // Mutate working tree after rehearsal -> must exit 3.
      fs.writeFileSync(path.join(repo.path, 'dirty.txt'), 'changed\n', 'utf8');
      const stalePlan: Plan = {
        id: 'test-stale',
        kind: 'new-branch',
        target: repo.lostSha,
        branch: 'keptwork/recovered-stale',
        recommended: true,
        fingerprint: fp,
      };
      const staleRes = await applyPlan(stalePlan, repo.path);
      expect(staleRes.ok).toBe(false);
      expect(staleRes.exitCode).toBe(3);
    } finally {
      repo.cleanup();
    }
  });

  it('refuses undo when an interrupted pending apply is recorded', async () => {
    const repo = createLostCommitRepo();
    try {
      const fp = await fingerprint(repo.path);
      appendJournalEntry(repo.path, {
        id: 'interrupted-1',
        plan: {
          id: 'interrupted-1',
          kind: 'new-branch',
          target: repo.lostSha,
          branch: 'keptwork/interrupted',
          recommended: true,
          fingerprint: fp,
        },
        backupRef: 'refs/keptwork/backup/interrupted-1',
        previousHead: repo.baseSha,
        previousBranch: 'main',
        previousBranchTip: repo.baseSha,
        fingerprintBefore: fp,
        fingerprintAfter: null,
        createdAt: Date.now(),
        status: 'pending',
      });

      const res = await undoLast(repo.path);
      expect(res.ok).toBe(false);
      expect(res.exitCode).toBe(1);
      expect(res.message).toMatch(/interrupted/i);
    } finally {
      repo.cleanup();
    }
  });

  it('refuses restore when an ignored file would be overwritten (spec 6.5 & 6.9)', async () => {
    const repo = createIgnoredFileRepo();
    try {
      const fp = await fingerprint(repo.path);
      const plan: Plan = {
        id: 'test-restore-ignored',
        kind: 'restore',
        target: repo.targetSha,
        branch: 'main',
        base: repo.baseSha,
        recommended: false,
        fingerprint: fp,
      };
      const res = await applyPlan(plan, repo.path);
      expect(res.ok).toBe(false);
      expect(res.exitCode).toBe(2);
      expect(res.message).toContain(repo.ignoredFile);
      expect(fs.readFileSync(path.join(repo.path, repo.ignoredFile), 'utf8')).toBe(
        repo.ignoredContent,
      );
    } finally {
      repo.cleanup();
    }
  });

  it('applies and undoes restore after reset (F9)', async () => {
    const repo = createLostCommitRepo();
    try {
      const fp = await fingerprint(repo.path);
      const plan: Plan = {
        id: 'test-restore-ok',
        kind: 'restore',
        target: repo.lostSha,
        branch: 'main',
        base: repo.baseSha,
        recommended: false,
        fingerprint: fp,
      };
      const applied = await applyPlan(plan, repo.path);
      expect(applied.ok).toBe(true);
      expect(fixtureGit(repo.path, ['rev-parse', 'HEAD'])).toBe(repo.lostSha);

      const undone = await undoLast(repo.path);
      expect(undone.ok).toBe(true);
      expect(fixtureGit(repo.path, ['rev-parse', 'HEAD'])).toBe(repo.baseSha);
    } finally {
      repo.cleanup();
    }
  });

  it('moves unpushed wrong-branch commits and rewinds old branch, then undoes (F10)', async () => {
    const repo = createWrongBranchRepo({ pushed: false });
    try {
      const fp = await fingerprint(repo.path);
      const plan: Plan = {
        id: 'test-wrong-unpushed',
        kind: 'wrong-branch',
        target: repo.tipSha,
        branch: 'feature/moved',
        base: repo.baseSha,
        recommended: false,
        fingerprint: fp,
      };
      const applied = await applyPlan(plan, repo.path, { oldBranch: 'main' });
      expect(applied.ok).toBe(true);
      expect(fixtureGit(repo.path, ['symbolic-ref', '--short', 'HEAD'])).toBe('feature/moved');
      expect(fixtureGit(repo.path, ['rev-parse', 'refs/heads/main'])).toBe(repo.baseSha);

      const undone = await undoLast(repo.path);
      expect(undone.ok).toBe(true);
      expect(fixtureGit(repo.path, ['symbolic-ref', '--short', 'HEAD'])).toBe('main');
      expect(fixtureGit(repo.path, ['rev-parse', 'refs/heads/main'])).toBe(repo.tipSha);
    } finally {
      repo.cleanup();
    }
  });

  it('creates new branch ONLY and leaves old branch untouched when wrong-branch commit was pushed', async () => {
    const repo = createWrongBranchRepo({ pushed: true });
    try {
      const fp = await fingerprint(repo.path);
      const plan: Plan = {
        id: 'test-wrong-pushed',
        kind: 'wrong-branch',
        target: repo.tipSha,
        branch: 'feature/moved-pushed',
        base: repo.baseSha,
        recommended: false,
        fingerprint: fp,
      };
      const applied = await applyPlan(plan, repo.path, { oldBranch: 'main' });
      expect(applied.ok).toBe(true);
      expect(fixtureGit(repo.path, ['symbolic-ref', '--short', 'HEAD'])).toBe(
        'feature/moved-pushed',
      );
      // Old branch must stay at tipSha because it was pushed!
      expect(fixtureGit(repo.path, ['rev-parse', 'refs/heads/main'])).toBe(repo.tipSha);

      const undone = await undoLast(repo.path);
      expect(undone.ok).toBe(true);
      expect(fixtureGit(repo.path, ['symbolic-ref', '--short', 'HEAD'])).toBe('main');
      expect(fixtureGit(repo.path, ['rev-parse', 'refs/heads/main'])).toBe(repo.tipSha);
    } finally {
      repo.cleanup();
    }
  });

  it('never executes hostile hooks during apply or undo', async () => {
    const repo = createHostileConfigRepo();
    try {
      const headSha = fixtureGit(repo.path, ['rev-parse', 'HEAD']);
      const fp = await fingerprint(repo.path);
      const plan: Plan = {
        id: 'test-hostile-apply',
        kind: 'new-branch',
        target: headSha,
        branch: 'keptwork/safe-copy',
        recommended: true,
        fingerprint: fp,
      };
      const applied = await applyPlan(plan, repo.path);
      expect(applied.ok).toBe(true);
      const undone = await undoLast(repo.path);
      expect(undone.ok).toBe(true);
      expect(fs.existsSync(repo.markerFile)).toBe(false);
    } finally {
      repo.cleanup();
    }
  });
});
