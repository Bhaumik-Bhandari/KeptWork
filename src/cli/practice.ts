import { makeSandbox } from '../core/sandbox.js';
import { findCandidates } from '../find/commits.js';
import { buildPlans, rehearse } from '../rehearse/plans.js';
import { cleanText, formatShortSha } from '../ui/text.js';
import { createTheme } from '../ui/theme.js';
import { createDemoRepo } from './demo.js';
import type { FlowIO } from './flow.js';

/**
 * Interactive practice mode with F12 Guess First (tasks C3, C6).
 * Always uses a throwaway temporary repository.
 */
export async function runPractice(io: FlowIO): Promise<number> {
  const theme = createTheme();
  const demo = createDemoRepo();
  try {
    io.print(theme.heading('Keptwork Practice Mode (throwaway temp repo)'));
    const sandbox = await makeSandbox(demo.repo);
    try {
      const candidates = await findCandidates(sandbox);
      const first = candidates[0];
      if (!first) {
        io.print('No lost commit found in practice repo.');
        return 1;
      }

      io.print(
        `Scenario: commit [${formatShortSha(first.commit.sha)}] ("${cleanText(first.commit.subject)}") was lost after a reset.`,
      );
      const plans = await buildPlans(first, demo.repo);
      const recommended = plans[0];
      if (!recommended) {
        io.print('No plans generated.');
        return 1;
      }

      // F12: Guess First
      io.print('');
      io.print('Guess First: if we create a new branch at the lost commit, how many existing files on `main` are lost?');
      const guessRaw = (await io.ask('Your guess (number): ')).trim();
      const guess = Number(guessRaw);

      const result = await rehearse(recommended, demo.repo);
      const actualLost = result.lost.length;
      if (Number.isFinite(guess) && guess === actualLost) {
        io.print(`${theme.badge('OK')} Spot on! Actual lost files: ${actualLost}.`);
      } else {
        io.print(
          `${theme.badge('INFO')} Actual lost files: ${actualLost}. Creating a new branch leaves your current branch untouched.`,
        );
      }
      io.print(
        `Rehearsal result: ${result.kept.length} kept, ${result.changed.length} added/changed, ${result.lost.length} lost.`,
      );
      return 0;
    } finally {
      sandbox.cleanup();
    }
  } finally {
    demo.cleanup();
  }
}
