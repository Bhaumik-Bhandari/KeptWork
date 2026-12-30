import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { savePlan } from '../../src/apply/journal.js';
import { runCli } from '../../src/cli/main.js';
import { restoreSnapshotToFolder } from '../../src/cli/save.js';
import { fingerprint } from '../../src/core/fingerprint.js';
import { saveRescuedBlob } from '../../src/find/blobs.js';
import { renderReport } from '../../src/ui/report.js';
import { createBareRepo, createCleanRepo, createLostCommitRepo } from '../fixtures/index.js';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('CLI & edge-case error handling', () => {
  it('exits 1 with a clear hint when `keptwork apply` omits the plan ID', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const code = await runCli(['apply']);
    const text = errSpy.mock.calls.map((c) => c.join(' ')).join('\n');
    expect(code).toBe(1);
    expect(text).toContain('Usage: keptwork apply <plan-id>');
    expect(text).toMatch(/Next step:/i);
  });

  it('exits 2 with a next-step hint when applying an unknown plan ID', async () => {
    const repo = createCleanRepo();
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const code = await runCli(['apply', 'does-not-exist'], repo.path);
      const text = errSpy.mock.calls.map((c) => c.join(' ')).join('\n');
      expect(code).toBe(2);
      expect(text).toMatch(/not found/i);
      expect(text).toMatch(/Next step:/i);
    } finally {
      repo.cleanup();
    }
  });

  it('exits 3 with a plain hint when applying a stale plan after a file edit', async () => {
    const repo = createLostCommitRepo();
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      const fp = await fingerprint(repo.path);
      savePlan(repo.path, {
        id: 'stale-cli-plan',
        kind: 'new-branch',
        target: repo.lostSha,
        branch: 'keptwork/recovered-stale',
        recommended: true,
        fingerprint: fp,
      });

      // Edit a file after saving the plan so fingerprint changes.
      fs.writeFileSync(path.join(repo.path, 'README.md'), '# Edited after rehearsal\n', 'utf8');

      const code = await runCli(['apply', 'stale-cli-plan'], repo.path);
      const text = logSpy.mock.calls.map((c) => c.join(' ')).join('\n');
      expect(code).toBe(3);
      expect(text).toMatch(/changed since rehearsal/i);
      expect(text).toMatch(/Next step:/i);
    } finally {
      repo.cleanup();
    }
  });

  it('exits 2 cleanly when running `keptwork undo` with no prior apply', async () => {
    const repo = createCleanRepo();
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      const code = await runCli(['undo'], repo.path);
      const text = logSpy.mock.calls.map((c) => c.join(' ')).join('\n');
      expect(code).toBe(2);
      expect(text).toMatch(/Nothing to undo/i);
    } finally {
      repo.cleanup();
    }
  });

  it('exits 3 with a plain hint when running `keptwork undo` after state changes', async () => {
    const repo = createLostCommitRepo();
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      const fp = await fingerprint(repo.path);
      savePlan(repo.path, {
        id: 'undo-stale-plan',
        kind: 'new-branch',
        target: repo.lostSha,
        branch: 'keptwork/undo-stale',
        recommended: true,
        fingerprint: fp,
      });
      expect(await runCli(['apply', 'undo-stale-plan'], repo.path)).toBe(0);

      fs.writeFileSync(path.join(repo.path, 'new-edit.txt'), 'keep me\n', 'utf8');
      const code = await runCli(['undo'], repo.path);
      const text = logSpy.mock.calls.map((c) => c.join(' ')).join('\n');
      expect(code).toBe(3);
      expect(text).toMatch(/changed since the last apply/i);
      expect(text).toMatch(/Next step:/i);
    } finally {
      repo.cleanup();
    }
  });

  it('refuses `keptwork save` on a bare repository with exit code 2', async () => {
    const repo = createBareRepo();
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const code = await runCli(['save'], repo.path);
      const text = errSpy.mock.calls.map((c) => c.join(' ')).join('\n');
      expect(code).toBe(2);
      expect(text).toMatch(/bare/i);
    } finally {
      repo.cleanup();
    }
  });

  it('exits 1 for an unknown command', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const code = await runCli(['not-a-real-command']);
    const text = errSpy.mock.calls.map((c) => c.join(' ')).join('\n');
    expect(code).toBe(1);
    expect(text).toMatch(/Unknown command/i);
  });

  it('rejects invalid blob SHAs and non-snapshot refs safely', async () => {
    const repo = createCleanRepo();
    const outDir = path.join(os.tmpdir(), `keptwork-edge-out-${Date.now()}`);
    try {
      await expect(saveRescuedBlob(repo.path, 'not-a-sha', outDir)).rejects.toThrow(/Invalid object ID/i);
      await expect(restoreSnapshotToFolder(repo.path, 'refs/heads/main', outDir)).rejects.toThrow(
        /Only refs\/keptwork\/snap/i,
      );
    } finally {
      fs.rmSync(outDir, { recursive: true, force: true });
      repo.cleanup();
    }
  });

  it('renders an honest empty HTML report with strict CSP when no plans exist', () => {
    const html = renderReport([]);
    expect(html).toContain("Content-Security-Policy");
    expect(html).toContain("default-src 'none'");
    expect(html).toContain('No rehearsal plans were generated.');
  });
});
