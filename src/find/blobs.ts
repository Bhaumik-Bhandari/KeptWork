import fs from 'node:fs';
import path from 'node:path';
import { runGit, runGitBuffer } from '../core/git.js';
import type { RescuedFile, Sandbox } from '../core/types.js';
import { stripControlChars } from '../ui/text.js';

const PREVIEW_MAX_CHARS = 240;

function sandboxPathOf(sandbox: Sandbox | string): string {
  return typeof sandbox === 'string' ? sandbox : sandbox.path;
}

export function isBinaryBuffer(buf: Buffer): boolean {
  const sample = buf.subarray(0, 8192);
  if (sample.length === 0) {
    return false;
  }
  let suspicious = 0;
  for (const byte of sample) {
    if (byte === 0) {
      return true;
    }
    // Control chars other than tab (9), LF (10), CR (13)
    if (byte < 9 || (byte > 13 && byte < 32)) {
      suspicious += 1;
    }
  }
  return suspicious / sample.length > 0.1;
}

export function guessFileType(content: string, binary: boolean): string {
  if (binary) {
    return 'Binary file';
  }
  const trimmed = content.trimStart();
  if (!trimmed) {
    return 'Empty text file';
  }
  if ((trimmed.startsWith('{') && trimmed.includes(':')) || trimmed.startsWith('[')) {
    try {
      JSON.parse(content);
      return 'JSON';
    } catch {
      // Not valid JSON; keep checking.
    }
  }
  if (/^<!doctype html/i.test(trimmed) || /<(html|head|body|div|script)\b/i.test(trimmed)) {
    return 'HTML';
  }
  if (/^#{1,6}\s+\S/m.test(trimmed)) {
    return 'Markdown';
  }
  if (/^(import\s|export\s|const\s|let\s|function\s|interface\s|type\s)/m.test(trimmed)) {
    return 'TypeScript / JavaScript';
  }
  if (/^(def\s+\w+\(|class\s+\w+|from\s+\w+\s+import\s)/m.test(trimmed)) {
    return 'Python';
  }
  if (/^[.#]?[a-zA-Z0-9_-]+\s*\{[\s\S]*:[^;]+;/m.test(trimmed)) {
    return 'CSS';
  }
  return 'Plain text';
}

function makePreview(buf: Buffer, binary: boolean): string {
  if (binary) {
    return `(Binary file, ${buf.length} bytes — preview hidden)`;
  }
  const text = stripControlChars(buf.subarray(0, 2048).toString('utf8'), false)
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= PREVIEW_MAX_CHARS) {
    return text;
  }
  return `${text.slice(0, PREVIEW_MAX_CHARS)}…`;
}

/**
 * Staged File Rescue (F6, spec section 6.6 & task D4).
 * Uses `git fsck --unreachable` WITHOUT `--no-reflogs` so blobs from staged-then-reset
 * files are discovered. Original filenames are not recoverable by this method.
 */
export async function findStagedFiles(sandbox: Sandbox | string): Promise<RescuedFile[]> {
  const repoPath = sandboxPathOf(sandbox);
  const fsckRes = await runGit(['fsck', '--unreachable', '--no-progress'], {
    cwd: repoPath,
    sandbox: true,
    allowFailure: true,
  });

  const blobShas: string[] = [];
  for (const line of fsckRes.stdout.split(/\r?\n/)) {
    const match = line.trim().match(/^unreachable blob ([0-9a-f]{40})$/i);
    if (match?.[1]) {
      blobShas.push(match[1]);
    }
  }

  const rescued: RescuedFile[] = [];
  for (const sha of blobShas) {
    const sizeRes = await runGit(['cat-file', '-s', sha], {
      cwd: repoPath,
      sandbox: true,
      allowFailure: true,
    });
    const size = sizeRes.exitCode === 0 ? Number(sizeRes.stdout.trim()) || 0 : 0;

    // Limit read buffer for previews on very large binary blobs.
    const bufRes = await runGitBuffer(['cat-file', '-p', sha], {
      cwd: repoPath,
      sandbox: true,
      allowFailure: true,
      maxBuffer: 16 * 1024 * 1024,
    });
    if (bufRes.exitCode !== 0) {
      continue;
    }
    const buf = bufRes.stdout;
    const binary = isBinaryBuffer(buf);
    const fullText = binary ? '' : buf.toString('utf8');
    rescued.push({
      sha,
      size: size || buf.length,
      binary,
      preview: makePreview(buf, binary),
      guess: guessFileType(fullText, binary),
    });
  }

  return rescued.sort((a, b) => b.size - a.size);
}

/**
 * Filters rescued blobs by a plain-text keyword against preview, type guess, or object ID.
 */
export function searchStagedFiles(files: readonly RescuedFile[], keyword: string): RescuedFile[] {
  const q = keyword.trim().toLowerCase();
  if (!q) {
    return [...files];
  }
  return files.filter(
    (file) =>
      file.preview.toLowerCase().includes(q) ||
      file.guess.toLowerCase().includes(q) ||
      file.sha.toLowerCase().includes(q),
  );
}

/**
 * Filters rescued blobs by searching full text content inside the sandbox
 * (so keywords past the 240-character preview are still matched).
 */
export async function searchStagedFilesInSandbox(
  sandbox: Sandbox | string,
  files: readonly RescuedFile[],
  keyword: string,
): Promise<RescuedFile[]> {
  const q = keyword.trim().toLowerCase();
  if (!q) {
    return [...files];
  }
  const repoPath = sandboxPathOf(sandbox);
  const matches: RescuedFile[] = [];
  for (const file of files) {
    if (
      file.preview.toLowerCase().includes(q) ||
      file.guess.toLowerCase().includes(q) ||
      file.sha.toLowerCase().includes(q)
    ) {
      matches.push(file);
      continue;
    }
    if (file.binary) {
      continue;
    }
    const bufRes = await runGitBuffer(['cat-file', '-p', file.sha], {
      cwd: repoPath,
      sandbox: true,
      allowFailure: true,
      maxBuffer: 16 * 1024 * 1024,
    });
    if (bufRes.exitCode === 0 && bufRes.stdout.toString('utf8').toLowerCase().includes(q)) {
      matches.push(file);
    }
  }
  return matches;
}

function suggestedExtension(guess: string): string {
  switch (guess) {
    case 'Markdown':
      return '.md';
    case 'JSON':
      return '.json';
    case 'HTML':
      return '.html';
    case 'CSS':
      return '.css';
    case 'TypeScript / JavaScript':
      return '.ts';
    case 'Python':
      return '.py';
    case 'Binary file':
      return '.bin';
    default:
      return '.txt';
  }
}

/**
 * Saves a rescued blob into a NEW folder (never overwrites existing files in the repo).
 */
export async function saveRescuedBlob(
  sandbox: Sandbox | string,
  sha: string,
  outputDir: string,
  guess = 'Plain text',
): Promise<string> {
  if (!/^[0-9a-f]{40}$/i.test(sha)) {
    throw new Error(`Invalid object ID: ${sha}`);
  }
  const repoPath = sandboxPathOf(sandbox);
  const absOut = path.resolve(outputDir);
  if (fs.existsSync(absOut)) {
    const existing = fs.readdirSync(absOut);
    if (existing.length > 0) {
      throw new Error(`Output folder must be new or empty: ${absOut}`);
    }
  } else {
    fs.mkdirSync(absOut, { recursive: true });
  }

  const bufRes = await runGitBuffer(['cat-file', '-p', sha], {
    cwd: repoPath,
    sandbox: true,
    maxBuffer: 64 * 1024 * 1024,
  });

  const ext = suggestedExtension(guess);
  const destFile = path.join(absOut, `rescued-${sha.slice(0, 10)}${ext}`);
  fs.writeFileSync(destFile, bufRes.stdout);
  return destFile;
}
