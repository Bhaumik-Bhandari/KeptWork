import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { makeSandbox } from '../../src/core/sandbox.js';
import type { Candidate } from '../../src/core/types.js';
import {
  findStagedFiles,
  guessFileType,
  isBinaryBuffer,
  saveRescuedBlob,
  searchStagedFiles,
  searchStagedFilesInSandbox,
} from '../../src/find/blobs.js';
import { findCandidates } from '../../src/find/commits.js';
import { rankCandidates } from '../../src/find/rank.js';
import { buildTimeline, describeReflogAction } from '../../src/find/timeline.js';
import {
  createCleanRepo,
  createDeletedBranchRepo,
  createLostCommitRepo,
  createStagedFileRepo,
  fixtureGit,
} from '../fixtures/index.js';

describe('src/find/ (D1-D4)', () => {
  it('finds and ranks lost commit first on lost-commit fixture', async () => {
    const repo = createLostCommitRepo();
    const sandbox = await makeSandbox(repo.path);
    try {
      const candidates = await findCandidates(sandbox);
      expect(candidates.length).toBeGreaterThanOrEqual(1);
      expect(candidates[0]?.commit.sha).toBe(repo.lostSha);
      expect(candidates[0]?.reason.toLowerCase()).toContain('reset');
    } finally {
      sandbox.cleanup();
      repo.cleanup();
    }
  });

  it('finds deleted branch commit with branch hint', async () => {
    const repo = createDeletedBranchRepo();
    const sandbox = await makeSandbox(repo.path);
    try {
      const candidates = await findCandidates(sandbox);
      const found = candidates.find((c) => c.commit.sha === repo.deletedTipSha);
      expect(found).toBeDefined();
      expect(found?.branchHint).toBe(repo.branchName);
    } finally {
      sandbox.cleanup();
      repo.cleanup();
    }
  });

  it('ranks reset events ahead of branch switches ahead of unreachable fsck commits', () => {
    const list: Candidate[] = [
      {
        commit: { sha: '1'.repeat(40), author: 'A', time: 500, subject: 'fsck', files: ['a.ts'], pushed: false },
        source: 'unreachable',
        reason: 'Unreachable commit found.',
      },
      {
        commit: { sha: '2'.repeat(40), author: 'B', time: 100, subject: 'reset', files: ['b.ts'], pushed: false },
        source: 'reflog',
        reason: 'Was at HEAD right before a reset moved the branch back.',
      },
      {
        commit: { sha: '3'.repeat(40), author: 'C', time: 300, subject: 'switch', files: ['c.ts'], pushed: false },
        source: 'reflog',
        branchHint: 'feature/x',
        reason: 'You were on this commit just before switching branches.',
      },
    ];
    const ranked = rankCandidates(list);
    expect(ranked.map((r) => r.commit.subject)).toEqual(['reset', 'switch', 'fsck']);
  });

  it('builds a plain-English timeline without Git jargon on the main action line', async () => {
    const repo = createLostCommitRepo();
    const sandbox = await makeSandbox(repo.path);
    try {
      const timeline = await buildTimeline(sandbox);
      expect(timeline.length).toBeGreaterThanOrEqual(2);
      for (const entry of timeline) {
        expect(entry.action.toLowerCase()).not.toContain('reflog');
        expect(entry.action.toLowerCase()).not.toContain('head');
        expect(entry.action.toLowerCase()).not.toContain('reset');
        expect(entry.action.toLowerCase()).not.toContain('checkout');
      }
      expect(describeReflogAction('commit: Save draft').action).toBe('Saved changes');
    } finally {
      sandbox.cleanup();
      repo.cleanup();
    }
  });

  it('finds staged-then-reset file blob, searches it, and saves into a new folder (F6)', async () => {
    const repo = createStagedFileRepo();
    const sandbox = await makeSandbox(repo.path);
    const outDir = path.join(os.tmpdir(), `keptwork-blob-out-${Date.now()}`);
    try {
      const blobs = await findStagedFiles(sandbox);
      const target = blobs.find((b) => b.sha === repo.blobSha);
      expect(target).toBeDefined();
      expect(target?.binary).toBe(false);
      expect(target?.guess).toBe('Markdown');

      const hits = searchStagedFiles(blobs, 'Final Draft');
      expect(hits.some((b) => b.sha === repo.blobSha)).toBe(true);

      const savedFile = await saveRescuedBlob(sandbox, repo.blobSha, outDir, target?.guess);
      expect(fs.readFileSync(savedFile, 'utf8')).toBe(repo.stagedContent);

      // Refuses saving into a non-empty folder.
      await expect(saveRescuedBlob(sandbox, repo.blobSha, outDir, target?.guess)).rejects.toThrow(
        /new or empty/i,
      );
    } finally {
      fs.rmSync(outDir, { recursive: true, force: true });
      sandbox.cleanup();
      repo.cleanup();
    }
  });

  it('detects binary buffers and file types accurately', () => {
    expect(isBinaryBuffer(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x0d]))).toBe(true);
    expect(isBinaryBuffer(Buffer.from('Hello world\n'))).toBe(false);
    expect(guessFileType('{"a": 1}', false)).toBe('JSON');
    expect(guessFileType('# Title\nBody', false)).toBe('Markdown');
    expect(guessFileType('export const x = 1;', false)).toBe('TypeScript / JavaScript');
    expect(guessFileType('', true)).toBe('Binary file');
  });

  it('matches keywords beyond the 240-char preview via searchStagedFilesInSandbox', async () => {
    const repo = createCleanRepo();
    try {
      const longText = `${'Header line padding. '.repeat(20)}\nneedleTokenBeyondPreview = true;\n`;
      const longFile = path.join(repo.path, 'long-staged.ts');
      fs.writeFileSync(longFile, longText, 'utf8');
      fixtureGit(repo.path, ['add', '--', 'long-staged.ts']);
      const blobSha = fixtureGit(repo.path, ['hash-object', '--', 'long-staged.ts']);
      fixtureGit(repo.path, ['reset', '--hard', 'HEAD']);

      const sandbox = await makeSandbox(repo.path);
      try {
        const blobs = await findStagedFiles(sandbox);
        const previewOnly = searchStagedFiles(blobs, 'needleTokenBeyondPreview');
        expect(previewOnly).toHaveLength(0);

        const fullMatches = await searchStagedFilesInSandbox(
          sandbox,
          blobs,
          'needleTokenBeyondPreview',
        );
        expect(fullMatches.some((b) => b.sha === blobSha)).toBe(true);
      } finally {
        sandbox.cleanup();
      }
    } finally {
      repo.cleanup();
    }
  });
});
