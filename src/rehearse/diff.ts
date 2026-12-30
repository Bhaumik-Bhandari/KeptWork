import { runGit } from '../core/git.js';
import type { DiffHunk, DiffLine, FileDiff, Plan } from '../core/types.js';
import { cleanText } from '../ui/text.js';

const MAX_LINES_PER_FILE = 120;
const MAX_FILES_PER_PLAN = 25;

/**
 * Pure parser turning `git diff --no-color --no-ext-diff -U3` output into
 * structured, safe-to-display FileDiff records (never executes anything).
 */
export function parseUnifiedDiff(raw: string): FileDiff[] {
  const normalized = raw.replace(/\r\n/g, '\n');
  if (!normalized.trim()) {
    return [];
  }

  const sections = normalized.split(/^diff --git /m).filter(Boolean);
  const files: FileDiff[] = [];

  for (const section of sections.slice(0, MAX_FILES_PER_PLAN)) {
    const lines = section.split('\n');
    const header = lines[0] ?? '';
    const match = /^a\/(.+?) b\/(.+)$/.exec(header.trim());
    let filePath = match ? match[2] : header.trim();
    if (!filePath) continue;

    let status: FileDiff['status'] = 'modified';
    let binary = false;
    let added = 0;
    let removed = 0;
    let totalRenderedLines = 0;
    let truncated = false;
    const hunks: DiffHunk[] = [];
    let currentHunk: DiffHunk | null = null;
    let oldLine = 0;
    let newLine = 0;

    for (let i = 1; i < lines.length; i += 1) {
      const line = lines[i] ?? '';

      if (line.startsWith('new file mode ')) {
        status = 'added';
        continue;
      }
      if (line.startsWith('deleted file mode ')) {
        status = 'deleted';
        continue;
      }
      if (line.startsWith('Binary files ') || line === 'GIT binary patch') {
        binary = true;
        continue;
      }
      if (line.startsWith('+++ b/')) {
        filePath = line.slice(6);
        continue;
      }
      if (line.startsWith('--- ') || line.startsWith('+++ ') || line.startsWith('index ')) {
        continue;
      }

      if (line.startsWith('@@ ')) {
        const hunkMatch = /^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@(.*)$/.exec(line);
        oldLine = hunkMatch ? Number(hunkMatch[1]) : 0;
        newLine = hunkMatch ? Number(hunkMatch[2]) : 0;
        currentHunk = {
          header: cleanText(line),
          lines: [],
        };
        hunks.push(currentHunk);
        continue;
      }

      if (!currentHunk) continue;
      if (totalRenderedLines >= MAX_LINES_PER_FILE) {
        truncated = true;
        if (line.startsWith('+') && !line.startsWith('+++')) added += 1;
        else if (line.startsWith('-') && !line.startsWith('---')) removed += 1;
        continue;
      }

      let entry: DiffLine | null = null;
      if (line.startsWith('+')) {
        added += 1;
        entry = { kind: 'add', newLine, text: cleanText(line.slice(1)) };
        newLine += 1;
      } else if (line.startsWith('-')) {
        removed += 1;
        entry = { kind: 'del', oldLine, text: cleanText(line.slice(1)) };
        oldLine += 1;
      } else if (line.startsWith(' ')) {
        entry = { kind: 'context', oldLine, newLine, text: cleanText(line.slice(1)) };
        oldLine += 1;
        newLine += 1;
      } else if (line.startsWith('\\ ')) {
        entry = { kind: 'meta', text: cleanText(line) };
      }

      if (entry) {
        currentHunk.lines.push(entry);
        totalRenderedLines += 1;
      }
    }

    files.push({
      path: cleanText(filePath),
      status,
      added,
      removed,
      binary,
      truncated,
      hunks,
    });
  }

  return files;
}

/**
 * Collects before/after line-by-line diffs for a rehearsed plan inside the
 * isolated sandbox using argument-array Git execution only.
 */
export async function collectPlanDiffs(
  sandboxPath: string,
  plan: Plan,
  beforeHeadSha: string,
): Promise<FileDiff[]> {
  let fromRef = beforeHeadSha;
  let toRef = plan.target;

  if (plan.kind === 'wrong-branch' && plan.base) {
    fromRef = plan.base;
    toRef = plan.target;
  }

  if (!fromRef || !toRef || fromRef === toRef) {
    return [];
  }

  const res = await runGit(
    ['diff', '--no-color', '--no-ext-diff', '-U3', fromRef, toRef],
    {
      cwd: sandboxPath,
      sandbox: true,
      allowFailure: true,
    },
  );
  if (res.exitCode !== 0 || !res.stdout) {
    return [];
  }
  return parseUnifiedDiff(res.stdout);
}
