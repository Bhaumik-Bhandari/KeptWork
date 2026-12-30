export type ScenarioId =
  | 'lost-commit'
  | 'deleted-branch'
  | 'staged-file'
  | 'wrong-branch'
  | 'detached-head'
  | 'unfinished-merge'
  | 'team-conflict';

export type WalkthroughStep = {
  screenLabel: string;
  title: string;
  command: string;
  lines: Array<{ text: string; tone?: 'plain' | 'ok' | 'warn' | 'accent' | 'muted' }>;
  explanation: string;
  requiresBranchConfirm?: string;
};

export type Scenario = {
  id: ScenarioId;
  label: string;
  shortDesc: string;
  summaryMeta: string;
  branchToConfirm?: string;
  groupMessage: string;
  steps: WalkthroughStep[];
};

export const SCENARIOS: Scenario[] = [
  {
    id: 'lost-commit',
    label: 'Lost commit',
    shortDesc: 'Recovered after an accidental reset moved main backward.',
    summaryMeta: 'Core F2 · F3 · F4 · F8',
    branchToConfirm: 'keptwork/recovered-0100ce2',
    groupMessage: [
      'Recovered commit 0100ce2 onto a new branch "keptwork/recovered-0100ce2" (existing branches were not moved).',
      'Rehearsal check passed on an isolated copy.',
      'Files: 1 kept, 1 added/changed, 0 lost.',
      'Affected teammates: none found as of last fetch.',
      'If anything looks off, Keptwork saved a backup ref and supports `keptwork undo` (if nothing changed since).',
    ].join('\n'),
    steps: [
      {
        screenLabel: '1. Check',
        title: 'Safety check before touching anything',
        command: 'keptwork demo',
        lines: [
          { text: '[INFO] Checking your project. Nothing will be changed.', tone: 'accent' },
          { text: '[OK] Git 2.34.1 and Node 22.24.0 meet minimums (Git 2.32+, Node 22+).', tone: 'ok' },
          { text: '[OK] No worktree, bare repo, submodule, LFS/filter=, shallow, SHA-256, or in-progress merge found.', tone: 'ok' },
          { text: '[OK] Created isolated owner-only copy without original .git/config or .git/hooks/.', tone: 'ok' },
        ],
        explanation:
          'gate.ts inspects the repository read-only. If any unsupported setup is detected, Keptwork explains every refusal and stops with exit code 2.',
      },
      {
        screenLabel: '2. Question',
        title: 'Ask what went missing in plain language',
        command: 'What did you lose?',
        lines: [
          { text: '  1. Commits', tone: 'plain' },
          { text: '  2. A branch', tone: 'plain' },
          { text: '  3. Files', tone: 'plain' },
          { text: '  4. Not sure', tone: 'plain' },
          { text: '' },
          { text: 'Choose 1-4: 1', tone: 'accent' },
        ],
        explanation:
          'Students do not have to remember reflog syntax or object hashes. Selecting "Not sure" opens a jargon-free timeline first.',
      },
      {
        screenLabel: '3. Pick',
        title: 'Rank lost commits using fixed, testable rules',
        command: 'Searching HEAD reflog, then unreachable commits in sandbox...',
        lines: [
          { text: 'Found 1 lost commit(s) (ranked by deterministic rules, no AI at runtime):', tone: 'plain' },
          { text: '  1. [0100ce2] Finish schedule builder for demo', tone: 'accent' },
          { text: '     Demo Student · 2026-12-21 14:30 UTC · src/schedule.ts', tone: 'muted' },
          { text: '     Why: Was at HEAD right before a reset moved the branch back.', tone: 'plain' },
          { text: '' },
          { text: 'Pick a number (or Enter to exit): 1', tone: 'accent' },
        ],
        explanation:
          'Reset-linked reflog entries score +100, branch-switch entries +80, other reflog +60, unreachable fsck commits +25, with recency tie-breaking.',
      },
      {
        screenLabel: '4. Compare',
        title: 'Rehearse every option on its own temporary copy',
        command: 'Running rehearsals and verifying reachability, hashes, and git fsck...',
        lines: [
          { text: '  1. [RECOMMENDED] [OK] new-branch -> branch "keptwork/recovered-0100ce2"', tone: 'ok' },
          { text: '     Kept: 1 · Added/Changed: 1 · Lost: 0', tone: 'plain' },
          { text: '     Affected teammates: none found as of last fetch.', tone: 'muted' },
          { text: '  2. Compare: restore -> branch "main" (fast-forward only, --no-overwrite-ignore)', tone: 'plain' },
          { text: '     Kept: 1 · Added/Changed: 1 · Lost: 0', tone: 'plain' },
          { text: '  Note (never applied by Keptwork): git reset --hard would discard uncommitted edits.', tone: 'warn' },
          { text: '[INFO] Static HTML report written with escaped repo text and inline CSS.', tone: 'accent' },
        ],
        explanation:
          'Original files remain untouched during rehearsal. Each plan is verified by blob hash, reachability, and git fsck before it is offered.',
      },
      {
        screenLabel: '5. Confirm',
        title: 'Require exact branch name before writing',
        command: 'Confirm apply',
        lines: [
          { text: '  Action: new-branch on branch "keptwork/recovered-0100ce2" -> 0100ce2', tone: 'plain' },
          { text: '  Will change: 1 kept · 1 added/changed · 0 lost', tone: 'plain' },
          { text: '  Tip: close other Git apps or editors while applying.', tone: 'muted' },
          { text: '  Check before apply: SHA-256 fingerprint unchanged (exits 3 if modified).', tone: 'plain' },
        ],
        explanation:
          'Type the branch name below to continue. This prevents accidental confirmation when working late before a deadline.',
        requiresBranchConfirm: 'keptwork/recovered-0100ce2',
      },
      {
        screenLabel: '6. Done',
        title: 'Verify result, save backup ref, and offer undo',
        command: 'Applying with expected old SHA (40 zeros)...',
        lines: [
          { text: '[OK] Recovery complete.', tone: 'ok' },
          { text: '  - Created branch "keptwork/recovered-0100ce2" at 0100ce2.', tone: 'plain' },
          { text: '  - Current branch "main" was not changed.', tone: 'plain' },
          { text: '  - Backup saved at refs/keptwork/backup/plan-new-0100ce2-f77c90.', tone: 'plain' },
          { text: '  Undo: run `keptwork undo` (if nothing changes since).', tone: 'accent' },
        ],
        explanation:
          'Before changing any ref, apply.ts writes refs/keptwork/backup/<id> and a pending journal entry under .git/keptwork/journal.json.',
      },
    ],
  },
  {
    id: 'deleted-branch',
    label: 'Deleted branch',
    shortDesc: 'Restores a deleted branch tip using its recovered branch name hint.',
    summaryMeta: 'Core F2 · F3 · F4',
    branchToConfirm: 'feature/search',
    groupMessage: [
      'Recovered commit 9f4c12a onto a new branch "feature/search" (existing branches were not moved).',
      'Rehearsal check passed on an isolated copy.',
      'Files: 1 kept, 1 added/changed, 0 lost.',
      'Affected teammates: none found as of last fetch.',
      'If anything looks off, Keptwork saved a backup ref and supports `keptwork undo` (if nothing changed since).',
    ].join('\n'),
    steps: [
      {
        screenLabel: '1. Check',
        title: 'Inspect repository safely',
        command: 'keptwork',
        lines: [
          { text: '[INFO] Checking your project. Nothing will be changed.', tone: 'accent' },
          { text: '[OK] Safety check passed.', tone: 'ok' },
          { text: '[OK] Copied .git (excluding config and hooks/) and preserved reflog.', tone: 'ok' },
        ],
        explanation:
          'Even when a branch is deleted with git branch -D, its tip commit often stays reachable from the HEAD reflog.',
      },
      {
        screenLabel: '2. Question',
        title: 'User chooses "A branch"',
        command: 'What did you lose?',
        lines: [
          { text: '  1. Commits', tone: 'plain' },
          { text: '  2. A branch', tone: 'plain' },
          { text: '  3. Files', tone: 'plain' },
          { text: '  4. Not sure', tone: 'plain' },
          { text: '' },
          { text: 'Choose 1-4: 2', tone: 'accent' },
        ],
        explanation:
          'Keptwork checks both HEAD reflog checkout messages and unreachable commits in Git object storage.',
      },
      {
        screenLabel: '3. Pick',
        title: 'Branch hint recovered from checkout history',
        command: 'Scanning reflog for checkout events...',
        lines: [
          { text: '  1. [9f4c12a] Add keyword search helper (branch: feature/search)', tone: 'accent' },
          { text: '     Ravi · 2026-12-22 11:00 UTC · search.ts', tone: 'muted' },
          { text: '     Why: You were on this commit just before switching branches. Likely belonged to branch "feature/search".', tone: 'plain' },
        ],
        explanation:
          'Because feature/search diverged from main, Keptwork proposes recreating the branch rather than fast-forwarding main.',
      },
      {
        screenLabel: '4. Compare',
        title: 'Only safe non-divergent option offered',
        command: 'Rehearsing plans on isolated sandbox...',
        lines: [
          { text: '  1. [RECOMMENDED] [OK] new-branch -> branch "feature/search"', tone: 'ok' },
          { text: '     Kept: 1 · Added/Changed: 1 · Lost: 0', tone: 'plain' },
          { text: '     Affected teammates: none found as of last fetch.', tone: 'muted' },
          { text: '  Note: fast-forward restore is omitted because history diverged.', tone: 'warn' },
        ],
        explanation:
          'Spec section 6.5 enforces that diverged history offers only "new branch", keeping main completely untouched.',
      },
      {
        screenLabel: '5. Confirm',
        title: 'Confirm branch recreation',
        command: 'Confirm apply',
        lines: [
          { text: '  Action: new-branch on branch "feature/search" -> 9f4c12a', tone: 'plain' },
          { text: '  Ref check: git check-ref-format --branch feature/search passed.', tone: 'ok' },
        ],
        explanation:
          'If a branch named feature/search already exists, Keptwork refuses with exit code 2.',
        requiresBranchConfirm: 'feature/search',
      },
      {
        screenLabel: '6. Done',
        title: 'Branch restored cleanly',
        command: 'git update-ref refs/heads/feature/search 9f4c12a 0000...0000',
        lines: [
          { text: '[OK] Recovery complete.', tone: 'ok' },
          { text: '  - Created branch "feature/search" at 9f4c12a.', tone: 'plain' },
          { text: '  - Current branch "main" was not changed.', tone: 'plain' },
          { text: '  - Backup saved at refs/keptwork/backup/plan-new-9f4c12a.', tone: 'plain' },
        ],
        explanation:
          'Running keptwork undo later deletes feature/search only if it is not checked out and its tip still matches 9f4c12a.',
      },
    ],
  },
  {
    id: 'staged-file',
    label: 'Staged file',
    shortDesc: 'Finds file contents staged with git add and wiped by a hard reset.',
    summaryMeta: 'Wow F6',
    groupMessage: 'Saved unreachable staged blob 7d31e02 into a new folder outside the repository.',
    steps: [
      {
        screenLabel: '1. Check',
        title: 'Safety check passes',
        command: 'keptwork',
        lines: [
          { text: '[INFO] Checking your project. Nothing will be changed.', tone: 'accent' },
          { text: '[OK] Safety check passed.', tone: 'ok' },
        ],
        explanation:
          'Files that were staged with git add before a reset still exist temporarily as unreachable Git blobs.',
      },
      {
        screenLabel: '2. Question',
        title: 'User chooses "Files"',
        command: 'What did you lose?',
        lines: [
          { text: '  3. Files', tone: 'accent' },
          { text: 'Note: files that were never staged or committed cannot be recovered.', tone: 'warn' },
        ],
        explanation:
          'Keptwork states this limitation honestly upfront so students know what can and cannot be found.',
      },
      {
        screenLabel: '3. Search',
        title: 'Search unreachable blobs without --no-reflogs',
        command: 'git fsck --unreachable (inside sandbox)',
        lines: [
          { text: 'Keyword to filter: Final Draft', tone: 'accent' },
          { text: 'Found staged file contents (original filenames cannot be recovered):', tone: 'plain' },
          { text: '  1. [7d31e02] Markdown (66 B)', tone: 'ok' },
          { text: '     # Final Draft This paragraph was staged before a hard reset.', tone: 'muted' },
        ],
        explanation:
          'Searches full text of non-binary blobs beyond the 240-character preview. Binary blobs display size only (preview hidden), and text previews strip ANSI escapes and control characters.',
      },
      {
        screenLabel: '4. Export',
        title: 'Save only into a brand-new or empty folder',
        command: 'saveRescuedBlob(sandbox, "7d31e02...", outDir, "Markdown")',
        lines: [
          { text: '[OK] Saved rescued file to: /tmp/keptwork-rescued-7d31e02/rescued-7d31e02.md', tone: 'ok' },
          { text: 'Original repository working tree and index were never modified.', tone: 'plain' },
        ],
        explanation:
          'Refuses to write into any non-empty folder so rescued files can never accidentally overwrite active project work.',
      },
    ],
  },
  {
    id: 'wrong-branch',
    label: 'Wrong branch',
    shortDesc: 'Moves commits off main onto a feature branch; protects pushed history.',
    summaryMeta: 'Wow F7 · Stretch F10',
    branchToConfirm: 'feature/moved',
    groupMessage: [
      'Moved commit 3c9d753 onto branch "feature/moved".',
      'Rehearsal check passed on an isolated copy.',
      'Files: 1 kept, 2 added/changed, 0 lost.',
      'Affected teammates to check in with: Maya (1 commit), Noah (1 commit).',
      'If anything looks off, Keptwork saved a backup ref and supports `keptwork undo` (if nothing changed since).',
    ].join('\n'),
    steps: [
      {
        screenLabel: '1. Check',
        title: 'Check safety & remote status',
        command: 'keptwork',
        lines: [
          { text: '[OK] Safety check passed.', tone: 'ok' },
          { text: '[INFO] Inspecting whether commits appear on remote-tracking branches.', tone: 'accent' },
        ],
        explanation:
          'If git branch -r --contains reports the commit was pushed, Keptwork creates the new branch only and never rewinds the old one.',
      },
      {
        screenLabel: '2. Rehearse',
        title: 'Analyze who is affected on the moved branch',
        command: 'git rev-list BASE..TIP (grouped by author)',
        lines: [
          { text: '  1. [OK] wrong-branch -> new branch "feature/moved", rewind "main"', tone: 'ok' },
          { text: '     Affected authors: Maya (1 commit), Noah (1 commit)', tone: 'warn' },
          { text: '     2 commit(s) by 2 author(s) would move (as of last fetch).', tone: 'muted' },
        ],
        explanation:
          'affected.ts never says "nobody is affected" — it reports what is visible in the local repository as of the last fetch.',
      },
      {
        screenLabel: '3. Confirm',
        title: 'Confirm exact branch name',
        command: 'Confirm apply',
        lines: [
          { text: '  Step 1: git switch -c feature/moved', tone: 'plain' },
          { text: '  Step 2: Only if Step 1 succeeds (and not pushed): git update-ref refs/heads/main BASE TIP', tone: 'plain' },
        ],
        explanation:
          'Running step 2 after a failed step 1 would strand commits with no branch — Keptwork strictly gates step 2 on step 1 verification.',
        requiresBranchConfirm: 'feature/moved',
      },
      {
        screenLabel: '4. Done',
        title: 'Moved safely with atomic undo',
        command: 'Verified switch + expected-old-SHA ref update',
        lines: [
          { text: '[OK] Created and switched to branch "feature/moved" at 3c9d753.', tone: 'ok' },
          { text: '[OK] Moved "main" back to base commit 2ee3944.', tone: 'ok' },
          { text: 'Undo order: restore main -> switch main -> delete feature/moved.', tone: 'accent' },
        ],
        explanation:
          'Backup ref refs/keptwork/backup/ and the journal file preserve the exact old SHA for rollback.',
      },
    ],
  },
  {
    id: 'detached-head',
    label: 'Detached HEAD',
    shortDesc: 'Saves commits made while viewing a past checkpoint onto a real branch.',
    summaryMeta: 'Rescue Guide · F1',
    groupMessage: [
      'My local repo was in detached HEAD state, so I labeled the checkpoint onto a safety branch "keptwork/detached-save".',
      'No existing branches or teammate commits were overwritten.',
    ].join('\n'),
    steps: [
      {
        screenLabel: '1. Detect',
        title: 'Keptwork detects detached HEAD read-only',
        command: 'keptwork guide detached-head',
        lines: [
          { text: '[INFO] .git/HEAD points directly to a commit SHA instead of a branch.', tone: 'accent' },
          { text: '[OK] No files have been changed. Safe guide opened.', tone: 'ok' },
          { text: 'Avoid: do not switch branches or run git reset --hard before labeling.', tone: 'warn' },
        ],
        explanation:
          'When HEAD is detached, new commits have no branch tag. Switching away before creating a branch makes them hard to find.',
      },
      {
        screenLabel: '2. Inspect',
        title: 'Confirm where HEAD points right now',
        command: 'git status && git log -n 3 --oneline',
        lines: [
          { text: 'HEAD detached at 4b82e10', tone: 'warn' },
          { text: '4b82e10 (HEAD) Save slide deck timing tweaks', tone: 'accent' },
          { text: '2ee3944 (main) Add homepage layout', tone: 'plain' },
        ],
        explanation:
          'Verify your current commit and working edits are still intact before adding a branch name.',
      },
      {
        screenLabel: '3. Label',
        title: 'Attach a permanent safety branch',
        command: 'git switch -c keptwork/detached-save',
        lines: [
          { text: "Switched to a new branch 'keptwork/detached-save'", tone: 'ok' },
          { text: 'Your detached commits are now safely protected under a named branch.', tone: 'plain' },
        ],
        explanation:
          'Creating a branch at HEAD attaches a label immediately without altering any files or moving main.',
      },
      {
        screenLabel: '4. Compare',
        title: 'Compare back against main calmly',
        command: 'git diff --stat main...keptwork/detached-save',
        lines: [
          { text: ' slides.md | 18 ++++++++++++++----', tone: 'plain' },
          { text: ' 1 file changed, 14 insertions(+), 4 deletions(-)', tone: 'ok' },
        ],
        explanation:
          'Now that your checkpoint is safe on a branch, you can review the diff, switch back to main, or open a pull request.',
      },
    ],
  },
  {
    id: 'unfinished-merge',
    label: 'Unfinished merge',
    shortDesc: 'Protects edits first, then resolves or cleanly aborts a paused merge or rebase.',
    summaryMeta: 'Rescue Guide · F11',
    groupMessage: [
      'A merge paused with conflicts, so I saved a Keptwork snapshot first before resolving or aborting cleanly.',
      'No force-push or git clean was used.',
    ].join('\n'),
    steps: [
      {
        screenLabel: '1. Detect',
        title: 'Safety gate refuses to rewrite mid-merge',
        command: 'keptwork check --json',
        lines: [
          { text: '{ "ok": false, "reasons": ["Unfinished merge in progress (.git/MERGE_HEAD)."] }', tone: 'warn' },
          { text: '[INFO] Opening plain-English Unfinished Merge or Rebase Guide.', tone: 'accent' },
        ],
        explanation:
          'Keptwork detects MERGE_HEAD, REBASE_HEAD, CHERRY_PICK_HEAD, and BISECT_LOG read-only and refuses risky automatic edits.',
      },
      {
        screenLabel: '2. List',
        title: 'List every file paused with conflicts',
        command: 'git status --short',
        lines: [
          { text: 'UU src/nav.tsx', tone: 'warn' },
          { text: 'M  README.md', tone: 'plain' },
        ],
        explanation:
          'UU marks files edited on both branches. Never delete .git/MERGE_HEAD or run git clean -fd.',
      },
      {
        screenLabel: '3. Snapshot',
        title: 'Freeze a read-only backup first',
        command: 'keptwork save',
        lines: [
          { text: '[OK] Saved 14 file(s) to refs/keptwork/snap/2026-12-30...', tone: 'ok' },
          { text: 'Skipped .env.local (secret protection). Real .git/index unchanged.', tone: 'muted' },
        ],
        explanation:
          'Using a temporary index preserves your current edits without disturbing the active conflict state.',
      },
      {
        screenLabel: '4. Decide',
        title: 'Finish resolving or abort cleanly',
        command: 'git merge --abort  # or: git rebase --abort',
        lines: [
          { text: 'Option A: Open conflicted files, pick the right lines, and commit.', tone: 'plain' },
          { text: 'Option B: Abort back to before the merge started with zero data loss.', tone: 'ok' },
        ],
        explanation:
          'Because a snapshot already exists, either path lets you step back calmly if something looks wrong.',
      },
    ],
  },
  {
    id: 'team-conflict',
    label: 'Team conflict',
    shortDesc: 'Explains conflict markers so teammates combine work without silent overwrites.',
    summaryMeta: 'Rescue Guide · F7',
    groupMessage: [
      'Resolved the merge conflict in src/schedule.ts by keeping both teammates’ changes, removed all conflict markers, and re-ran tests.',
    ].join('\n'),
    steps: [
      {
        screenLabel: '1. Explain',
        title: 'A conflict protects both teammates',
        command: 'keptwork guide team-conflict',
        lines: [
          { text: 'Git did NOT delete your code.', tone: 'ok' },
          { text: 'It found two valid edits on the same lines and refused to guess who wins.', tone: 'plain' },
        ],
        explanation:
          'Conflicts are a safety feature. Avoid blindly choosing "accept ours" or "accept theirs" for a whole file.',
      },
      {
        screenLabel: '2. Markers',
        title: 'Read the three conflict marker lines',
        command: 'src/schedule.ts (conflict section)',
        lines: [
          { text: '<<<<<<< HEAD (your branch)', tone: 'accent' },
          { text: 'const maxSlots = 12;', tone: 'plain' },
          { text: '=======', tone: 'muted' },
          { text: 'const maxSlots = 16; // teammate update', tone: 'ok' },
          { text: '>>>>>>> feature/team-cap (incoming)', tone: 'warn' },
        ],
        explanation:
          'Top block is your current branch; bottom block is your teammate’s incoming branch.',
      },
      {
        screenLabel: '3. Combine',
        title: 'Keep the intent and delete the marker rows',
        command: 'Edited src/schedule.ts',
        lines: [
          { text: 'const maxSlots = 16; // agreed cap from team review', tone: 'ok' },
          { text: 'All three marker lines (<<<<<<<, =======, >>>>>>>) removed.', tone: 'plain' },
        ],
        explanation:
          'Combine both changes carefully whenever possible so neither teammate’s feature disappears silently.',
      },
      {
        screenLabel: '4. Verify',
        title: 'Check for stray markers and re-run tests',
        command: 'git diff --check && npm test',
        lines: [
          { text: '[OK] No leftover conflict markers found.', tone: 'ok' },
          { text: '[OK] All tests passing — ready to stage and commit.', tone: 'ok' },
        ],
        explanation:
          'Running git diff --check catches accidental leftover markers before anyone else pulls the commit.',
      },
    ],
  },
];

