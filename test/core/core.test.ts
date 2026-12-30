import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { fingerprint } from '../../src/core/fingerprint.js';
import { checkRepo } from '../../src/core/gate.js';
import { buildSafeGitEnv, isValidBranchName, runGit } from '../../src/core/git.js';
import { makeSandbox } from '../../src/core/sandbox.js';
import {
  createAlternatesRepo,
  createBareRepo,
  createBisectInProgressRepo,
  createCherryPickInProgressRepo,
  createCleanRepo,
  createCoreWorktreeRepo,
  createEscapingSymlinkRepo,
  createFilterAttributeRepo,
  createHostileConfigRepo,
  createLargeRepo,
  createLinkedWorktreeRepo,
  createLostCommitRepo,
  createMergeInProgressRepo,
  createRebaseInProgressRepo,
  createSha256Repo,
  createShallowRepo,
  createSubmoduleRepo,
  fixtureGit,
} from '../fixtures/index.js';

describe('src/core/git.ts (A-F4)', () => {
  it('strips all inherited GIT_* variables', () => {
    const clean = buildSafeGitEnv(false, undefined, {
      PATH: '/usr/bin',
      GIT_DIR: '/evil/.git',
      GIT_WORK_TREE: '/evil',
      GIT_SSH_COMMAND: 'evil',
      HOME: '/home/student',
    });
    expect(clean.GIT_DIR).toBeUndefined();
    expect(clean.GIT_WORK_TREE).toBeUndefined();
    expect(clean.GIT_SSH_COMMAND).toBeUndefined();
    expect(clean.PATH).toBe('/usr/bin');
    expect(clean.HOME).toBe('/home/student');
  });

  it('prevents planted hooks and fsmonitor from running', async () => {
    const repo = createHostileConfigRepo();
    try {
      const idxPath = path.join(repo.path, '.git', 'index');
      const indexBefore = fs.readFileSync(idxPath);

      const status = await runGit(['status', '--porcelain'], { cwd: repo.path });
      expect(status.exitCode).toBe(0);

      // Update a ref to make sure reference-transaction hook also does not run.
      const headSha = fixtureGit(repo.path, ['rev-parse', 'HEAD']);
      await runGit(['update-ref', 'refs/heads/safe-test', headSha], { cwd: repo.path });

      expect(fs.existsSync(repo.markerFile)).toBe(false);
      // --no-optional-locks preserves the index byte-for-byte.
      expect(fs.readFileSync(idxPath).equals(indexBefore)).toBe(true);
    } finally {
      repo.cleanup();
    }
  });

  it('validates branch names with git check-ref-format --branch', async () => {
    const repo = createCleanRepo();
    try {
      expect(await isValidBranchName('keptwork/recovered-abc1234', repo.path)).toBe(true);
      expect(await isValidBranchName('bad..name', repo.path)).toBe(false);
      expect(await isValidBranchName('-starts-with-dash', repo.path)).toBe(false);
      expect(await isValidBranchName('has space', repo.path)).toBe(false);
      expect(await isValidBranchName('@', repo.path)).toBe(false);
    } finally {
      repo.cleanup();
    }
  });
});

