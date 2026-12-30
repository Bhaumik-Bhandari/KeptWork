import type { Result } from '../core/types.js';
import { cleanText, formatShortSha } from '../ui/text.js';

/**
 * Generates a plain, honest message a student can paste into their team chat
 * after rehearsing or applying a fix (F8, task C4).
 */
export function groupMessage(result: Result): string {
  const { plan } = result;
  const branch = cleanText(plan.branch);
  const shortSha = formatShortSha(plan.target);

  const actionLine = (() => {
    switch (plan.kind) {
      case 'new-branch':
        return `Recovered commit ${shortSha} onto a new branch "${branch}" (existing branches were not moved).`;
      case 'restore':
        return `Restored branch "${branch}" forward to commit ${shortSha}.`;
      case 'wrong-branch':
        return `Moved commit ${shortSha} onto branch "${branch}".`;
    }
  })();

  const statusLine = result.goalMet
    ? 'Rehearsal check passed on an isolated copy.'
    : 'Warning: rehearsal check did NOT meet all goals — please review before sharing.';

  const diffLine = `Files: ${result.kept.length} kept, ${result.changed.length} added/changed, ${result.lost.length} lost.`;

  const affectedLine =
    result.affected.length === 0
      ? 'Affected teammates: none found as of last fetch.'
      : `Affected teammates to check in with: ${result.affected
          .map((g) => `${cleanText(g.author)} (${g.commits.length} commit${g.commits.length === 1 ? '' : 's'})`)
          .join(', ')}.`;

  const undoLine = 'If anything looks off, Keptwork saved a backup ref and supports `keptwork undo` (if nothing changed since).';

  return [actionLine, statusLine, diffLine, affectedLine, undoLine].join('\n');
}