export type PlanComparison = {
  id: 'new-branch' | 'restore' | 'wrong-branch' | 'hard-reset';
  label: string;
  executable: boolean;
  recommended?: boolean;
  summary: string;
  kept: string[];
  changed: string[];
  lost: string[];
  applyCommand: string;
  undoCommand: string;
  pushedNote?: string;
  warning: string;
};

export const PLAN_COMPARISONS: PlanComparison[] = [
  {
    id: 'new-branch',
    label: 'New branch (F2)',
    executable: true,
    recommended: true,
    summary: 'Creates a fresh branch pointing at the lost commit without moving HEAD or any existing branch.',
    kept: ['README.md', 'src/index.ts'],
    changed: ['notes/login-fix.ts (added on new branch)'],
    lost: [],
    applyCommand: 'git update-ref refs/heads/<NAME> <SHA> 0000...0000',
    undoCommand: 'git update-ref -d refs/heads/<NAME> <SHA>',
    warning: 'Refused if the branch name already exists or fails git check-ref-format --branch.',
  },
  {
    id: 'restore',
    label: 'Restore branch (F9)',
    executable: true,
    summary: 'Fast-forwards the current branch back to the lost commit only when history has not diverged.',
    kept: ['README.md', 'src/index.ts'],
    changed: ['notes/login-fix.ts (restored onto main)'],
    lost: [],
    applyCommand: 'git merge --ff-only --no-overwrite-ignore <SHA>',
    undoCommand: 'ignored-file check, then git reset --keep <OLD>',
    warning: 'Undo preserves unstaged edits, unstages staged changes, and refuses if an ignored local file would be overwritten.',
  },
  {
    id: 'wrong-branch',
    label: 'Wrong branch (F10)',
    executable: true,
    summary: 'Creates and switches to a feature branch at TIP; rewinds OLD branch to BASE only if unpushed.',
    kept: ['README.md'],
    changed: ['feature-a.ts', 'feature-b.ts (moved to new branch)'],
    lost: [],
    applyCommand: 'git switch -c <NEW> && (if unpushed) git update-ref refs/heads/<OLD> <BASE> <TIP>',
    undoCommand: 'git update-ref refs/heads/<OLD> <TIP> <BASE> && git switch <OLD> && git update-ref -d refs/heads/<NEW> <TIP>',
    pushedNote: 'When pushed is true, Step 2 is skipped completely so teammate history on main is never rewritten.',
    warning: 'Never runs the ref update if git switch -c fails.',
  },
  {
    id: 'hard-reset',
    label: 'git reset --hard (Blocked)',
    executable: false,
    summary: 'Shown only for comparison so students understand why Keptwork refuses to run it.',
    kept: ['Committed files in target SHA'],
    changed: ['Moves HEAD and overwrites tracked working files'],
    lost: ['Uncommitted tracked edits', 'Staged index changes'],
    applyCommand: 'Blocked — never executed in product code',
    undoCommand: 'Uncommitted work is not recoverable through Git refs',
    warning: 'Disallowed across all Keptwork source files (spec section 2.4).',
  },
];