describe('src/core/gate.ts (A-F7)', () => {
  it('accepts a clean repo without modifying it', async () => {
    const repo = createCleanRepo();
    try {
      const fpBefore = await fingerprint(repo.path);
      const res = await checkRepo(repo.path);
      const fpAfter = await fingerprint(repo.path);
      expect(res.ok).toBe(true);
      expect(res.reasons).toEqual([]);
      expect(fpAfter).toBe(fpBefore);
    } finally {
      repo.cleanup();
    }
  });

  it('refuses bare repos', async () => {
    const repo = createBareRepo();
    try {
      const res = await checkRepo(repo.path);
      expect(res.ok).toBe(false);
      expect(res.reasons.some((r) => /bare/i.test(r))).toBe(true);
    } finally {
      repo.cleanup();
    }
  });

  it('refuses linked worktrees', async () => {
    const repo = createLinkedWorktreeRepo();
    try {
      const res = await checkRepo(repo.path);
      expect(res.ok).toBe(false);
      expect(res.reasons.some((r) => /worktree/i.test(r))).toBe(true);
    } finally {
      repo.cleanup();
    }
  });

  it('refuses core.worktree configuration exactly once', async () => {
    const repo = createCoreWorktreeRepo();
    try {
      const res = await checkRepo(repo.path);
      expect(res.ok).toBe(false);
      expect(res.reasons.filter((r) => /core\.worktree/i.test(r))).toHaveLength(1);
    } finally {
      repo.cleanup();
    }
  });

  it('refuses submodules', async () => {
    const repo = createSubmoduleRepo();
    try {
      const res = await checkRepo(repo.path);
      expect(res.ok).toBe(false);
      expect(res.reasons.some((r) => /submodule/i.test(r))).toBe(true);
    } finally {
      repo.cleanup();
    }
  });

  it('refuses Git LFS / filter= attributes', async () => {
    const repo = createFilterAttributeRepo();
    try {
      const res = await checkRepo(repo.path);
      expect(res.ok).toBe(false);
      expect(res.reasons.some((r) => /filter=|LFS/i.test(r))).toBe(true);
    } finally {
      repo.cleanup();
    }
  });

  it('refuses object alternates', async () => {
    const repo = createAlternatesRepo();
    try {
      const res = await checkRepo(repo.path);
      expect(res.ok).toBe(false);
      expect(res.reasons.some((r) => /alternates/i.test(r))).toBe(true);
    } finally {
      repo.cleanup();
    }
  });

  it('refuses shallow clones', async () => {
    const repo = createShallowRepo();
    try {
      const res = await checkRepo(repo.path);
      expect(res.ok).toBe(false);
      expect(res.reasons.some((r) => /shallow/i.test(r))).toBe(true);
    } finally {
      repo.cleanup();
    }
  });

  it('refuses SHA-256 repositories', async () => {
    let repo;
    try {
      repo = createSha256Repo();
    } catch {
      // Skip only if host Git lacks SHA-256 support.
      return;
    }
    try {
      const res = await checkRepo(repo.path);
      expect(res.ok).toBe(false);
      expect(res.reasons.some((r) => /sha-256/i.test(r))).toBe(true);
    } finally {
      repo.cleanup();
    }
  });

  it('refuses merge, rebase, cherry-pick, and bisect in progress', async () => {
    const cases = [
      { make: createMergeInProgressRepo, re: /merge/i },
      { make: createRebaseInProgressRepo, re: /rebase/i },
      { make: createCherryPickInProgressRepo, re: /cherry-pick/i },
      { make: createBisectInProgressRepo, re: /bisect/i },
    ];
    for (const c of cases) {
      const repo = c.make();
      try {
        const res = await checkRepo(repo.path);
        expect(res.ok).toBe(false);
        expect(res.reasons.some((r) => c.re.test(r))).toBe(true);
      } finally {
        repo.cleanup();
      }
    }
  });

  it('refuses symlinks leaving the repository folder', async () => {
    if (process.platform === 'win32') {
      return;
    }
    const repo = createEscapingSymlinkRepo();
    try {
      const res = await checkRepo(repo.path);
      expect(res.ok).toBe(false);
      expect(res.reasons.some((r) => /symlink/i.test(r))).toBe(true);
    } finally {
      repo.cleanup();
    }
  });

  it('refuses repositories exceeding the size limit', async () => {
    const repo = createLargeRepo(1024 * 1024);
    try {
      const res = await checkRepo(repo.path, { maxBytes: 256 * 1024 });
      expect(res.ok).toBe(false);
      expect(res.reasons.some((r) => /limit/i.test(r))).toBe(true);
    } finally {
      repo.cleanup();
    }
  });
});

describe('src/core/sandbox.ts & fingerprint.ts (A-F8)', () => {
  it('copies reflog without copying original config or hooks', async () => {
    const repo = createHostileConfigRepo();
    const sandbox = await makeSandbox(repo.path);
    try {
      // Reflog exists in sandbox.
      expect(fs.existsSync(path.join(sandbox.gitDir, 'logs', 'HEAD'))).toBe(true);
      // Hostile hooks were NOT copied.
      const hooks = fs.readdirSync(path.join(sandbox.gitDir, 'hooks'));
      expect(hooks).toEqual([]);
      // Minimal config does NOT contain fsmonitor or hostile alias.
      const cfg = fs.readFileSync(path.join(sandbox.gitDir, 'config'), 'utf8');
      expect(cfg).not.toContain('fsmonitor');
      expect(cfg).not.toContain('alias');
      expect(fs.existsSync(repo.markerFile)).toBe(false);
    } finally {
      sandbox.cleanup();
      expect(fs.existsSync(sandbox.path)).toBe(false);
      repo.cleanup();
    }
  });

  it('changes fingerprint on file/ref changes and ignores refs/keptwork/', async () => {
    const repo = createLostCommitRepo();
    try {
      const fp0 = await fingerprint(repo.path);
      expect(await fingerprint(repo.path)).toBe(fp0);

      // Adding refs/keptwork/* must NOT change the fingerprint (spec 6.4).
      fixtureGit(repo.path, ['update-ref', 'refs/keptwork/backup/test1', repo.baseSha]);
      expect(await fingerprint(repo.path)).toBe(fp0);

      // Modifying a tracked file changes fingerprint.
      const readme = path.join(repo.path, 'README.md');
      const original = fs.readFileSync(readme, 'utf8');
      fs.writeFileSync(readme, `${original}edited\n`, 'utf8');
      const fpMod = await fingerprint(repo.path);
      expect(fpMod).not.toBe(fp0);
      fs.writeFileSync(readme, original, 'utf8');
      expect(await fingerprint(repo.path)).toBe(fp0);

      // Adding a non-ignored untracked file changes fingerprint.
      const extra = path.join(repo.path, 'new-note.txt');
      fs.writeFileSync(extra, 'hello\n', 'utf8');
      expect(await fingerprint(repo.path)).not.toBe(fp0);
      fs.unlinkSync(extra);
      expect(await fingerprint(repo.path)).toBe(fp0);
    } finally {
      repo.cleanup();
    }
  });
});
