/**
 * Terminal and HTML text hygiene helpers (tasks D5, D6).
 * All untrusted text from Git repos passes through these before display.
 */

// Matches ANSI CSI/OSC escape sequences and C0/C1 control characters intentionally removed for safe output.
/* eslint-disable no-control-regex */
const ANSI_PATTERN = /\u001b(?:\[[0-9;?]*[ -/]*[@-~]|\][^\u0007]*\u0007|[@-Z\\-_])/g;
const CONTROL_ALL_PATTERN = /[\u0000-\u001f\u007f-\u009f]/g;
const CONTROL_INLINE_PATTERN = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f]/g;
/* eslint-enable no-control-regex */

export function stripControlChars(input: string, preserveNewlines = false): string {
  const withoutAnsi = input.replace(ANSI_PATTERN, '');
  return withoutAnsi.replace(preserveNewlines ? CONTROL_INLINE_PATTERN : CONTROL_ALL_PATTERN, '');
}

export function cleanText(input: string): string {
  return stripControlChars(input, false).trim();
}

export function escapeHtml(input: string): string {
  return stripControlChars(input, true)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatShortSha(sha: string): string {
  return cleanText(sha).slice(0, 7);
}

export function formatTimestamp(unixSeconds: number): string {
  if (!unixSeconds || !Number.isFinite(unixSeconds)) {
    return 'unknown time';
  }
  const date = new Date(unixSeconds * 1000);
  return date.toISOString().replace('T', ' ').slice(0, 16) + ' UTC';
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatFileList(files: readonly string[], maxShow = 4): string {
  const cleaned = files.map((f) => cleanText(f)).filter(Boolean);
  if (cleaned.length === 0) {
    return 'no files listed';
  }
  if (cleaned.length <= maxShow) {
    return cleaned.join(', ');
  }
  return `${cleaned.slice(0, maxShow).join(', ')} (+${cleaned.length - maxShow} more)`;
}