export type CoverageItem = {
  id: string;
  group: 'Foundation' | 'Section A' | 'Section B' | 'Section C' | 'Section D' | 'Section 6.9';
  title: string;
  file: string;
  status: 'Verified (Linux)' | 'Ready (CI pending)';
  detail: string;
};

export const COVERAGE_ITEMS: CoverageItem[] = [
  { id: 'A-F1', group: 'Foundation', title: 'TypeScript 5.9.3, Vitest, ESLint, MIT, README', file: 'package.json, eslint.config.js', status: 'Verified (Linux)', detail: 'ESLint enforces no exec/execSync and no shell: true.' },
  { id: 'A-F2', group: 'Foundation', title: 'GitHub Actions on Windows, macOS, Linux', file: '.github/workflows/ci.yml', status: 'Ready (CI pending)', detail: 'Workflow checks Git 2.32+, Node 22, typecheck, lint, test, build:cli.' },
  { id: 'A-F3', group: 'Foundation', title: 'Shared contract types', file: 'src/core/types.ts', status: 'Verified (Linux)', detail: 'Exports Commit, Candidate, Plan, Result, RescuedFile and supporting types.' },
  { id: 'A-F4', group: 'Foundation', title: 'Safe Git wrapper (no shell, strip GIT_*)', file: 'src/core/git.ts', status: 'Verified (Linux)', detail: 'Tested against planted hooks, fsmonitor, timeouts, and sandbox config isolation.' },
  { id: 'A-F5', group: 'Foundation', title: 'Throwaway fixture builders', file: 'test/fixtures/index.ts', status: 'Verified (Linux)', detail: 'Covers lost commit, deleted branch, staged blob, wrong branch, teammates, ignored file, hostile config, CRLF, and refusal repos.' },
  { id: 'A-F6', group: 'Foundation', title: 'End-to-end module contracts', file: 'src/{core,apply,rehearse,find,ui,cli}/', status: 'Verified (Linux)', detail: 'Full real implementations wired directly in place of stubs.' },
  { id: 'A-F7', group: 'Foundation', title: 'F1 Safety Gate (all refusals)', file: 'src/core/gate.ts', status: 'Verified (Linux)', detail: 'Refuses bare, worktree, core.worktree (reported once), submodules (including index-only 160000), LFS/filter= (including info/attributes), alternates, shallow, SHA-256, in-progress ops, escaping symlinks, and >500 MB.' },
  { id: 'A-F8', group: 'Foundation', title: 'Sandbox isolation & state fingerprint', file: 'src/core/sandbox.ts, fingerprint.ts', status: 'Verified (Linux)', detail: 'PID-safe cleanup, carries over only safe core.* keys, preserves reflog, ignores refs/keptwork/ in hash.' },
  { id: 'A1', group: 'Section A', title: 'apply.ts for new-branch', file: 'src/apply/apply.ts', status: 'Verified (Linux)', detail: 'Name clash exits 2; changed state exits 3; validates via check-ref-format --branch.' },
  { id: 'A2', group: 'Section A', title: 'Journal, backup refs & undo.ts', file: 'src/apply/journal.ts, undo.ts', status: 'Verified (Linux)', detail: 'Saves refs/keptwork/backup/<id>; detects pending interrupted applies on Screen 1 and undo; refuses undo when state changed or branch checked out.' },
  { id: 'A3', group: 'Section A', title: 'Hostile config, CRLF & ignored-file tests', file: 'test/core/section_a_hardening.test.ts', status: 'Verified (Linux)', detail: 'Verifies planted hooks never execute, CRLF round-trip works, and hostile names are escaped.' },
  { id: 'A4', group: 'Section A', title: 'Apply/undo for F9 restore & F10 wrong-branch', file: 'src/apply/apply.ts, undo.ts', status: 'Verified (Linux)', detail: 'Pushed wrong-branch creates new branch only; restore refuses colliding ignored files.' },
  { id: 'B1', group: 'Section B', title: 'Plan & rehearse new-branch', file: 'src/rehearse/plans.ts', status: 'Verified (Linux)', detail: 'Runs on isolated copy; never changes original repo; keeps new-branch recommended first.' },
  { id: 'B2', group: 'Section B', title: 'Reachability, hash, fsck & goal checks', file: 'src/rehearse/checks.ts', status: 'Verified (Linux)', detail: 'Reports failed plans cleanly; verifies oldBranch tip on wrong-branch rehearsals.' },
  { id: 'B3', group: 'Section B', title: 'Deleted-branch plan & kept/changed/lost diff', file: 'src/rehearse/plans.ts, checks.ts', status: 'Verified (Linux)', detail: 'Strictly offers new-branch only when history has diverged from HEAD.' },
  { id: 'B4', group: 'Section B', title: 'Who Is Affected (F7)', file: 'src/rehearse/affected.ts', status: 'Verified (Linux)', detail: 'Groups commits by author, flags reachable-elsewhere refs, shows last-fetch timestamp.' },
  { id: 'B5', group: 'Section B', title: 'Restore & wrong-branch rehearsals (F9/F10)', file: 'src/rehearse/plans.ts', status: 'Verified (Linux)', detail: 'Warns when staged edits would be unstaged on restore undo; skips rewind when pushed.' },
  { id: 'C1-C2', group: 'Section C', title: 'Guided 6-screen CLI flow', file: 'src/cli/flow.ts', status: 'Verified (Linux)', detail: 'Interrupted-apply warning, timeline pick prompt, Screen 5 diff summary, exact branch confirm.' },
  { id: 'C3', group: 'Section C', title: 'Demo & practice commands', file: 'src/cli/demo.ts, practice.ts', status: 'Verified (Linux)', detail: 'One command builds a throwaway broken repo and runs the flow end-to-end.' },
  { id: 'C4', group: 'Section C', title: 'Honest group message (F8)', file: 'src/cli/message.ts', status: 'Verified (Linux)', detail: 'Matches actual counts, rehearsal status, affected authors, and undo note.' },
  { id: 'C5', group: 'Section C', title: 'CLI binary packaging & symlink check', file: 'src/cli/main.ts, package.json', status: 'Verified (Linux)', detail: 'Resolves realpathSync(argv[1]) so npm link / npx bin symlinks execute reliably.' },
  { id: 'C6', group: 'Section C', title: 'Safety Net save (F11) & Guess First (F12)', file: 'src/cli/save.ts, practice.ts', status: 'Verified (Linux)', detail: 'Temp index leaves .git/index byte-identical; lists saved files and skipped secrets.' },
  { id: 'D1-D2', group: 'Section D', title: 'Commit discovery & rule-based ranking', file: 'src/find/commits.ts, rank.ts', status: 'Verified (Linux)', detail: 'Reflog first, then fsck unreachable; deterministic scoring with zero runtime AI.' },
  { id: 'D3', group: 'Section D', title: 'Plain-English timeline', file: 'src/find/timeline.ts', status: 'Verified (Linux)', detail: 'Translates reflog actions without Git jargon on the main action line.' },
  { id: 'D4', group: 'Section D', title: 'Staged File Rescue (F6) & full-text search', file: 'src/find/blobs.ts', status: 'Verified (Linux)', detail: 'Searches full non-binary blob text past 240 chars; saves only to a new/empty folder.' },
  { id: 'D5-D6', group: 'Section D', title: 'Terminal theme & escaped HTML report (F5)', file: 'src/ui/theme.ts, text.ts, report.ts', status: 'Verified (Linux)', detail: 'Readable without color; strips ANSI/control chars; escapes hostile repo names with strict CSP.' },
  { id: 'D7', group: 'Section D', title: 'Standalone recorded replay page', file: 'site/index.html', status: 'Verified (Linux)', detail: 'Static zero-dependency HTML clearly labelled recorded; works offline in a private window.' },
  { id: '6.9-1', group: 'Section 6.9', title: 'merge --ff-only --no-overwrite-ignore', file: 'test/apply/apply.test.ts', status: 'Verified (Linux)', detail: 'Refuses overwriting ignored local file and preserves its content.' },
  { id: '6.9-2', group: 'Section 6.9', title: 'reset --keep ignored-file check & warning', file: 'test/core/section_a_hardening.test.ts', status: 'Verified (Linux)', detail: 'Checks for ignored-file collisions before undo and notes staging behavior.' },
  { id: '6.9-3', group: 'Section 6.9', title: 'update-ref with expected old SHA', file: 'test/core/section_a_hardening.test.ts', status: 'Verified (Linux)', detail: 'Refuses moving a ref when the expected old SHA does not match.' },
  { id: '6.9-4', group: 'Section 6.9', title: 'Staged file blob found after reset --hard', file: 'test/find/find.test.ts', status: 'Verified (Linux)', detail: 'Recovers staged content without filename into a new empty folder.' },
  { id: '6.9-5', group: 'Section 6.9', title: 'Snapshot with temporary index', file: 'test/cli/cli.test.ts', status: 'Verified (Linux)', detail: 'Real .git/index stays byte-identical; .env*, *.pem, and *.key skipped.' },
];

