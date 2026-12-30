export type FeatureTier = 'Core' | 'Wow' | 'Stretch';

export type FeatureId =
  | 'F1'
  | 'F2'
  | 'F3'
  | 'F4'
  | 'F5'
  | 'F6'
  | 'F7'
  | 'F8'
  | 'F9'
  | 'F10'
  | 'F11'
  | 'F12';

export type TerminalLine = {
  text: string;
  tone?: 'plain' | 'ok' | 'warn' | 'accent' | 'muted' | 'err';
};

export type FeatureEntry = {
  id: FeatureId;
  tier: FeatureTier;
  name: string;
  shortDesc: string;
  whatItIsFor: string;
  whyItMatters: string;
  command: string;
  sourceFile: string;
  output: TerminalLine[];
  honestNote?: string;
  copyText?: string;
};

export type GateDemoOption = {
  id: string;
  label: string;
  exitCode: 0 | 2;
  lines: TerminalLine[];
};

export const GATE_DEMO_OPTIONS: GateDemoOption[] = [
  {
    id: 'clean',
    label: 'Clean repo',
    exitCode: 0,
    lines: [
      { text: '$ keptwork', tone: 'muted' },
      { text: '[INFO] Checking your project. Nothing will be changed.', tone: 'accent' },
      { text: '[OK] Safety check passed (all 12 guardrails clear).', tone: 'ok' },
    ],
  },
  {
    id: 'worktree',
    label: 'Linked worktree',
    exitCode: 2,
    lines: [
      { text: '$ keptwork', tone: 'muted' },
      { text: '[REFUSED] Keptwork cannot safely inspect this repository:', tone: 'err' },
      { text: '  - Linked worktrees (where .git is a file or points elsewhere) are not supported.', tone: 'warn' },
      { text: 'Exit code: 2 (no files copied or modified).', tone: 'muted' },
    ],
  },
  {
    id: 'submodule',
    label: 'Submodule (160000)',
    exitCode: 2,
    lines: [
      { text: '$ keptwork', tone: 'muted' },
      { text: '[REFUSED] Keptwork cannot safely inspect this repository:', tone: 'err' },
      { text: '  - Repositories with submodules are not supported.', tone: 'warn' },
      { text: 'Exit code: 2 (catches .gitmodules, .git/modules, and index-only 160000 entries).', tone: 'muted' },
    ],
  },
  {
    id: 'lfs',
    label: 'Git LFS / filter=',
    exitCode: 2,
    lines: [
      { text: '$ keptwork', tone: 'muted' },
      { text: '[REFUSED] Keptwork cannot safely inspect this repository:', tone: 'err' },
      { text: '  - Repositories using Git LFS or custom filter= attributes are not supported.', tone: 'warn' },
      { text: 'Exit code: 2 (checks .gitattributes and .git/info/attributes).', tone: 'muted' },
    ],
  },
  {
    id: 'merge',
    label: 'Merge in progress',
    exitCode: 2,
    lines: [
      { text: '$ keptwork', tone: 'muted' },
      { text: '[REFUSED] Keptwork cannot safely inspect this repository:', tone: 'err' },
      { text: '  - A merge is currently in progress. Finish or abort it first.', tone: 'warn' },
      { text: 'Exit code: 2 (refuses before any sandbox copy is created).', tone: 'muted' },
    ],
  },
];

export type BlobSample = {
  sha: string;
  guess: string;
  size: string;
  binary: boolean;
  preview: string;
  fullText: string;
};

export const BLOB_SAMPLES: BlobSample[] = [
  {
    sha: '7d31e02',
    guess: 'Markdown',
    size: '66 B',
    binary: false,
    preview: '# Final Draft — This paragraph was staged before a hard reset.',
    fullText: '# Final Draft — This paragraph was staged before a hard reset. Intro notes for demo.',
  },
  {
    sha: 'c91f408',
    guess: 'TypeScript / JavaScript',
    size: '512 B',
    binary: false,
    preview: 'export function loadCourses() { // ... (preview stops at 240 characters)',
    fullText: 'export function loadCourses() { return []; } needleTokenBeyondPreview = true; validateSchedule();',
  },
  {
    sha: '2a88bd1',
    guess: 'Binary file',
    size: '42.4 KB',
    binary: true,
    preview: '(Binary file, 43418 bytes — preview hidden)',
    fullText: '',
  },
];

