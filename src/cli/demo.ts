import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { applyPlan } from '../apply/apply.js';
import { undoLast } from '../apply/undo.js';
import { checkRepo } from '../core/gate.js';
import { makeSandbox } from '../core/sandbox.js';
import { findCandidates } from '../find/commits.js';
import { buildPlans, rehearse } from '../rehearse/plans.js';
import { renderReport } from '../ui/report.js';
import { cleanText, formatShortSha } from '../ui/text.js';
import { createTheme } from '../ui/theme.js';
import { groupMessage } from './message.js';

function demoGit(cwd: string, args: readonly string[], envExtra?: Record<string, string>): string {
  const env: NodeJS.ProcessEnv = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (!k.toUpperCase().startsWith('GIT_')) {
      env[k] = v;
    }
  }
  env.GIT_TERMINAL_PROMPT = '0';
  env.GIT_CONFIG_NOSYSTEM = '1';
  env.LC_ALL = 'C';
  if (envExtra) {
    Object.assign(env, envExtra);
  }
  return execFileSync('git', [...args], {
    cwd,
    env,
    encoding: 'utf8',
    shell: false,
    windowsHide: true,
    timeout: 15_000,
  }).trim();
}

export function createDemoRepo(): { root: string; repo: string; lostSha: string; cleanup: () => void } {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'keptwork-demo-'));
  const repo = path.join(root, 'group-project');
  fs.mkdirSync(repo, { recursive: true });

  demoGit(repo, ['init', '-b', 'main']);
  demoGit(repo, ['config', 'user.name', 'Demo Student']);
  demoGit(repo, ['config', 'user.email', 'demo@example.edu']);
  demoGit(repo, ['config', 'commit.gpgsign', 'false']);

  fs.writeFileSync(path.join(repo, 'README.md'), '# Study Planner\n', 'utf8');
  demoGit(repo, ['add', '--', 'README.md']);
  demoGit(repo, ['commit', '-m', 'Initial project setup']);
  const baseSha = demoGit(repo, ['rev-parse', 'HEAD']);

  fs.mkdirSync(path.join(repo, 'src'), { recursive: true });
  fs.writeFileSync(
    path.join(repo, 'src', 'schedule.ts'),
    'export function buildSchedule() { return ["Mon: Math", "Tue: CS"]; }\n',
    'utf8',
  );
  demoGit(repo, ['add', '--', 'src/schedule.ts']);
  demoGit(repo, ['commit', '-m', 'Finish schedule builder for demo']);
  const lostSha = demoGit(repo, ['rev-parse', 'HEAD']);

  // Simulate an accidental reset inside the temporary demo folder only.
  demoGit(repo, ['reset', '--hard', baseSha]);

  return {
    root,
    repo,
    lostSha,
    cleanup: () => fs.rmSync(root, { recursive: true, force: true }),
  };
}

/**
 * Self-contained demo command (F5, task C3).
 * Creates a throwaway broken repo in a temp folder and runs check -> find -> rehearse -> report -> apply -> undo.
 */
export async function runDemo(print: (line: string) => void = console.log): Promise<{
  ok: boolean;
  reportPath: string;
  lostSha: string;
  message: string;
}> {
  const theme = createTheme();
  const demo = createDemoRepo();
  const reportDir = fs.mkdtempSync(path.join(os.tmpdir(), 'keptwork-demo-report-'));
  const reportPath = path.join(reportDir, 'report.html');

  try {
    print(theme.heading('Keptwork Demo (running on a temporary broken repo)'));
    print(`${theme.badge('INFO')} Checking your project. Nothing will be changed.`);

    const gate = await checkRepo(demo.repo);
    if (!gate.ok) {
      throw new Error(`Demo safety check unexpectedly failed: ${gate.reasons.join('; ')}`);
    }
    print(`${theme.badge('OK')} Safety check passed.`);

    const sandbox = await makeSandbox(demo.repo);
    try {
      const candidates = await findCandidates(sandbox);
      const first = candidates[0];
      if (!first) {
        throw new Error('Demo did not find the lost commit.');
      }
      print(
        `Found lost commit [${formatShortSha(first.commit.sha)}]: ${cleanText(first.commit.subject)}`,
      );

      const plans = await buildPlans(first, demo.repo);
      const results = [];
      for (const plan of plans) {
        results.push(await rehearse(plan, demo.repo));
      }

      fs.writeFileSync(reportPath, renderReport(results), 'utf8');
      print(`${theme.badge('OK')} Wrote static HTML report: ${reportPath}`);

      const recommended = results[0];
      if (!recommended || !recommended.goalMet) {
        throw new Error('Recommended demo plan did not pass rehearsal checks.');
      }

      print(
        `Applying recommended plan "${recommended.plan.branch}" (${recommended.kept.length} kept, ${recommended.changed.length} added/changed, ${recommended.lost.length} lost)...`,
      );
      const applied = await applyPlan(recommended.plan, demo.repo);
      if (!applied.ok) {
        throw new Error(`Demo apply failed: ${applied.message}`);
      }
      for (const line of applied.verified) {
        print(`  - ${cleanText(line)}`);
      }

      const msg = groupMessage(recommended);
      print('');
      print(theme.heading('Group message:'));
      print(msg);

      const undone = await undoLast(demo.repo);
      if (!undone.ok) {
        throw new Error(`Demo undo failed: ${undone.message}`);
      }
      print('');
      print(`${theme.badge('OK')} Verified undo restored the demo repo cleanly.`);

      return { ok: true, reportPath, lostSha: demo.lostSha, message: msg };
    } finally {
      sandbox.cleanup();
    }
  } finally {
    demo.cleanup();
  }
}
