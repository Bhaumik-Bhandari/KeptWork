import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { vi, describe, expect, it } from 'vitest';
import { appendJournalEntry } from '../../src/apply/journal.js';
import { runDemo } from '../../src/cli/demo.js';
import { runGuidedFlow } from '../../src/cli/flow.js';
import { runCli } from '../../src/cli/main.js';
import { groupMessage } from '../../src/cli/message.js';
import { runPractice } from '../../src/cli/practice.js';
import { isExcludedSecretPath, restoreSnapshotToFolder, saveSnapshot } from '../../src/cli/save.js';
import type { Result } from '../../src/core/types.js';
import { createCleanRepo, createLostCommitRepo } from '../fixtures/index.js';

describe('src/cli/ (C1-C6)', () => {
  it('formats groupMessage honestly matching the actual Result (F8)', () => {
    const result: Result = {
      plan: {
        id: 'p1',
        kind: 'new-branch',
        target: 'abcdef1234567890abcdef1234567890abcdef12',
        branch: 'keptwork/recovered-abcdef1',
        recommended: true,
        fingerprint: 'fp',
      },
      goalMet: true,
      kept: ['README.md'],
      changed: ['login.ts'],
      lost: [],
      affected: [],
      warnings: [],
    };
    const msg = groupMessage(result);
    expect(msg).toContain('abcdef1');
    expect(msg).toContain('keptwork/recovered-abcdef1');
    expect(msg).toContain('1 kept, 1 added/changed, 0 lost');
    expect(msg).toContain('none found as of last fetch');
    expect(msg).toContain('keptwork undo');
  });

  it('saves Safety Net snapshot without modifying real .git/index and skips secrets (F11)', async () => {
    const repo = createCleanRepo();
    const restoreDir = path.join(os.tmpdir(), `keptwork-snap-restore-${Date.now()}`);
    try {
      // Write a normal edit and secret files that must be skipped.
      fs.writeFileSync(path.join(repo.path, 'notes.txt'), 'unsaved work\n', 'utf8');
      fs.writeFileSync(path.join(repo.path, '.env'), 'SECRET=123\n', 'utf8');
      fs.writeFileSync(path.join(repo.path, 'server.key'), 'PRIVATE KEY\n', 'utf8');
      fs.writeFileSync(path.join(repo.path, 'cert.pem'), 'CERT\n', 'utf8');

      expect(isExcludedSecretPath('.env')).toBe(true);
      expect(isExcludedSecretPath('.env.local')).toBe(true);
      expect(isExcludedSecretPath('keys/server.key')).toBe(true);
      expect(isExcludedSecretPath('certs/cert.pem')).toBe(true);
      expect(isExcludedSecretPath('src/app.ts')).toBe(false);

      const idxPath = path.join(repo.path, '.git', 'index');
      const indexBefore = fs.readFileSync(idxPath);

      const saved = await saveSnapshot(repo.path);
      expect(saved.ok).toBe(true);
      expect(saved.ref).toMatch(/^refs\/keptwork\/snap\//);
      expect(saved.savedFiles).toContain('notes.txt');
      expect(saved.skippedFiles).toContain('.env');
      expect(saved.skippedFiles).toContain('server.key');
      expect(saved.skippedFiles).toContain('cert.pem');

      // Real index must stay byte-identical!
      expect(fs.readFileSync(idxPath).equals(indexBefore)).toBe(true);

      // Restoring to a new folder brings back notes.txt and NOT secrets.
      const restored = await restoreSnapshotToFolder(repo.path, saved.ref!, restoreDir);
      expect(restored).toContain('notes.txt');
      expect(fs.existsSync(path.join(restoreDir, 'notes.txt'))).toBe(true);
      expect(fs.existsSync(path.join(restoreDir, '.env'))).toBe(false);
    } finally {
      fs.rmSync(restoreDir, { recursive: true, force: true });
      repo.cleanup();
    }
  });

  it('walks through all 6 guided flow screens end to end on lost-commit fixture', async () => {
    const repo = createLostCommitRepo();
    try {
      const answers = ['1', '1', '1'];
      const output: string[] = [];
      let branchToConfirm = '';
      const exitCode = await runGuidedFlow(repo.path, {
        print: (line) => {
          output.push(line);
          const match = line.match(/branch "([^"]+)"/);
          if (match?.[1] && !branchToConfirm && line.includes('new-branch')) {
            branchToConfirm = match[1];
          }
        },
        ask: async (prompt) => {
          if (prompt.includes('Type the branch name')) {
            return branchToConfirm;
          }
          return answers.shift() ?? '';
        },
      });
      expect(exitCode).toBe(0);
      expect(output.some((l) => l.includes('Will change:'))).toBe(true);
      expect(output.some((l) => l.includes('Recovery complete'))).toBe(true);
      expect(output.some((l) => l.includes('Group message'))).toBe(true);
    } finally {
      repo.cleanup();
    }
  }, 15000);

  it('warns on Screen 1 when an interrupted apply exists and supports Option 4 timeline pick', async () => {
    const repo = createLostCommitRepo();
    try {
      appendJournalEntry(repo.path, {
        id: 'pending-test-1',
        plan: {
          id: 'pending-test-1',
          kind: 'new-branch',
          target: repo.lostSha,
          branch: 'keptwork/pending',
          recommended: true,
          fingerprint: 'fp',
        },
        backupRef: 'refs/keptwork/backup/pending-test-1',
        previousHead: repo.baseSha,
        previousBranch: 'main',
        previousBranchTip: repo.baseSha,
        fingerprintBefore: 'fp',
        fingerprintAfter: null,
        createdAt: Date.now(),
        status: 'pending',
      });

      const output: string[] = [];
      const answers = ['4', '1', ''];
      const exitCode = await runGuidedFlow(repo.path, {
        print: (line) => output.push(line),
        ask: async () => answers.shift() ?? '',
      });
      expect(exitCode).toBe(0);
      expect(output.some((l) => l.includes('pending-test-1') && /interrupted/i.test(l))).toBe(true);
      expect(output.some((l) => l.includes('Recent project timeline'))).toBe(true);
      expect(output.some((l) => l.includes('starting around'))).toBe(true);
    } finally {
      repo.cleanup();
    }
  });

  it('lists saved and skipped files when invoking `keptwork save` via runCli', async () => {
    const repo = createCleanRepo();
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    try {
      fs.writeFileSync(path.join(repo.path, 'draft.md'), 'work in progress\n', 'utf8');
      fs.writeFileSync(path.join(repo.path, '.env.local'), 'TOKEN=secret\n', 'utf8');
      const exitCode = await runCli(['save'], repo.path);
      const printed = logSpy.mock.calls.map((c) => c.join(' ')).join('\n');
      expect(exitCode).toBe(0);
      expect(printed).toContain('Saved files:');
      expect(printed).toContain('draft.md');
      expect(printed).toContain('Skipped secret/excluded files:');
      expect(printed).toContain('.env.local');
    } finally {
      logSpy.mockRestore();
      repo.cleanup();
    }
  });

  it('runs demo end-to-end and generates a static HTML report', async () => {
    const lines: string[] = [];
    const res = await runDemo((l) => lines.push(l));
    try {
      expect(res.ok).toBe(true);
      expect(fs.existsSync(res.reportPath)).toBe(true);
      expect(fs.readFileSync(res.reportPath, 'utf8')).toContain('Keptwork Rehearsal Report');
      expect(lines.some((l) => l.includes('Verified undo'))).toBe(true);
    } finally {
      fs.rmSync(path.dirname(res.reportPath), { recursive: true, force: true });
    }
  });

  it('runs practice mode with Guess First (F12)', async () => {
    const lines: string[] = [];
    const code = await runPractice({
      print: (l) => lines.push(l),
      ask: async () => '0',
    });
    expect(code).toBe(0);
    expect(lines.some((l) => l.includes('Spot on'))).toBe(true);
  });

  it('handles --help and --version commands cleanly', async () => {
    expect(await runCli(['--help'])).toBe(0);
    expect(await runCli(['--version'])).toBe(0);
  });
});
