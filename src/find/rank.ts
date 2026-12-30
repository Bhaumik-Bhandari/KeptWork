import type { Candidate } from '../core/types.js';

/**
 * Deterministic candidate ranking rules (task D2).
 * No AI or ML is used at runtime.
 *
 * Scoring rules (highest score first, then newest commit timestamp):
 * - +100: reflog candidate whose reason marks a reset event
 * -  +80: reflog candidate tied to switching away / deleted branch hint
 * -  +60: other reflog candidate
 * -  +25: unreachable commit from git fsck
 * -  +15: has a recovered branch name hint
 * -  +10: modifies at least one file
 */
export function scoreCandidate(candidate: Candidate): number {
  let score = 0;
  const reasonLower = candidate.reason.toLowerCase();

  if (candidate.source === 'reflog') {
    if (reasonLower.includes('reset')) {
      score += 100;
    } else if (reasonLower.includes('switching branches') || candidate.branchHint) {
      score += 80;
    } else {
      score += 60;
    }
  } else {
    score += 25;
  }

  if (candidate.branchHint) {
    score += 15;
  }
  if (candidate.commit.files.length > 0) {
    score += 10;
  }

  return score;
}

export function explainRank(candidate: Candidate): string {
  const reasonLower = candidate.reason.toLowerCase();
  if (candidate.source === 'reflog' && reasonLower.includes('reset')) {
    return candidate.reason;
  }
  if (candidate.branchHint) {
    return `${candidate.reason} Likely belonged to branch "${candidate.branchHint}".`;
  }
  return candidate.reason;
}

export function rankCandidates(candidates: readonly Candidate[]): Candidate[] {
  return [...candidates]
    .map((candidate) => ({
      candidate: {
        ...candidate,
        reason: explainRank(candidate),
      },
      score: scoreCandidate(candidate),
    }))
    .sort((a, b) => {
      if (b.score !== a.score) {
        return b.score - a.score;
      }
      return b.candidate.commit.time - a.candidate.commit.time;
    })
    .map((entry) => entry.candidate);
}
