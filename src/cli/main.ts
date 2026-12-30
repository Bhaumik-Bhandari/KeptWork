#!/usr/bin/env node
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { applyPlan } from '../apply/apply.js';
import { loadPlan } from '../apply/journal.js';
import { undoLast } from '../apply/undo.js';
import { checkRepo } from '../core/gate.js';
import { checkMinimumVersions } from '../core/git.js';
import type { ExitCode } from '../core/types.js';
import { cleanText } from '../ui/text.js';
import { runDemo } from './demo.js';
import { createConsoleIO, runGuidedFlow } from './flow.js';
import { detectActiveGuide, getRescueGuide, listRescueGuides } from './guides.js';
import { runPractice } from './practice.js';
import { listSnapshots, restoreSnapshotToFolder, saveSnapshot } from './save.js';
import { startLocalUiServer } from './ui_server.js';

const USAGE = `Keptwork — Find what you lost, see who a fix affects, then apply it safely.

Usage:
  keptwork                                Guided recovery flow (temp files only until confirm)
  keptwork check [--json]                 Read-only safety check plus active rescue hint
  keptwork guide [topic] [--json]         Plain-English help (detached-head, unfinished-merge, team-conflict)
  keptwork save [--json]                  Save a safety snapshot ref without touching your index
  keptwork snaps [--json]                 List saved refs/keptwork/snap/* snapshots
  keptwork restore <ref> <outDir> [--json] Restore snapshot files into a NEW empty folder
  keptwork apply <plan-id> [--json]       Apply a previously rehearsed plan after state checks
  keptwork undo [--json]                  Reverse the last apply if nothing changed since
  keptwork ui [--port N] [--repo PATH]    Open the local-only web interface (127.0.0.1)
  keptwork demo                           Run a full walkthrough in a temporary broken repo
  keptwork practice                       Interactive practice mode with Guess First
  keptwork --help                         Show this help
  keptwork --version                      Show version

Exit codes:
  0  success
  1  error
  2  refused (unsupported repository or invalid plan)
  3  repository state changed; rehearse again
`;

function emitJson(payload: unknown): void {
  console.log(JSON.stringify(payload, null, 2));
}

function getFlagValue(args: readonly string[], name: string): string | undefined {
  const idx = args.indexOf(name);
  if (idx >= 0 && idx + 1 < args.length) {
    return args[idx + 1];
  }
  return undefined;
}

