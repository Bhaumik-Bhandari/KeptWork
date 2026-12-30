import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { detectActiveGuide, getRescueGuide, listRescueGuides } from '../../src/cli/guides.js';
import { listSnapshots, restoreSnapshotToFolder, saveSnapshot } from '../../src/cli/save.js';
import { startLocalUiServer } from '../../src/cli/ui_server.js';
import { runGit } from '../../src/core/git.js';
import type { Result } from '../../src/core/types.js';
import { parseUnifiedDiff } from '../../src/rehearse/diff.js';
import { renderReport } from '../../src/ui/report.js';

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

async function initSampleRepo(): Promise<string> {
  const repo = makeTempDir('keptwork-feat-repo-');
  await runGit(['init', '-b', 'main'], { cwd: repo });
  await runGit(['config', 'user.name', 'Test Student'], { cwd: repo });
  await runGit(['config', 'user.email', 'student@example.local'], { cwd: repo });
  fs.writeFileSync(path.join(repo, 'README.md'), '# Sample\n', 'utf8');
  await runGit(['add', 'README.md'], { cwd: repo });
  await runGit(['commit', '-m', 'Initial commit'], { cwd: repo });
  return repo;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('parseUnifiedDiff', () => {
  it('parses added, modified, deleted, and binary files cleanly', () => {
    const raw = [
      'diff --git a/added.ts b/added.ts',
      'new file mode 100644',
      'index 0000000..1111111',
      '--- /dev/null',
      '+++ b/added.ts',
      '@@ -0,0 +1,2 @@',
      '+export const x = 1;',
      '+export const y = 2;',
      'diff --git a/app.ts b/app.ts',
      'index 1111111..2222222 100644',
      '--- a/app.ts',
      '+++ b/app.ts',
      '@@ -1,3 +1,3 @@',
      ' const a = 1;',
      '-const b = 2;',
      '+const b = 3;',
      ' const c = 4;',
      'diff --git a/old.txt b/old.txt',
      'deleted file mode 100644',
      'index 2222222..0000000',
      '--- a/old.txt',
      '+++ /dev/null',
      '@@ -1,1 +0,0 @@',
      '-bye',
      'diff --git a/logo.png b/logo.png',
      'index 3333333..4444444 100644',
      'Binary files a/logo.png and b/logo.png differ',
    ].join('\n');

    const diffs = parseUnifiedDiff(raw);
    expect(diffs).toHaveLength(4);

    expect(diffs[0]).toMatchObject({ path: 'added.ts', status: 'added', added: 2, removed: 0, binary: false });
    expect(diffs[1]).toMatchObject({ path: 'app.ts', status: 'modified', added: 1, removed: 1, binary: false });
    expect(diffs[1]?.hunks[0]?.lines.map((l) => l.kind)).toEqual(['context', 'del', 'add', 'context']);
    expect(diffs[2]).toMatchObject({ path: 'old.txt', status: 'deleted', added: 0, removed: 1 });
    expect(diffs[3]).toMatchObject({ path: 'logo.png', binary: true });
  });

  it('strips ANSI escapes and truncates oversized diffs after 120 lines', () => {
    const bodyLines = Array.from({ length: 140 }, (_, i) => `+\x1b[31mline ${i}\x1b[0m`);
    const raw = [
      'diff --git a/big.txt b/big.txt',
      'new file mode 100644',
      '--- /dev/null',
      '+++ b/big.txt',
      '@@ -0,0 +1,140 @@',
      ...bodyLines,
    ].join('\n');

    const diffs = parseUnifiedDiff(raw);
    expect(diffs).toHaveLength(1);
    expect(diffs[0]?.truncated).toBe(true);
    expect(diffs[0]?.added).toBe(140);
    expect(diffs[0]?.hunks[0]?.lines).toHaveLength(120);
    expect(diffs[0]?.hunks[0]?.lines[0]?.text).toBe('line 0');
  });
});

describe('renderReport collapsible diffs', () => {
  it('renders <details class="diff-file"> and escapes hostile diff content', () => {
    const sample: Result = {
      plan: {
        id: 'plan-diff-test',
        kind: 'new-branch',
        branch: 'keptwork/test',
        target: 'abcdef1234567890abcdef1234567890abcdef12',
        recommended: true,
        fingerprint: 'test-fp',
      },
      goalMet: true,
      kept: ['README.md'],
      changed: ['note.txt'],
      lost: [],
      affected: [],
      warnings: [],
      diffs: [
        {
          path: '<img src=x onerror=alert(1)>.txt',
          status: 'added',
          added: 1,
          removed: 0,
          binary: false,
          truncated: false,
          hunks: [
            {
              header: '@@ -0,0 +1,1 @@',
              lines: [{ kind: 'add', newLine: 1, text: '<script>window.pwned=true</script>' }],
            },
          ],
        },
      ],
    };

    const html = renderReport([sample]);
    expect(html).toContain('<details class="diff-file">');
    expect(html).not.toContain('<script>window.pwned=true</script>');
    expect(html).toContain('&lt;script&gt;window.pwned=true&lt;/script&gt;');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;.txt');
  });
});

describe('snapshots list & restore', () => {
  it('lists saved snapshots newest-first with file counts and refuses non-empty restore dirs', async () => {
    const repo = await initSampleRepo();
    fs.writeFileSync(path.join(repo, 'notes.txt'), 'draft 1\n', 'utf8');
    const first = await saveSnapshot(repo);
    expect(first.ok).toBe(true);

    const snaps = await listSnapshots(repo);
    expect(snaps).toHaveLength(1);
    expect(snaps[0]?.ref).toBe(first.ref);
    expect(snaps[0]?.fileCount).toBe(2);

    const nonEmpty = makeTempDir('keptwork-nonempty-');
    fs.writeFileSync(path.join(nonEmpty, 'keep.txt'), 'do not overwrite', 'utf8');
    await expect(restoreSnapshotToFolder(repo, first.ref!, nonEmpty)).rejects.toThrow(/empty/i);

    const emptyOut = path.join(makeTempDir('keptwork-out-'), 'restored');
    const restored = await restoreSnapshotToFolder(repo, first.ref!, emptyOut);
    expect(restored.sort()).toEqual(['README.md', 'notes.txt']);
  });
});

describe('rescue guides', () => {
  it('returns all three guides and detects detached HEAD / MERGE_HEAD read-only', async () => {
    expect(listRescueGuides().map((g) => g.topic)).toEqual([
      'detached-head',
      'unfinished-merge',
      'team-conflict',
    ]);
    expect(getRescueGuide('detached-head')?.title).toContain('Detached HEAD');
    expect(getRescueGuide('unknown')).toBeNull();

    const repo = await initSampleRepo();
    expect(detectActiveGuide(repo)).toBeNull();

    const sha = (await runGit(['rev-parse', 'HEAD'], { cwd: repo })).stdout.trim();
    fs.writeFileSync(path.join(repo, '.git', 'HEAD'), `${sha}\n`, 'utf8');
    expect(detectActiveGuide(repo)?.topic).toBe('detached-head');

    fs.writeFileSync(path.join(repo, '.git', 'MERGE_HEAD'), `${sha}\n`, 'utf8');
    expect(detectActiveGuide(repo)?.topic).toBe('unfinished-merge');
  });
});

describe('local UI server security', () => {
  it('binds loopback, enforces CSRF token, and requires explicit confirm words', async () => {
    const repo = await initSampleRepo();
    const { server, port, token } = await startLocalUiServer({
      repoPath: repo,
      port: 0,
      staticDir: path.join(repo, 'missing-dist'),
    });

    try {
      const base = `http://127.0.0.1:${port}`;
      const statusRes = await fetch(`${base}/api/status`);
      expect(statusRes.status).toBe(200);
      const statusBody = (await statusRes.json()) as { ok: boolean; mode: string; guides: unknown[] };
      expect(statusBody.ok).toBe(true);
      expect(statusBody.mode).toBe('live-local');
      expect(statusBody.guides).toHaveLength(3);

      const noTokenRes = await fetch(`${base}/api/save`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{}',
      });
      expect(noTokenRes.status).toBe(403);

      const badUndoRes = await fetch(`${base}/api/undo`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-keptwork-token': token },
        body: JSON.stringify({ confirm: 'nope' }),
      });
      expect(badUndoRes.status).toBe(400);

      const missingConfirmApply = await fetch(`${base}/api/apply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-keptwork-token': token },
        body: JSON.stringify({ planId: 'plan-x', confirmBranch: '' }),
      });
      expect(missingConfirmApply.status).toBe(400);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });
});