export const FEATURES: FeatureEntry[] = [
  {
    id: 'F1',
    tier: 'Core',
    name: 'Safety check with refusal reasons',
    shortDesc: 'Inspects your repo read-only before copying anything.',
    whatItIsFor:
      'Checks 12 unsupported or risky Git setups (worktrees, core.worktree, bare repos, submodules, LFS/filter=, alternates, shallow clones, SHA-256, active merge/rebase/cherry-pick/bisect, escaping symlinks, and >500 MB size) and explains every reason if it stops.',
    whyItMatters:
      'Most recovery scripts silently assume a simple repo. Refusing honestly with exit code 2 prevents damaging complex projects.',
    command: 'keptwork (Screen 1: Check)',
    sourceFile: 'src/core/gate.ts',
    output: GATE_DEMO_OPTIONS[0].lines,
    honestNote: 'Try the repo layout buttons below to see exact refusal messages.',
  },
  {
    id: 'F2',
    tier: 'Core',
    name: 'Find lost commits & deleted branches',
    shortDesc: 'Searches reflog and unreachable objects with fixed rules.',
    whatItIsFor:
      'Runs inside an isolated sandbox copy to scan your HEAD reflog first, then unreachable commits via git fsck --unreachable --no-reflogs. Orders matches using clear scoring rules (resets first, then branch switches, then unreachable commits, breaking ties by recency).',
    whyItMatters:
      'Students do not need to memorize git reflog syntax or object hashes, and every rank comes with a plain-English reason (no AI at runtime).',
    command: 'keptwork (Screen 3: Pick)',
    sourceFile: 'src/find/commits.ts, rank.ts',
    output: [
      { text: 'Found 2 candidate(s) (fixed scoring rules, no runtime AI):', tone: 'plain' },
      { text: '  1. [0100ce2] Finish schedule builder for demo   [+110 pts]', tone: 'accent' },
      { text: '     Why: Was at HEAD right before a reset moved the branch back.', tone: 'muted' },
      { text: '  2. [9f4c12a] Add keyword search helper (branch: feature/search)  [+105 pts]', tone: 'plain' },
      { text: '     Why: You were on this commit just before switching branches.', tone: 'muted' },
    ],
  },
  {
    id: 'F3',
    tier: 'Core',
    name: 'Sandbox rehearsal (kept, changed, lost)',
    shortDesc: 'Tests each fix on its own clean temp copy first.',
    whatItIsFor:
      'Creates a separate owner-only copy per plan — copying .git without original config or hooks, keeping the reflog — applies the plan there, and verifies reachability, file blob hashes, and git fsck integrity.',
    whyItMatters:
      'Lets you compare what every fix keeps, adds/changes, and loses before a single byte of your real repo is touched.',
    command: 'rehearse(plan, repoPath)',
    sourceFile: 'src/core/sandbox.ts, src/rehearse/plans.ts',
    output: [
      { text: 'Plan 1: [RECOMMENDED] [OK] new-branch -> keptwork/recovered-0100ce2', tone: 'ok' },
      { text: '  Kept: 1 file   ·   Added/Changed: 1 file   ·   Lost: 0 files', tone: 'plain' },
      { text: '  Checks: target reachable, blob hashes match, git fsck clean.', tone: 'muted' },
      { text: '  Original repository SHA-256 fingerprint unchanged.', tone: 'accent' },
    ],
  },
  {
    id: 'F4',
    tier: 'Core',
    name: 'Safe apply with state check, backup & undo',
    shortDesc: 'Refuses stale plans (exit 3) and supports rollback.',
    whatItIsFor:
      'Before writing, recomputes the repo SHA-256 fingerprint, asks you to type the exact branch name, saves a backup ref under refs/keptwork/backup/, and logs a journal entry. If anything changed since rehearsal, apply stops with exit code 3. Undo reverses the last apply if nothing changed since.',
    whyItMatters:
      'Closes the gap when someone edits a file or switches branches between previewing a fix and applying it.',
    command: 'keptwork apply <plan-id>  /  keptwork undo',
    sourceFile: 'src/apply/apply.ts, undo.ts, journal.ts',
    output: [
      { text: '[OK] State fingerprint unchanged since rehearsal.', tone: 'ok' },
      { text: '[OK] Saved backup at refs/keptwork/backup/plan-new-0100ce2.', tone: 'ok' },
      { text: '[OK] Created branch "keptwork/recovered-0100ce2" at 0100ce2.', tone: 'ok' },
      { text: 'Undo: run `keptwork undo` (if nothing changes in the meantime).', tone: 'accent' },
    ],
    honestNote: 'Toggle the repo state below to watch the fingerprint gate refuse apply.',
  },
  {
    id: 'F5',
    tier: 'Core',
    name: 'Static HTML report & one-command demo',
    shortDesc: 'Offline report with escaped text plus instant demo.',
    whatItIsFor:
      'Generates a single self-contained HTML report with inline CSS, no React, strict Content-Security-Policy, and HTML-escaped repo text (safe against hostile commit messages or filenames). The demo command builds a throwaway broken repo and runs the entire flow in one step.',
    whyItMatters:
      'Easy to inspect on a phone or share with teammates, and judges can try Keptwork immediately with one command.',
    command: 'keptwork demo',
    sourceFile: 'src/ui/report.ts, src/cli/demo.ts',
    output: [
      { text: '$ keptwork demo', tone: 'muted' },
      { text: '[OK] Safety check passed.', tone: 'ok' },
      { text: 'Found lost commit [e47ef26]: Finish schedule builder for demo', tone: 'plain' },
      { text: '[OK] Wrote static HTML report: /tmp/keptwork-demo-report/report.html', tone: 'accent' },
      { text: '[OK] Verified undo restored the demo repo cleanly.', tone: 'ok' },
    ],
  },
  {
    id: 'F6',
    tier: 'Wow',
    name: 'Staged file rescue',
    shortDesc: 'Recovers files staged with git add before a reset.',
    whatItIsFor:
      'Runs git fsck --unreachable (without --no-reflogs) to find dangling blobs from staged-then-reset files. Searches the full text of non-binary blobs (not just the 240-char preview), hides binary previews showing size only, and saves only into a brand-new or empty folder.',
    whyItMatters:
      'Students often run git add and then accidentally reset before committing. Standard commit recovery misses these files completely.',
    command: 'keptwork (Option 3: Files)',
    sourceFile: 'src/find/blobs.ts',
    output: [
      { text: 'Note: files never staged or committed cannot be recovered.', tone: 'warn' },
      { text: '  1. [7d31e02] Markdown (66 B) — # Final Draft...', tone: 'ok' },
      { text: '  2. [c91f408] TypeScript / JavaScript (512 B)', tone: 'ok' },
      { text: '  3. [2a88bd1] Binary file (42.4 KB — preview hidden)', tone: 'muted' },
    ],
    honestNote: 'Original filenames are not stored in dangling blobs. Try searching below (including "needleTokenBeyondPreview").',
  },
  {
    id: 'F7',
    tier: 'Wow',
    name: 'Who is affected',
    shortDesc: 'Shows teammates whose commits a branch move affects.',
    whatItIsFor:
      'When a plan would move an existing branch tip, runs git rev-list NEWTIP..OLDTIP grouped by author, marks commits still reachable from another ref, and shows the local last-fetch time.',
    whyItMatters:
      'Prevents surprising teammates by rewriting commits they already wrote or pulled. Never claims "nobody is affected" — always says "as of last fetch".',
    command: 'analyzeAffected(repoPath, oldTip, newTip)',
    sourceFile: 'src/rehearse/affected.ts',
    output: [
      { text: 'Affected authors on branch "main":', tone: 'warn' },
      { text: '  - Maya: 1 commit  (still reachable elsewhere: no)', tone: 'plain' },
      { text: '  - Noah: 1 commit  (still reachable elsewhere: no)', tone: 'plain' },
      { text: '2 commit(s) by 2 author(s) would move (as of last fetch 2026-12-29 UTC).', tone: 'muted' },
    ],
  },
  {
    id: 'F8',
    tier: 'Wow',
    name: 'Copyable group message',
    shortDesc: 'Ready-to-paste status update for your team chat.',
    whatItIsFor:
      'Generates a concise, honest message directly from the actual rehearsal result: branch/commit recovered, kept/changed/lost counts, affected authors as of last fetch, and how to undo if something looks wrong.',
    whyItMatters:
      'Saves stressed students from having to explain Git mechanics in Discord or WhatsApp late at night.',
    command: 'groupMessage(result)',
    sourceFile: 'src/cli/message.ts',
    output: [
      { text: 'Recovered commit 0100ce2 onto a new branch "keptwork/recovered-0100ce2".', tone: 'plain' },
      { text: 'Rehearsal check passed on an isolated copy.', tone: 'ok' },
      { text: 'Files: 1 kept, 1 added/changed, 0 lost.', tone: 'plain' },
      { text: 'Affected teammates: none found as of last fetch.', tone: 'muted' },
      { text: 'Backup ref saved; supports `keptwork undo` (if nothing changed since).', tone: 'accent' },
    ],
    copyText:
      'Recovered commit 0100ce2 onto a new branch "keptwork/recovered-0100ce2" (existing branches were not moved).\nRehearsal check passed on an isolated copy.\nFiles: 1 kept, 1 added/changed, 0 lost.\nAffected teammates: none found as of last fetch.\nIf anything looks off, Keptwork saved a backup ref and supports `keptwork undo` (if nothing changed since).',
  },
  {
    id: 'F9',
    tier: 'Stretch',
    name: 'Restore current branch after a reset',
    shortDesc: 'Fast-forwards current branch without clobbering ignored files.',
    whatItIsFor:
      'When HEAD is a strict ancestor of the lost commit (no divergence), offers fast-forward restore using git merge --ff-only --no-overwrite-ignore. Before undo, checks for ignored-file collisions and warns if staged edits would become unstaged.',
    whyItMatters:
      'Raw git reset --keep can silently overwrite ignored local files; Keptwork explicitly checks and refuses before that can happen.',
    command: 'keptwork (Plan 2: restore)',
    sourceFile: 'src/apply/apply.ts, undo.ts, src/rehearse/plans.ts',
    output: [
      { text: '[OK] Fast-forwarded branch "main" to 0100ce2 (--no-overwrite-ignore).', tone: 'ok' },
      { text: '[OK] Verified no ignored files were overwritten.', tone: 'ok' },
      { text: 'Note: staged changes exist. Undoing uses git reset --keep (keeps edits, unstages).', tone: 'warn' },
    ],
  },
  {
    id: 'F10',
    tier: 'Stretch',
    name: 'Move commits off the wrong branch',
    shortDesc: 'Creates a feature branch first; never rewrites pushed commits.',
    whatItIsFor:
      'Moves accidental commits off main onto a new branch: Step 1 runs git switch -c NEW. Step 2 rewinds OLD back to BASE ONLY if Step 1 succeeded and git branch -r --contains confirms the commit was NOT pushed.',
    whyItMatters:
      'Prevents both stranded commits (if branch creation fails) and broken teammate history (if commits were already pushed).',
    command: 'keptwork (Plan: wrong-branch)',
    sourceFile: 'src/apply/apply.ts, src/rehearse/checks.ts',
    output: [
      { text: 'Step 1: [OK] Created and switched to "feature/moved" at 3c9d753.', tone: 'ok' },
      { text: 'Step 2 (unpushed): [OK] Moved "main" back to base commit 2ee3944.', tone: 'ok' },
      { text: 'If pushed: Step 2 is skipped completely so teammate history stays intact.', tone: 'accent' },
    ],
  },
  {
    id: 'F11',
    tier: 'Stretch',
    name: 'Safety Net snapshot (keptwork save)',
    shortDesc: 'Saves uncommitted work without touching your Git index.',
    whatItIsFor:
      'Uses a temporary GIT_INDEX_FILE to snapshot tracked and non-ignored untracked files into refs/keptwork/snap/<time>, lists saved and skipped files, and automatically excludes .env*, *.pem, and *.key.',
    whyItMatters:
      'Gives students a fast local checkpoint before trying risky Git commands — while keeping secrets out and leaving .git/index byte-identical.',
    command: 'keptwork save',
    sourceFile: 'src/cli/save.ts',
    output: [
      { text: '$ keptwork save', tone: 'muted' },
      { text: 'Saved 2 file(s) to refs/keptwork/snap/2026-12-30... (skipped 1). Real index unchanged.', tone: 'ok' },
      { text: 'Saved files:', tone: 'plain' },
      { text: '  - app.ts', tone: 'plain' },
      { text: '  - README.md', tone: 'plain' },
      { text: 'Skipped secret/excluded files:', tone: 'warn' },
      { text: '  - .env', tone: 'warn' },
    ],
  },
  {
    id: 'F12',
    tier: 'Stretch',
    name: 'Guess First in practice mode',
    shortDesc: 'Interactive quiz on a throwaway broken repo.',
    whatItIsFor:
      'In keptwork practice, asks students to guess how many files on main will be lost before revealing the sandbox rehearsal result.',
    whyItMatters:
      'Builds real intuition about safe recovery instead of blindly pasting commands from the internet.',
    command: 'keptwork practice',
    sourceFile: 'src/cli/practice.ts',
    output: [
      { text: '$ keptwork practice', tone: 'muted' },
      { text: 'Scenario: commit [e47ef26] ("Finish schedule builder") lost after reset.', tone: 'plain' },
      { text: 'Guess First: creating a new branch loses how many files on main?', tone: 'accent' },
    ],
    honestNote: 'Try typing a number in the Guess First box below.',
  },
];
