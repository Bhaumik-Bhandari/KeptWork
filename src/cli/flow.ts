import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline/promises';
import { applyPlan } from '../apply/apply.js';
import { findInterruptedApplies, savePlan } from '../apply/journal.js';
import { checkRepo } from '../core/gate.js';
import { makeSandbox } from '../core/sandbox.js';
import type { ExitCode, Result } from '../core/types.js';
import { findStagedFiles, saveRescuedBlob, searchStagedFilesInSandbox } from '../find/blobs.js';
import { findCandidates } from '../find/commits.js';
import { buildTimeline } from '../find/timeline.js';
import { buildPlans, describeUnsafeHardReset, rehearse } from '../rehearse/plans.js';
import { renderReport } from '../ui/report.js';
import {
  cleanText,
  formatBytes,
  formatFileList,
  formatShortSha,
  formatTimestamp,
} from '../ui/text.js';
import { createTheme } from '../ui/theme.js';
import { groupMessage } from './message.js';

export type FlowIO = {
  ask: (prompt: string) => Promise<string>;
  print: (line: string) => void;
};

export function createConsoleIO(): { io: FlowIO; close: () => void } {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return {
    io: {
      ask: (prompt) => rl.question(prompt),
      print: (line) => console.log(line),
    },
    close: () => rl.close(),
  };
}

function writeTempReport(html: string): string {
  const reportDir = fs.mkdtempSync(path.join(os.tmpdir(), 'keptwork-report-'));
  const reportPath = path.join(reportDir, 'report.html');
  fs.writeFileSync(reportPath, html, 'utf8');
  return reportPath;
}

/**
 * Guided 6-screen CLI flow from spec section 4 (tasks C1, C2).
 * Only writes temporary files unless the user confirms apply by typing the branch name.
 */