export const SAFETY_RULES = [
  'Runs system Git with an argument array only — never through a shell string.',
  'Strips every inherited GIT_* variable and disables hooks, fsmonitor, and merge.autostash.',
  'Never copies original .git/config or .git/hooks/ into isolated sandbox copies.',
  'Never executes reset --hard, clean, push, gc, prune, stash pop/drop, or --force in product code.',
  'Writes backup refs under refs/keptwork/backup/ and a journal before any apply.',
  'Contains no AI, LLM, server, user account, database, or telemetry at runtime.',
];

export const KNOWN_LIMITS = [
  'Files that were never staged or committed cannot be recovered.',
  'Rescued staged files do not keep their original filenames.',
  'Git can delete old unreachable objects; Keptwork reports what is found or not found.',
  'Unsupported repo layouts are refused with explicit reasons rather than guessed.',
  'Teammate impact data is only as fresh as your last local git fetch.',
  'Windows and macOS CI, student trials (6–8 people), and video recording are still pending.',
];

export const CLI_COMMANDS: Array<{ command: string; description: string }> = [
  { command: 'keptwork', description: 'Guided 6-screen flow (writes only temp files until you confirm)' },
  { command: 'keptwork ui [--port N]', description: 'Launches the local 127.0.0.1 web UI for a real repository (confirm required to write)' },
  { command: 'keptwork check [--json]', description: 'Runs the read-only F1 safety gate and detects active rescue guides' },
  { command: 'keptwork guide [topic] [--json]', description: 'Plain-English help for detached-head, unfinished-merge, or team-conflict' },
  { command: 'keptwork apply <plan-id> [--json]', description: 'Applies a rehearsed plan after fingerprint and safety checks' },
  { command: 'keptwork undo [--json]', description: 'Reverses the last apply if nothing changed since' },
  { command: 'keptwork save [--json]', description: 'Saves a snapshot ref via temp index; skips .env*, *.pem, *.key' },
  { command: 'keptwork snaps [--json]', description: 'Lists saved safety snapshots newest-first with file counts' },
  { command: 'keptwork restore <ref> <outDir>', description: 'Exports a saved snapshot into a brand-new or empty folder' },
  { command: 'keptwork demo', description: 'Builds a broken repo in a temp folder and runs the full walkthrough' },
  { command: 'keptwork practice', description: 'Interactive throwaway practice repo with Guess First (F12)' },
];
