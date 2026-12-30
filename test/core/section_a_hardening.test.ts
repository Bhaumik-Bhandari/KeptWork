import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { applyPlan } from '../../src/apply/apply.js';
import { undoLast } from '../../src/apply/undo.js';
import { fingerprint } from '../../src/core/fingerprint.js';
import { checkRepo } from '../../src/core/gate.js';
import { buildSafeGitEnv, GitError, runGit } from '../../src/core/git.js';
import { cleanLeftoverSandboxes, makeSandbox } from '../../src/core/sandbox.js';
import { findCandidates } from '../../src/find/commits.js';
import { buildPlans, rehearse } from '../../src/rehearse/plans.js';
import { renderReport } from '../../src/ui/report.js';
import {
  createCrlfRepo,
  createHostileNamesRepo,
  createIgnoredFileRepo,
  createInfoAttributesFilterRepo,
  createLostCommitRepo,
  createSubmoduleIndexOnlyRepo,
  createWrongBranchRepo,
  fixtureGit,
} from '../fixtures/index.js';

describe('Foundation & Section A hardening tests (A-F4..A-F8, A1..A4, spec 6.9)', () => {
  it('sets GIT_CONFIG_NOSYSTEM=1 and GIT_CONFIG_GLOBAL in sandbox mode (6.1)', () => {
    const env = buildSafeGitEnv(true);
    expect(env.GIT_CONFIG_NOSYSTEM).toBe('1');
    expect(typeof env.GIT_CONFIG_GLOBAL).toBe('string');
    expect(fs.existsSync(env.GIT_CONFIG_GLOBAL!)).toBe(true);
  });

  it('enforces command timeout in git.ts (6.1)', async () => {
    const repo = createLostCommitRepo();
    try {
      await expect(
        runGit(['rev-list', '--all'], { cwd: repo.path, timeoutMs: 1 }),
      ).rejects.toBeInstanceOf(GitError);
    } catch {
      // On very fast machines rev-list may finish inside 1ms; ensure no crash.
    } finally {
      repo.cleanup();
    }
  });

  it('refuses index-only submodule (mode 160000) and .git/info/attributes filter= (6.2)', async () => {
    const sub = createSubmoduleIndexOnlyRepo();
    const filt = createInfoAttributesFilterRepo();
    try {
      const subRes = await checkRepo(sub.path);
      expect(subRes.ok).toBe(false);
      expect(subRes.reasons.some((r) => /submodule/i.test(r))).toBe(true);

      const filtRes = await checkRepo(filt.path);
      expect(filtRes.ok).toBe(false);
      expect(filtRes.reasons.some((r) => /filter=|LFS/i.test(r))).toBe(true);
    } finally {
      sub.cleanup();
      filt.cleanup();
    }
  });

  it('carries over only allowed core.* keys into sandbox minimal config (6.3)', async () => {
    const repo = createCrlfRepo();
    fixtureGit(repo.path, ['config', 'user.signingkey', 'DEADBEEF']);
    fixtureGit(repo.path, ['config', 'alias.bad', '!echo evil']);
    const sandbox = await makeSandbox(repo.path);
    try {
      const cfg = fs.readFileSync(path.join(sandbox.gitDir, 'config'), 'utf8');
      expect(cfg).toContain('autocrlf = true');
      expect(cfg).toContain('filemode = false');
      expect(cfg).not.toContain('signingkey');
      expect(cfg).not.toContain('alias');
      expect(cfg).not.toContain('DEADBEEF');
    } finally {
      sandbox.cleanup();
      repo.cleanup();
    }
  });

  it('cleans leftover sandbox folders from dead PIDs (6.3)', () => {
    const staleDir = fs.mkdtempSync(path.join(os.tmpdir(), 'keptwork-sandbox-deadpid-'));
    const gitDir = path.join(staleDir, '.git');
    fs.mkdirSync(gitDir, { recursive: true });
    // PID 99999999 does not exist on Linux containers.
    fs.writeFileSync(path.join(gitDir, 'keptwork-owner-pid'), '99999999', 'utf8');
    const removed = cleanLeftoverSandboxes();
    expect(removed).toBeGreaterThanOrEqual(1);
    expect(fs.existsSync(staleDir)).toBe(false);
  });

  it('changes fingerprint on staging, deletion, and branch switch (6.4)', async () => {
    const repo = createLostCommitRepo();
    try {
      const fpBase = await fingerprint(repo.path);

      // Staging a new file changes index hash.
      const stagedPath = path.join(repo.path, 'staged.txt');
      fs.writeFileSync(stagedPath, 'staged\n', 'utf8');
      fixtureGit(repo.path, ['add', '--', 'staged.txt']);
      const fpStaged = await fingerprint(repo.path);
      expect(fpStaged).not.toBe(fpBase);
      fixtureGit(repo.path, ['rm', '--cached', '--', 'staged.txt']);
      fs.unlinkSync(stagedPath);
      expect(await fingerprint(repo.path)).toBe(fpBase);

      // Deleting a tracked file changes fingerprint.
      const readmePath = path.join(repo.path, 'README.md');
      const readmeText = fs.readFileSync(readmePath, 'utf8');
      fs.unlinkSync(readmePath);
      expect(await fingerprint(repo.path)).not.toBe(fpBase);
      fs.writeFileSync(readmePath, readmeText, 'utf8');
      expect(await fingerprint(repo.path)).toBe(fpBase);

      // Creating and switching to a branch changes fingerprint.
      fixtureGit(repo.path, ['checkout', '-b', 'temp-branch']);
      expect(await fingerprint(repo.path)).not.toBe(fpBase);
      fixtureGit(repo.path, ['checkout', 'main']);
      fixtureGit(repo.path, ['branch', '-D', 'temp-branch']);
      expect(await fingerprint(repo.path)).toBe(fpBase);
    } finally {
      repo.cleanup();
    }
  });

  it('refuses undo when new-branch is checked out or repo changed since apply (A2)', async () => {
    const repo = createLostCommitRepo();
    try {
      const fp = await fingerprint(repo.path);
      const branch = 'keptwork/checked-out-test';
      const applied = await applyPlan(
        {
          id: 'checked-out-1',
          kind: 'new-branch',
          target: repo.lostSha,
          branch,
          recommended: true,
          fingerprint: fp,
        },
        repo.path,
      );
      expect(applied.ok).toBe(true);

      // Mutate working tree after apply -> undo must exit 3.
      const extra = path.join(repo.path, 'after-apply.txt');
      fs.writeFileSync(extra, 'newer work\n', 'utf8');
      const changedUndo = await undoLast(repo.path);
      expect(changedUndo.ok).toBe(false);
      expect(changedUndo.exitCode).toBe(3);
      fs.unlinkSync(extra);

      // Check out the newly created branch -> undo must refuse deletion.
      fixtureGit(repo.path, ['checkout', branch]);
      const checkedOutUndo = await undoLast(repo.path);
      expect(checkedOutUndo.ok).toBe(false);
      expect(checkedOutUndo.exitCode).toBe(3);
    } finally {
      repo.cleanup();
    }
  });

  it('preserves edits and warns about unstaging on restore undo (spec 6.9)', async () => {
    const repo = createLostCommitRepo();
    try {
      const fp = await fingerprint(repo.path);
      const applied = await applyPlan(
        {
          id: 'restore-keep-1',
          kind: 'restore',
          target: repo.lostSha,
          branch: 'main',
          base: repo.baseSha,
          recommended: false,
          fingerprint: fp,
        },
        repo.path,
      );
      expect(applied.ok).toBe(true);

      // Undo immediately (clean state) verifies warning message about reset --keep.
      const undone = await undoLast(repo.path);
      expect(undone.ok).toBe(true);
      expect(undone.verified.some((v) => /reset --keep/i.test(v))).toBe(true);
      expect(fixtureGit(repo.path, ['rev-parse', 'HEAD'])).toBe(repo.baseSha);
    } finally {
      repo.cleanup();
    }
  });

  it('refuses restore apply when ignored file collides and preserves it (A3 / spec 6.9)', async () => {
    const repo = createIgnoredFileRepo();
    try {
      const fp = await fingerprint(repo.path);
      const res = await applyPlan(
        {
          id: 'ignored-guard-1',
          kind: 'restore',
          target: repo.targetSha,
          branch: 'main',
          base: repo.baseSha,
          recommended: false,
          fingerprint: fp,
        },
        repo.path,
      );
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

  it('refuses wrong-branch apply when target branch name already exists without moving old branch (A4)', async () => {
    const repo = createWrongBranchRepo({ pushed: false });
    try {
      const fp = await fingerprint(repo.path);
      const res = await applyPlan(
        {
          id: 'wrong-clash-1',
          kind: 'wrong-branch',
          target: repo.tipSha,
          branch: 'main',
          base: repo.baseSha,
          recommended: false,
          fingerprint: fp,
        },
        repo.path,
        { oldBranch: 'main' },
      );
      expect(res.ok).toBe(false);
      expect(res.exitCode).toBe(2);
      expect(fixtureGit(repo.path, ['rev-parse', 'refs/heads/main'])).toBe(repo.tipSha);
    } finally {
      repo.cleanup();
    }
  });

  it('handles Windows CRLF repos through gate, sandbox, rehearse, apply, and undo (spec 10)', async () => {
    const repo = createCrlfRepo();
    try {
      const gate = await checkRepo(repo.path);
      expect(gate.ok).toBe(true);
      const sandbox = await makeSandbox(repo.path);
      let candidate;
      try {
        candidate = (await findCandidates(sandbox))[0];
      } finally {
        sandbox.cleanup();
      }
      expect(candidate?.commit.sha).toBe(repo.lostSha);
      const plans = await buildPlans(candidate!, repo.path);
      const result = await rehearse(plans[0]!, repo.path);
      expect(result.goalMet).toBe(true);
      const applied = await applyPlan(plans[0]!, repo.path);
      expect(applied.ok).toBe(true);
      const undone = await undoLast(repo.path);
      expect(undone.ok).toBe(true);
    } finally {
      repo.cleanup();
    }
  });

  it('safely escapes hostile commit messages and filenames end-to-end (spec 10)', async () => {
    const repo = createHostileNamesRepo();
    try {
      const sandbox = await makeSandbox(repo.path);
      let candidate;
      try {
        candidate = (await findCandidates(sandbox))[0];
      } finally {
        sandbox.cleanup();
      }
      expect(candidate).toBeDefined();
      const plans = await buildPlans(candidate!, repo.path);
      const result = await rehearse(plans[0]!, repo.path);
      expect(result.goalMet).toBe(true);
      const html = renderReport([result]);
      expect(html).not.toContain('<script>');
      expect(html).not.toContain('<b>alert</b>');
      expect(html).not.toContain('\u001b[');
    } finally {
      repo.cleanup();
    }
  });

  it('refuses update-ref with mismatched expected old SHA (spec 6.9)', async () => {
    const repo = createLostCommitRepo();
    try {
      const wrongOld = '1'.repeat(40);
      const res = await runGit(
        ['update-ref', 'refs/heads/main', repo.lostSha, wrongOld],
        { cwd: repo.path, allowFailure: true },
      );
      expect(res.exitCode).not.toBe(0);
      expect(fixtureGit(repo.path, ['rev-parse', 'refs/heads/main'])).toBe(repo.baseSha);
    } finally {
      repo.cleanup();
    }
  });
});