export async function runGuidedFlow(repoPath: string, io: FlowIO): Promise<ExitCode> {
  const theme = createTheme();

  // Screen 1: Check
  io.print(`${theme.badge('INFO')} Checking your project. Nothing will be changed.`);
  const gate = await checkRepo(repoPath);
  if (!gate.ok) {
    io.print(`${theme.badge('REFUSED')} Keptwork cannot safely inspect this repository:`);
    for (const reason of gate.reasons) {
      io.print(`  - ${cleanText(reason)}`);
    }
    return 2;
  }
  io.print(`${theme.badge('OK')} Safety check passed.`);

  const interrupted = findInterruptedApplies(gate.repoRoot);
  if (interrupted.length > 0) {
    io.print(
      `${theme.badge('WARN')} An earlier apply was interrupted (${interrupted.map((e) => cleanText(e.id)).join(', ')}). Check refs/keptwork/backup/ before applying another plan.`,
    );
  }

  // Screen 2: Question
  io.print('');
  io.print(theme.heading('What did you lose?'));
  io.print('  1. Commits   (saved versions that disappeared after a reset)');
  io.print('  2. A branch  (a line of work that was deleted)');
  io.print('  3. Files     (files staged with git add before a reset)');
  io.print('  4. Not sure  (show a plain-English timeline first)');
  const choice = (await io.ask('Choose 1-4: ')).trim();

  const sandbox = await makeSandbox(gate.repoRoot);
  try {
    // Option 3: Staged File Rescue (F6)
    if (choice === '3') {
      io.print('Note: files that were never staged or committed cannot be recovered.');
      const allBlobs = await findStagedFiles(sandbox);
      if (allBlobs.length === 0) {
        io.print('No unreachable staged file contents were found.');
        return 0;
      }
      const kw = (await io.ask('Keyword to filter (press Enter to show all): ')).trim();
      const filtered = await searchStagedFilesInSandbox(sandbox, allBlobs, kw);
      if (filtered.length === 0) {
        io.print('No rescued files matched that keyword.');
        return 0;
      }
      io.print('');
      io.print('Found staged file contents (original filenames cannot be recovered):');
      filtered.slice(0, 15).forEach((blob, idx) => {
        io.print(
          `  ${idx + 1}. [${formatShortSha(blob.sha)}] ${blob.guess} (${formatBytes(blob.size)})`,
        );
        io.print(`     ${cleanText(blob.preview)}`);
      });
      const pickStr = (await io.ask('Pick a number to save to a new folder (or Enter to exit): ')).trim();
      if (!pickStr) {
        return 0;
      }
      const pickIdx = Number(pickStr) - 1;
      const chosen = filtered[pickIdx];
      if (!chosen) {
        io.print('Invalid selection. Exiting without changes.');
        return 1;
      }
      const defaultDir = path.join(os.tmpdir(), `keptwork-rescued-${formatShortSha(chosen.sha)}`);
      const outDir = (await io.ask(`New folder path [${defaultDir}]: `)).trim() || defaultDir;
      const savedPath = await saveRescuedBlob(sandbox, chosen.sha, outDir, chosen.guess);
      io.print(`${theme.badge('OK')} Saved rescued file to: ${savedPath}`);
      return 0;
    }

    // Option 4: Plain-English timeline first
    if (choice === '4') {
      io.print('');
      io.print(theme.heading('Recent project timeline'));
      const timeline = await buildTimeline(sandbox, 12);
      if (timeline.length === 0) {
        io.print('No history log entries were found.');
        return 0;
      }
      timeline.forEach((entry, idx) => {
        io.print(
          `  ${idx + 1}. ${cleanText(entry.action)}: ${cleanText(entry.summary)} (${formatTimestamp(entry.time)})`,
        );
      });
      const momentRaw = (
        await io.ask('Pick a moment when things looked fine (or Enter to scan all lost work): ')
      ).trim();
      const pickedMoment = momentRaw ? timeline[Number(momentRaw) - 1] : undefined;
      if (pickedMoment) {
        io.print(
          `Looking for recoverable commits starting around "${cleanText(pickedMoment.action)}" (${formatShortSha(pickedMoment.sha)})...`,
        );
      } else {
        io.print('Searching for lost commits or deleted branches next...');
      }
    }

    // Screen 3: Pick a candidate commit
    const candidates = await findCandidates(sandbox);
    if (candidates.length === 0) {
      io.print('No lost commits or deleted branches were found in this project.');
      io.print('Tip: files that were never staged or committed cannot be recovered by Git history.');
      return 0;
    }

    io.print('');
    io.print(theme.heading('Found lost work:'));
    candidates.slice(0, 10).forEach((c, idx) => {
      const branchLabel = c.branchHint ? ` (branch: ${cleanText(c.branchHint)})` : '';
      io.print(
        `  ${idx + 1}. [${formatShortSha(c.commit.sha)}] ${cleanText(c.commit.subject)}${branchLabel}`,
      );
      io.print(
        `     ${cleanText(c.commit.author)} · ${formatTimestamp(c.commit.time)} · ${formatFileList(c.commit.files)}`,
      );
      io.print(`     Why: ${cleanText(c.reason)}`);
    });

    const pickStr = (await io.ask('Pick a number (or Enter to exit): ')).trim();
    if (!pickStr) {
      return 0;
    }
    const candidate = candidates[Number(pickStr) - 1];
    if (!candidate) {
      io.print('Invalid selection. Exiting without changes.');
      return 1;
    }

    // Screen 4: Compare rehearsed plans
    const plans = await buildPlans(candidate, gate.repoRoot);
    const results: Result[] = [];
    for (const plan of plans) {
      results.push(await rehearse(plan, gate.repoRoot));
    }

    io.print('');
    io.print(theme.heading('Compare fixes (rehearsed on isolated copies):'));
    results.forEach((result, idx) => {
      const label = result.plan.recommended ? theme.badge('RECOMMENDED') : 'Compare:';
      const status = result.goalMet ? theme.badge('OK') : theme.badge('WARN');
      io.print(
        `  ${idx + 1}. ${label} ${status} ${result.plan.kind} -> branch "${cleanText(result.plan.branch)}" (${result.plan.id})`,
      );
      io.print(
        `     Kept: ${result.kept.length} · Added/Changed: ${result.changed.length} · Lost: ${result.lost.length}`,
      );
      if (result.affected.length > 0) {
        io.print(
          `     Affected authors: ${result.affected.map((a) => `${cleanText(a.author)} (${a.commits.length})`).join(', ')}`,
        );
      } else {
        io.print('     Affected teammates: none found as of last fetch.');
      }
      for (const w of result.warnings) {
        io.print(`     Note: ${cleanText(w)}`);
      }
      savePlan(gate.repoRoot, result.plan);
    });

    const unsafeNotes = await describeUnsafeHardReset(gate.repoRoot, candidate.commit.sha);
    for (const note of unsafeNotes) {
      io.print(`  ${theme.dim(note)}`);
    }

    const reportPath = writeTempReport(renderReport(results));
    io.print(`${theme.badge('INFO')} Static HTML report saved to: ${reportPath}`);

    const planStr = (await io.ask('Pick a plan number to apply (or Enter to exit): ')).trim();
    if (!planStr) {
      return 0;
    }
    const chosenResult = results[Number(planStr) - 1];
    if (!chosenResult) {
      io.print('Invalid plan selection. Nothing was changed.');
      return 1;
    }

    // Screen 5: Confirm by typing the branch name
    io.print('');
    io.print(theme.heading('Confirm apply'));
    io.print(
      `  Action: ${chosenResult.plan.kind} on branch "${cleanText(chosenResult.plan.branch)}" -> ${formatShortSha(chosenResult.plan.target)}`,
    );
    io.print(
      `  Will change: ${chosenResult.kept.length} kept · ${chosenResult.changed.length} added/changed · ${chosenResult.lost.length} lost`,
    );
    if (chosenResult.affected.length > 0) {
      io.print(
        `  Affected authors: ${chosenResult.affected.map((a) => `${cleanText(a.author)} (${a.commits.length})`).join(', ')}`,
      );
    }
    io.print('  Tip: close other Git apps or editors while applying.');
    const confirm = (
      await io.ask(`Type the branch name "${chosenResult.plan.branch}" to confirm: `)
    ).trim();
    if (confirm !== chosenResult.plan.branch) {
      io.print('Branch name did not match. Exiting without changes.');
      return 0;
    }

    const applied = await applyPlan(chosenResult.plan, gate.repoRoot);
    if (!applied.ok) {
      io.print(`${theme.badge('REFUSED')} ${cleanText(applied.message)}`);
      return applied.exitCode;
    }

    // Screen 6: Done
    io.print('');
    io.print(`${theme.badge('OK')} Recovery complete.`);
    for (const line of applied.verified) {
      io.print(`  - ${cleanText(line)}`);
    }
    if (applied.undoHint) {
      io.print(`  Undo: ${applied.undoHint}`);
    }
    io.print('');
    io.print(theme.heading('Group message you can copy:'));
    io.print(groupMessage(chosenResult));
    return 0;
  } finally {
    sandbox.cleanup();
  }
}
