import { runGit } from '../core/git.js';
import type { Sandbox, TimelineEntry } from '../core/types.js';

function sandboxPathOf(sandbox: Sandbox | string): string {
  return typeof sandbox === 'string' ? sandbox : sandbox.path;
}

/**
 * Converts a Git reflog action message into plain words with no Git jargon on the main line (task D3).
 */
export function describeReflogAction(rawAction: string): { action: string; summary: string } {
  const trimmed = rawAction.trim();

  if (trimmed.startsWith('commit (initial):')) {
    return {
      action: 'Started project',
      summary: trimmed.replace(/^commit \(initial\):\s*/, '') || 'First saved version',
    };
  }
  if (trimmed.startsWith('commit (amend):')) {
    return {
      action: 'Updated last save',
      summary: trimmed.replace(/^commit \(amend\):\s*/, '') || 'Edited previous saved version',
    };
  }
  if (trimmed.startsWith('commit:')) {
    return {
      action: 'Saved changes',
      summary: trimmed.replace(/^commit:\s*/, '') || 'Saved a snapshot of your work',
    };
  }
  if (trimmed.startsWith('reset:')) {
    return {
      action: 'Moved work backward',
      summary: 'Went back to an earlier version of this line of work',
    };
  }
  const checkoutMatch = trimmed.match(/^checkout: moving from (.+?) to (.+)$/);
  if (checkoutMatch) {
    return {
      action: 'Switched work line',
      summary: `Moved from "${checkoutMatch[1]}" to "${checkoutMatch[2]}"`,
    };
  }
  if (trimmed.startsWith('merge')) {
    return {
      action: 'Combined work',
      summary: 'Brought in changes from another line of work',
    };
  }
  if (trimmed.startsWith('pull')) {
    return {
      action: 'Downloaded updates',
      summary: 'Brought in newer work from the shared copy',
    };
  }
  return {
    action: 'Project moved',
    summary: trimmed || 'Version history changed',
  };
}

/**
 * Builds a plain-English timeline of recent project states from the sandbox reflog (task D3).
 */
export async function buildTimeline(
  sandbox: Sandbox | string,
  limit = 20,
): Promise<TimelineEntry[]> {
  const repoPath = sandboxPathOf(sandbox);
  const res = await runGit(
    ['reflog', 'show', `-n`, String(limit), '--format=%H%x00%gd%x00%an%x00%at%x00%gs', 'HEAD'],
    { cwd: repoPath, sandbox: true, allowFailure: true },
  );
  if (res.exitCode !== 0) {
    return [];
  }
  const entries: TimelineEntry[] = [];
  for (const line of res.stdout.split(/\r?\n/)) {
    if (!line.trim()) {
      continue;
    }
    const [sha = '', selector = '', author = 'Unknown', timeStr = '0', rawAction = ''] =
      line.split('\0');
    if (!sha) {
      continue;
    }
    const { action, summary } = describeReflogAction(rawAction);
    entries.push({
      sha,
      selector,
      author,
      time: Number(timeStr) || 0,
      action,
      summary,
    });
  }
  return entries;
}