export async function runCli(argv: readonly string[], cwd: string = process.cwd()): Promise<ExitCode> {
  const jsonMode = argv.includes('--json');
  const args = argv.filter((arg) => arg !== '--json');
  const command = args[0];

  if (command === '--help' || command === '-h' || command === 'help') {
    console.log(USAGE);
    return 0;
  }
  if (command === '--version' || command === '-v') {
    if (jsonMode) emitJson({ ok: true, version: '0.1.0' });
    else console.log('keptwork 0.1.0');
    return 0;
  }

  const versions = await checkMinimumVersions(cwd);
  if (!versions.ok) {
    if (jsonMode) {
      emitJson({ ok: false, exitCode: 2, reasons: versions.reasons });
    } else {
      for (const reason of versions.reasons) {
        console.error(`[REFUSED] ${reason}`);
      }
    }
    return 2;
  }

  if (command === 'demo') {
    await runDemo();
    return 0;
  }

  if (command === 'practice') {
    const { io, close } = createConsoleIO();
    try {
      const code = await runPractice(io);
      return code === 0 ? 0 : 1;
    } finally {
      close();
    }
  }

  if (command === 'guide') {
    const topic = args[1];
    if (topic) {
      const guide = getRescueGuide(topic);
      if (!guide) {
        const msg = `Unknown guide "${cleanText(topic)}". Try: detached-head, unfinished-merge, team-conflict.`;
        if (jsonMode) emitJson({ ok: false, exitCode: 1, message: msg });
        else console.error(msg);
        return 1;
      }
      if (jsonMode) {
        emitJson({ ok: true, guide });
      } else {
        console.log(`${guide.title}\n${guide.summary}\n`);
        guide.steps.forEach((step, idx) => {
          console.log(`  ${idx + 1}. ${step.title} — ${step.plain}`);
          if (step.command) console.log(`     $ ${step.command}`);
        });
        console.log(`\nAvoid: ${guide.neverDo}`);
      }
      return 0;
    }

    const guides = listRescueGuides();
    if (jsonMode) {
      emitJson({ ok: true, guides });
    } else {
      console.log('Keptwork plain-English rescue guides:');
      for (const guide of guides) {
        console.log(`  - ${guide.topic}: ${guide.title}`);
      }
      console.log('\nRun `keptwork guide <topic>` for full step-by-step instructions.');
    }
    return 0;
  }

  if (command === 'check') {
    const gate = await checkRepo(cwd);
    const activeGuide = detectActiveGuide(gate.repoRoot || cwd);
    if (jsonMode) {
      emitJson({ ok: gate.ok, exitCode: gate.ok ? 0 : 2, gate, activeGuide });
      return gate.ok ? 0 : 2;
    }
    if (gate.ok) {
      console.log(`[OK] Repository passed safety checks: ${cleanText(gate.repoRoot)}`);
    } else {
      for (const reason of gate.reasons) {
        console.error(`[REFUSED] ${cleanText(reason)}`);
      }
    }
    if (activeGuide) {
      console.log(`\nSuggested guide: ${activeGuide.title} (run \`keptwork guide ${activeGuide.topic}\`)`);
    }
    return gate.ok ? 0 : 2;
  }

  if (command === 'save') {
    const gate = await checkRepo(cwd);
    if (!gate.ok) {
      if (jsonMode) emitJson({ ok: false, exitCode: 2, reasons: gate.reasons });
      else {
        for (const reason of gate.reasons) console.error(`[REFUSED] ${cleanText(reason)}`);
      }
      return 2;
    }
    const saved = await saveSnapshot(gate.repoRoot);
    if (jsonMode) {
      emitJson({ ...saved, exitCode: saved.ok ? 0 : 1 });
      return saved.ok ? 0 : 1;
    }
    console.log(cleanText(saved.message));
    if (saved.savedFiles.length > 0) {
      const shown = saved.savedFiles.slice(0, 20);
      console.log('Saved files:');
      for (const rel of shown) console.log(`  - ${cleanText(rel)}`);
      if (saved.savedFiles.length > shown.length) {
        console.log(`  ... and ${saved.savedFiles.length - shown.length} more.`);
      }
    }
    if (saved.skippedFiles.length > 0) {
      console.log('Skipped secret/excluded files:');
      for (const rel of saved.skippedFiles) console.log(`  - ${cleanText(rel)}`);
    }
    return saved.ok ? 0 : 1;
  }

  if (command === 'snaps') {
    const gate = await checkRepo(cwd);
    if (!gate.ok) {
      if (jsonMode) emitJson({ ok: false, exitCode: 2, reasons: gate.reasons, snaps: [] });
      else {
        for (const reason of gate.reasons) console.error(`[REFUSED] ${cleanText(reason)}`);
      }
      return 2;
    }
    const snaps = await listSnapshots(gate.repoRoot);
    if (jsonMode) {
      emitJson({ ok: true, count: snaps.length, snaps });
      return 0;
    }
    if (snaps.length === 0) {
      console.log('No snapshots saved yet. Run `keptwork save` before risky Git changes.');
      return 0;
    }
    console.log(`Found ${snaps.length} safety snapshot(s):`);
    for (const snap of snaps) {
      console.log(`  - ${snap.ref}  (${snap.fileCount} files, ${snap.sha.slice(0, 7)})`);
      if (snap.createdAt) console.log(`    ${snap.createdAt}`);
    }
    console.log('\nRestore any snapshot safely with: keptwork restore <ref> <new-empty-folder>');
    return 0;
  }

  if (command === 'restore') {
    const snapRef = args[1];
    const outDir = args[2];
    if (!snapRef || !outDir) {
      const msg = 'Usage: keptwork restore <refs/keptwork/snap/...> <new-empty-folder>';
      if (jsonMode) emitJson({ ok: false, exitCode: 1, message: msg });
      else console.error(msg);
      return 1;
    }
    const gate = await checkRepo(cwd);
    if (!gate.ok) {
      if (jsonMode) emitJson({ ok: false, exitCode: 2, reasons: gate.reasons });
      else {
        for (const reason of gate.reasons) console.error(`[REFUSED] ${cleanText(reason)}`);
      }
      return 2;
    }
    try {
      const restored = await restoreSnapshotToFolder(gate.repoRoot, snapRef, outDir);
      if (jsonMode) {
        emitJson({ ok: true, ref: snapRef, outDir, restored });
      } else {
        console.log(`[OK] Restored ${restored.length} file(s) from ${cleanText(snapRef)} into ${cleanText(outDir)}.`);
        console.log('Your original repository working tree and index were not modified.');
      }
      return 0;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (jsonMode) emitJson({ ok: false, exitCode: 2, message: cleanText(msg) });
      else console.error(`[REFUSED] ${cleanText(msg)}`);
      return 2;
    }
  }

  if (command === 'undo') {
    const gate = await checkRepo(cwd);
    if (!gate.ok) {
      if (jsonMode) emitJson({ ok: false, exitCode: 2, reasons: gate.reasons });
      else {
        for (const reason of gate.reasons) console.error(`[REFUSED] ${cleanText(reason)}`);
      }
      return 2;
    }
    const outcome = await undoLast(gate.repoRoot);
    if (jsonMode) {
      emitJson(outcome);
      return outcome.exitCode;
    }
    console.log(cleanText(outcome.message));
    for (const line of outcome.verified) console.log(`  - ${cleanText(line)}`);
    if (!outcome.ok) {
      if (outcome.exitCode === 3) {
        console.log('Next step: review `git status` and `git log -n 5` before deciding whether to keep your newer work.');
      } else if (outcome.exitCode === 1) {
        console.log('Next step: check `refs/keptwork/backup/` and `.git/keptwork/journal.json` before running another fix.');
      }
    }
    return outcome.exitCode;
  }

  if (command === 'apply') {
    const planId = args[1];
    if (!planId) {
      const msg = 'Usage: keptwork apply <plan-id>';
      if (jsonMode) emitJson({ ok: false, exitCode: 1, message: msg });
      else {
        console.error(msg);
        console.error('Next step: run `keptwork` first to rehearse and get a plan ID.');
      }
      return 1;
    }
    const gate = await checkRepo(cwd);
    if (!gate.ok) {
      if (jsonMode) emitJson({ ok: false, exitCode: 2, reasons: gate.reasons });
      else {
        for (const reason of gate.reasons) console.error(`[REFUSED] ${cleanText(reason)}`);
      }
      return 2;
    }
    const stored = loadPlan(gate.repoRoot, planId);
    if (!stored) {
      const msg = `Plan "${cleanText(planId)}" was not found. Rehearse first.`;
      if (jsonMode) emitJson({ ok: false, exitCode: 2, message: msg });
      else {
        console.error(`[REFUSED] ${msg}`);
        console.error('Next step: run `keptwork` to inspect your project and generate a fresh plan.');
      }
      return 2;
    }
    const outcome = await applyPlan(stored.plan, gate.repoRoot, {
      ...(stored.oldBranch ? { oldBranch: stored.oldBranch } : {}),
    });
    if (jsonMode) {
      emitJson(outcome);
      return outcome.exitCode;
    }
    console.log(cleanText(outcome.message));
    for (const line of outcome.verified) console.log(`  - ${cleanText(line)}`);
    if (!outcome.ok && outcome.exitCode === 3) {
      console.log('Next step: run `keptwork` again to re-test the fix against your latest files.');
    } else if (outcome.undoHint) {
      console.log(outcome.undoHint);
    }
    return outcome.exitCode;
  }

  if (command === 'ui') {
    const portStr = getFlagValue(args, '--port');
    const repoArg = getFlagValue(args, '--repo') ?? cwd;
    const port = portStr ? Number(portStr) : 4173;
    const started = await startLocalUiServer({
      repoPath: repoArg,
      port: Number.isFinite(port) && port > 0 ? port : 4173,
    });
    console.log(`Keptwork local UI running at: ${started.url}`);
    console.log('Bound to 127.0.0.1 only — press Ctrl+C to stop.');
    await new Promise<void>((resolve) => {
      const stop = () => {
        started.server.close(() => resolve());
      };
      process.once('SIGINT', stop);
      process.once('SIGTERM', stop);
    });
    return 0;
  }

  if (!command) {
    const { io, close } = createConsoleIO();
    try {
      return await runGuidedFlow(cwd, io);
    } finally {
      close();
    }
  }

  const unknownMsg = `Unknown command: ${cleanText(command)}`;
  if (jsonMode) {
    emitJson({ ok: false, exitCode: 1, message: unknownMsg });
  } else {
    console.error(`${unknownMsg}\n`);
    console.error(USAGE);
  }
  return 1;
}

// Run when invoked directly as a CLI binary (including via npm link / npx symlinks).
let isMain = false;
if (process.argv[1]) {
  try {
    const resolvedEntry = fs.realpathSync(process.argv[1]);
    isMain = import.meta.url === pathToFileURL(resolvedEntry).href;
  } catch {
    isMain =
      process.argv[1].endsWith('/main.js') ||
      process.argv[1].endsWith('\\main.js') ||
      process.argv[1].endsWith('/main.ts') ||
      process.argv[1].endsWith('\\main.ts');
  }
}

if (isMain) {
  runCli(process.argv.slice(2))
    .then((code) => {
      process.exitCode = code;
    })
    .catch((err: unknown) => {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[ERROR] ${cleanText(msg)}`);
      process.exitCode = 1;
    });
}
