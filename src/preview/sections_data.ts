export type PlaygroundScenarioId = 'reset-commit' | 'deleted-branch' | 'wiped-draft';

export type PlaygroundFileItem = {
  path: string;
  state: 'saved' | 'changed' | 'missing' | 'rescued' | 'new';
  plainNote: string;
  techNote: string;
};

export type PlaygroundBranchItem = {
  name: string;
  target: string;
  status: 'active' | 'safe' | 'deleted' | 'backup';
  note: string;
};

export type PlaygroundStepState = {
  headline: string;
  plainSummary: string;
  techCommand: string;
  files: PlaygroundFileItem[];
  branches: PlaygroundBranchItem[];
  warning?: string;
};

export type PlaygroundScenario = {
  id: PlaygroundScenarioId;
  tabLabel: string;
  shortTitle: string;
  setupText: string;
  brokenText: string;
  safePlanTitle: string;
  safePlanPlain: string;
  safePlanTech: string;
  unsafeTitle: string;
  unsafePlain: string;
  unsafeTech: string;
  unsafeLossNote: string;
  states: {
    healthy: PlaygroundStepState;
    broken: PlaygroundStepState;
    checked: PlaygroundStepState;
    applied: PlaygroundStepState;
    undone: PlaygroundStepState;
  };
};

export const PLAYGROUND_SCENARIOS: PlaygroundScenario[] = [
  {
    id: 'reset-commit',
    tabLabel: 'Erased commit',
    shortTitle: 'Oops: erased a saved milestone',
    setupText: 'Your project has two saved snapshots on the main line, including your finished login page.',
    brokenText: 'You wanted to undo a tiny typo, ran an undo command too far back, and the login page vanished from your folder.',
    safePlanTitle: 'Put the missing snapshot on a brand-new branch',
    safePlanPlain: 'Creates a safe side copy with your login page intact. Your current main folder stays untouched, so teammates are unaffected.',
    safePlanTech: 'git branch rescue/login-page 0100ce2  (backup ref recorded before write)',
    unsafeTitle: 'Force-reset main back (blocked)',
    unsafePlain: 'Overwrites your folder and erases any edits you have not saved yet. Keptwork shows this warning and refuses to run it.',
    unsafeTech: 'git reset --hard 0100ce2',
    unsafeLossNote: 'Would permanently wipe unsaved edits in notes.txt and risk confusing teammates who pulled main.',
    states: {
      healthy: {
        headline: 'Healthy project',
        plainSummary: 'Everything is saved and visible in your project folder.',
        techCommand: 'git status && git log --oneline -n 2',
        files: [
          { path: 'index.html', state: 'saved', plainNote: 'Homepage is safe', techNote: 'tracked at 4a12bc9' },
          { path: 'login.ts', state: 'saved', plainNote: 'Finished login page', techNote: 'committed in 0100ce2' },
          { path: 'notes.txt', state: 'changed', plainNote: 'Draft edits you just typed', techNote: 'unstaged working edit' },
        ],
        branches: [
          { name: 'main', target: '0100ce2', status: 'active', note: 'Points to your login page' },
        ],
      },
      broken: {
        headline: 'Oh no — login.ts vanished',
        plainSummary: 'The project stepped backwards. Your folder no longer shows login.ts, even though the old snapshot is still hiding in Git history.',
        techCommand: 'git reset --hard 4a12bc9  # mistake simulated in sandbox',
        files: [
          { path: 'index.html', state: 'saved', plainNote: 'Still in folder', techNote: 'HEAD at 4a12bc9' },
          { path: 'login.ts', state: 'missing', plainNote: 'Disappeared from folder', techNote: 'unreachable commit 0100ce2' },
          { path: 'notes.txt', state: 'missing', plainNote: 'Draft edits wiped if never saved', techNote: 'untracked/unstaged lost' },
        ],
        branches: [
          { name: 'main', target: '4a12bc9', status: 'active', note: 'Stepped back 1 save' },
        ],
        warning: 'Files that were never saved into a snapshot cannot be rebuilt from history — Keptwork tells you that honestly.',
      },
      checked: {
        headline: 'Safe dry-run finished',
        plainSummary: 'Keptwork searched hidden history, found your login page snapshot, and tested the fix on a disposable copy first. Your real folder has not changed yet.',
        techCommand: 'keptwork  # scans reflog + rehearse in temp worktree',
        files: [
          { path: 'index.html', state: 'saved', plainNote: 'Kept unchanged', techNote: 'kept on main (4a12bc9)' },
          { path: 'login.ts', state: 'rescued', plainNote: 'Found inside hidden snapshot', techNote: 'blob matched in 0100ce2' },
        ],
        branches: [
          { name: 'main', target: '4a12bc9', status: 'active', note: 'Stays safe and untouched' },
          { name: 'rescue/login-page', target: '0100ce2', status: 'safe', note: 'Previewed on disposable copy' },
        ],
      },
      applied: {
        headline: 'Fixed safely — and undo is ready',
        plainSummary: 'A brand-new side branch now holds your login page. Keptwork saved a backup bookmark before writing, so you can reverse this in one step.',
        techCommand: 'keptwork apply plan-new-0100ce2',
        files: [
          { path: 'index.html', state: 'saved', plainNote: 'Kept unchanged', techNote: 'main still at 4a12bc9' },
          { path: 'login.ts', state: 'rescued', plainNote: 'Back on rescue/login-page', techNote: 'reachable via rescue/login-page' },
        ],
        branches: [
          { name: 'main', target: '4a12bc9', status: 'active', note: 'Unchanged (zero teammate surprise)' },
          { name: 'rescue/login-page', target: '0100ce2', status: 'safe', note: 'Created safely' },
          { name: 'keptwork-backup/001', target: '4a12bc9', status: 'backup', note: 'Safety bookmark for undo' },
        ],
      },
      undone: {
        headline: 'Undone cleanly',
        plainSummary: 'Because nothing changed after the fix, Keptwork removed the new branch and put everything right back where it started.',
        techCommand: 'keptwork undo',
        files: [
          { path: 'index.html', state: 'saved', plainNote: 'Back to starting state', techNote: 'HEAD at 4a12bc9' },
          { path: 'login.ts', state: 'missing', plainNote: 'Still safely sitting in hidden history', techNote: 'unreachable commit 0100ce2' },
        ],
        branches: [
          { name: 'main', target: '4a12bc9', status: 'active', note: 'Exact state before apply' },
        ],
      },
    },
  },
  {
    id: 'deleted-branch',
    tabLabel: 'Deleted branch',
    shortTitle: 'Oops: deleted a teammate branch',
    setupText: 'Your teammate Sam built the presentation slides on a separate branch before merging.',
    brokenText: 'Someone cleaned up old branches and accidentally deleted Sam’s branch before it was merged.',
    safePlanTitle: 'Bring back Sam’s branch under its own name',
    safePlanPlain: 'Re-creates the missing branch pointing to Sam’s last saved snapshot without altering main or anyone else’s code.',
    safePlanTech: 'git branch rescue/sam-slides 8d3f221  (verified against last fetch)',
    unsafeTitle: 'Force-reset main to Sam’s snapshot (blocked)',
    unsafePlain: 'Replaces everyone’s finished main branch with just Sam’s side copy, breaking teammate work that happened since.',
    unsafeTech: 'git reset --hard 8d3f221',
    unsafeLossNote: 'Would hide 2 newer commits on main authored by Priya and Jordan.',
    states: {
      healthy: {
        headline: 'Healthy team project',
        plainSummary: 'Main has the latest app code, and Sam’s slide deck lives safely on a separate branch.',
        techCommand: 'git branch -v',
        files: [
          { path: 'app.ts', state: 'saved', plainNote: 'Shared team code on main', techNote: 'main at 9b0e440' },
          { path: 'slides.md', state: 'saved', plainNote: 'Sam’s presentation deck', techNote: 'sam-slides at 8d3f221' },
        ],
        branches: [
          { name: 'main', target: '9b0e440', status: 'active', note: 'Priya & Jordan’s latest saves' },
          { name: 'sam-slides', target: '8d3f221', status: 'safe', note: 'Sam’s unmerged slides' },
        ],
      },
      broken: {
        headline: 'Oh no — sam-slides is gone',
        plainSummary: 'Deleting the branch removed its name tag. Sam’s files vanished from the branch list, though the snapshot is still hiding locally.',
        techCommand: 'git branch -D sam-slides  # mistake simulated in sandbox',
        files: [
          { path: 'app.ts', state: 'saved', plainNote: 'Safe on main', techNote: 'main at 9b0e440' },
          { path: 'slides.md', state: 'missing', plainNote: 'No branch points here anymore', techNote: 'dangling commit 8d3f221' },
        ],
        branches: [
          { name: 'main', target: '9b0e440', status: 'active', note: 'Unmerged work is invisible' },
          { name: 'sam-slides', target: 'deleted', status: 'deleted', note: 'Name tag deleted' },
        ],
      },
      checked: {
        headline: 'Teammate check complete',
        plainSummary: 'Keptwork noticed main kept moving forward (Priya and Jordan saved newer work), so it recommends strictly restoring a separate branch instead of touching main.',
        techCommand: 'keptwork  # checks divergence + affected authors as of last fetch',
        files: [
          { path: 'app.ts', state: 'saved', plainNote: 'Priya & Jordan’s work stays safe', techNote: 'main stays at 9b0e440' },
          { path: 'slides.md', state: 'rescued', plainNote: 'Recovered from hidden save', techNote: 'commit 8d3f221 found' },
        ],
        branches: [
          { name: 'main', target: '9b0e440', status: 'active', note: 'Untouched (0 teammate commits lost)' },
          { name: 'rescue/sam-slides', target: '8d3f221', status: 'safe', note: 'Recommended in rehearsal' },
        ],
      },
      applied: {
        headline: 'Sam’s branch is back',
        plainSummary: 'Both main and Sam’s slides exist side by side again. A ready-to-paste group chat message helps you tell the team what happened.',
        techCommand: 'keptwork apply plan-new-8d3f221',
        files: [
          { path: 'app.ts', state: 'saved', plainNote: 'Kept safe on main', techNote: 'main at 9b0e440' },
          { path: 'slides.md', state: 'rescued', plainNote: 'Restored on rescue/sam-slides', techNote: '8d3f221 reachable again' },
        ],
        branches: [
          { name: 'main', target: '9b0e440', status: 'active', note: 'Untouched' },
          { name: 'rescue/sam-slides', target: '8d3f221', status: 'safe', note: 'Restored safely' },
          { name: 'keptwork-backup/002', target: '9b0e440', status: 'backup', note: 'Safety bookmark for undo' },
        ],
      },
      undone: {
        headline: 'Undone cleanly',
        plainSummary: 'The newly created rescue branch was removed, returning the repo to the exact state right before applying.',
        techCommand: 'keptwork undo',
        files: [
          { path: 'app.ts', state: 'saved', plainNote: 'Safe on main', techNote: 'main at 9b0e440' },
          { path: 'slides.md', state: 'missing', plainNote: 'Still in hidden history', techNote: 'dangling commit 8d3f221' },
        ],
        branches: [
          { name: 'main', target: '9b0e440', status: 'active', note: 'Exact state before apply' },
        ],
      },
    },
  },
  {
    id: 'wiped-draft',
    tabLabel: 'Wiped draft file',
    shortTitle: 'Oops: lost a file added before committing',
    setupText: 'You wrote a long essay draft and added it to the waiting area, then forgot to create a permanent snapshot.',
    brokenText: 'A cleanup command wiped your waiting area. Because you never saved a milestone, normal history search shows nothing.',
    safePlanTitle: 'Copy the rescued file into a brand-new folder',
    safePlanPlain: 'Exports the hidden file text into a separate rescued folder so you never accidentally overwrite anything in your project.',
    safePlanTech: 'keptwork rescues loose blob c7e19aa -> .keptwork-rescued/c7e19aa',
    unsafeTitle: 'Force-overwrite project files (blocked)',
    unsafePlain: 'Pasting recovered blobs directly over your existing files could clobber newer versions you edited later.',
    unsafeTech: 'git checkout -- . (never used on rescue)',
    unsafeLossNote: 'Overwriting working files directly risks destroying newer edits that have no backup.',
    states: {
      healthy: {
        headline: 'Draft queued, not yet committed',
        plainSummary: 'Your essay draft was placed in Git’s waiting area (staged), which silently stored a hidden copy of its contents.',
        techCommand: 'git add essay-draft.md  # staged, never committed',
        files: [
          { path: 'README.md', state: 'saved', plainNote: 'Committed safely', techNote: 'HEAD at 12aa900' },
          { path: 'essay-draft.md', state: 'changed', plainNote: 'Staged once — never committed', techNote: 'blob c7e19aa in index' },
        ],
        branches: [
          { name: 'main', target: '12aa900', status: 'active', note: 'Does not contain essay-draft.md yet' },
        ],
      },
      broken: {
        headline: 'Oh no — essay-draft.md disappeared',
        plainSummary: 'The waiting area was cleared and the file vanished from disk. Normal history lists cannot see it because no snapshot was ever made.',
        techCommand: 'git reset --hard HEAD  # mistake simulated in sandbox',
        files: [
          { path: 'README.md', state: 'saved', plainNote: 'Still safe', techNote: 'HEAD at 12aa900' },
          { path: 'essay-draft.md', state: 'missing', plainNote: 'Vanished from folder & history list', techNote: 'dangling blob c7e19aa' },
        ],
        branches: [
          { name: 'main', target: '12aa900', status: 'active', note: 'History looks empty' },
        ],
        warning: 'If a file was never added to the waiting area OR committed, no tool (not even Keptwork) can recover it.',
      },
      checked: {
        headline: 'Hidden text found by keyword',
        plainSummary: 'Keptwork dug into Git’s hidden file locker, skipped raw images, and matched your phrase across the entire text — even past the short preview line.',
        techCommand: 'keptwork  # Option 3: search unreachable blobs in sandbox',
        files: [
          { path: 'README.md', state: 'saved', plainNote: 'Untouched', techNote: 'HEAD at 12aa900' },
          { path: 'essay-draft.md', state: 'rescued', plainNote: 'Matched hidden text: "Final Draft"', techNote: 'blob c7e19aa (1.8 KB, text)' },
        ],
        branches: [
          { name: 'main', target: '12aa900', status: 'active', note: 'No branch changes needed' },
        ],
      },
      applied: {
        headline: 'Saved safely into a separate folder',
        plainSummary: 'Keptwork wrote your recovered draft into a dedicated rescued folder so you can read it and decide what to keep.',
        techCommand: 'saveRescuedBlob(sandbox, "c7e19aa") -> .keptwork-rescued/c7e19aa',
        files: [
          { path: 'README.md', state: 'saved', plainNote: 'Untouched', techNote: 'HEAD at 12aa900' },
          { path: '.keptwork-rescued/c7e19aa', state: 'new', plainNote: 'Your recovered draft is safe here', techNote: 'copied outside working files' },
        ],
        branches: [
          { name: 'main', target: '12aa900', status: 'active', note: 'Untouched' },
        ],
      },
      undone: {
        headline: 'No repo changes to undo',
        plainSummary: 'Because the draft was copied into a separate folder without changing any branch, simply delete the rescued copy whenever you are done with it.',
        techCommand: 'rm -r .keptwork-rescued/c7e19aa  (branches were never modified)',
        files: [
          { path: 'README.md', state: 'saved', plainNote: 'Untouched', techNote: 'HEAD at 12aa900' },
          { path: 'essay-draft.md', state: 'missing', plainNote: 'Original remains untouched in hidden locker', techNote: 'dangling blob c7e19aa' },
        ],
        branches: [
          { name: 'main', target: '12aa900', status: 'active', note: 'Unchanged' },
        ],
      },
    },
  },
];

export type VsAiRow = {
  topic: string;
  aiChat: string;
  keptwork: string;
  whyItMatters: string;
};

export const VS_AI_ROWS: VsAiRow[] = [
  {
    topic: 'Sees your real project',
    aiChat: 'Guesses from whatever snippet you paste in chat.',
    keptwork: 'Reads your actual local folder and hidden history directly.',
    whyItMatters: 'One missing detail can turn a pasted fix into lost work.',
  },
  {
    topic: 'Tests before changing files',
    aiChat: 'Gives you a command to run blindly on your real files.',
    keptwork: 'Rehearses every option on a disposable copy first.',
    whyItMatters: 'You see kept, changed, and lost files before anything writes.',
  },
  {
    topic: 'Blocks risky shortcuts',
    aiChat: 'Often suggests force-reset commands when you panic.',
    keptwork: 'Hard-blocks destructive force-reset commands in code.',
    whyItMatters: 'Cannot accidentally erase unsaved work or teammate commits.',
  },
  {
    topic: 'Repeatable & undoable',
    aiChat: 'Answers can change every time you re-prompt.',
    keptwork: 'Same input gives the same plan, with a verified 1-step undo.',
    whyItMatters: 'If files change between preview and apply, it stops automatically.',
  },
  {
    topic: 'Privacy, cost & offline',
    aiChat: 'Uploads code to a server; needs internet and often a quota.',
    keptwork: 'Runs 100% offline on your laptop with zero accounts or keys.',
    whyItMatters: 'Safe for class assignments, private repos, and exam Wi-Fi.',
  },
  {
    topic: 'Teaches Git concepts',
    aiChat: 'Fixes the symptom so fast you copy-paste without learning.',
    keptwork: 'Explains the plan in plain English and offers Guess First practice.',
    whyItMatters: 'Next time something breaks, you actually understand why.',
  },
];

export const JUDGE_PITCH_LINE =
  'AI is great for explaining a concept — Keptwork is the seatbelt that tests the fix on a copy of your real repo, blocks destructive commands, works offline, and lets you undo in one step.';

export type SampleReportCard = {
  planNum: number;
  title: string;
  recommended: boolean;
  goalMet: boolean;
  branch: string;
  target: string;
  planId: string;
  kept: string[];
  changed: string[];
  lost: string[];
  affected: Array<{
    author: string;
    commits: Array<{ sha: string; subject: string; time: string; pushed: boolean }>;
  }>;
  warnings: string[];
  diffs?: Array<{
    path: string;
    status: 'added' | 'modified' | 'deleted';
    added: number;
    removed: number;
    header: string;
    lines: Array<{ oldLine: number | null; newLine: number | null; kind: 'ctx' | 'add' | 'del'; text: string }>;
  }>;
};

export const NORMAL_REPORT_CARDS: SampleReportCard[] = [
  {
    planNum: 1,
    title: 'Create a new branch at the lost commit',
    recommended: true,
    goalMet: true,
    branch: 'rescue/login-page',
    target: '0100ce2',
    planId: 'plan-new-0100ce2',
    kept: ['index.html', 'README.md'],
    changed: ['login.ts (restored)'],
    lost: [],
    affected: [],
    warnings: ['Teammate impact is based on your local copy as of the last fetch.'],
    diffs: [
      {
        path: 'login.ts',
        status: 'added',
        added: 4,
        removed: 0,
        header: '@@ -0,0 +1,4 @@',
        lines: [
          { oldLine: null, newLine: 1, kind: 'add', text: 'export function renderLogin() {' },
          { oldLine: null, newLine: 2, kind: 'add', text: '  return { status: "ready", offlineOnly: true };' },
          { oldLine: null, newLine: 3, kind: 'add', text: '}' },
          { oldLine: null, newLine: 4, kind: 'add', text: '// Restored safely onto rescue/login-page' },
        ],
      },
    ],
  },
  {
    planNum: 2,
    title: 'Move current branch forward to the lost commit',
    recommended: false,
    goalMet: true,
    branch: 'main',
    target: '0100ce2',
    planId: 'plan-restore-0100ce2',
    kept: ['index.html', 'README.md'],
    changed: ['login.ts (restored on main)'],
    lost: [],
    affected: [
      {
        author: 'Priya Chen',
        commits: [
          { sha: '9b0e440', subject: 'Update nav spacing', time: '2026-12-28 14:20', pushed: true },
        ],
      },
    ],
    warnings: ['Moving main directly affects history already pushed by Priya Chen.'],
    diffs: [
      {
        path: 'login.ts',
        status: 'modified',
        added: 2,
        removed: 1,
        header: '@@ -1,3 +1,4 @@',
        lines: [
          { oldLine: 1, newLine: 1, kind: 'ctx', text: 'export function renderLogin() {' },
          { oldLine: 2, newLine: null, kind: 'del', text: '  return { status: "draft" };' },
          { oldLine: null, newLine: 2, kind: 'add', text: '  return { status: "ready", offlineOnly: true };' },
          { oldLine: null, newLine: 3, kind: 'add', text: '  // Restored onto main (fast-forward only)' },
          { oldLine: 3, newLine: 4, kind: 'ctx', text: '}' },
        ],
      },
    ],
  },
];

export const HOSTILE_REPORT_CARDS: SampleReportCard[] = [
  {
    planNum: 1,
    title: 'Create a new branch at the lost commit',
    recommended: true,
    goalMet: true,
    branch: 'rescue/odd-name',
    target: 'e5a1004',
    planId: 'plan-new-e5a1004',
    kept: ['src/index.ts'],
    changed: ['notes/<img src=x onerror=alert(1)>.txt'],
    lost: [],
    affected: [
      {
        author: 'Alex <script>alert("xss")</script>',
        commits: [
          {
            sha: 'e5a1004',
            subject: 'Fix bug <b>bold</b> & "quotes" <script>window.pwned=true</script>',
            time: '2026-12-29 09:15',
            pushed: false,
          },
        ],
      },
    ],
    warnings: [
      'Hostile tags like <script> and <img onerror=...> are printed as harmless plain text, never executed.',
    ],
    diffs: [
      {
        path: 'notes/<img src=x onerror=alert(1)>.txt',
        status: 'added',
        added: 2,
        removed: 0,
        header: '@@ -0,0 +1,2 @@',
        lines: [
          { oldLine: null, newLine: 1, kind: 'add', text: '<script>window.pwned = true</script>' },
          { oldLine: null, newLine: 2, kind: 'add', text: 'Escaped safely as plain text inside offline HTML report.' },
        ],
      },
    ],
  },
];

export type GlossaryCategory = 'Basics' | 'Recovery' | 'Safety';

export type GlossaryEntry = {
  term: string;
  category: GlossaryCategory;
  plainMeaning: string;
  analogy: string;
  keptworkConnection: string;
  techExample?: string;
};

export const GLOSSARY_TERMS: GlossaryEntry[] = [
  {
    term: 'Commit',
    category: 'Basics',
    plainMeaning: 'A saved checkpoint of your project files at a specific moment in time.',
    analogy: 'Like hitting Save As in a video game before trying a risky boss fight.',
    keptworkConnection: 'Keptwork searches for missing checkpoints and checks which files each one restores.',
    techExample: 'git commit -m "Add login page"',
  },
  {
    term: 'Branch',
    category: 'Basics',
    plainMeaning: 'A named timeline tag pointing to your latest checkpoint.',
    analogy: 'Like a labeled notebook tab so two teammates can draft changes without overwriting each other.',
    keptworkConnection: 'Most Keptwork fixes create a new rescue branch so main stays safe.',
    techExample: 'git branch rescue/login-page 0100ce2',
  },
  {
    term: 'HEAD',
    category: 'Basics',
    plainMeaning: 'A pointer showing which branch or checkpoint you are currently looking at.',
    analogy: 'Like the "You are here" pin on a mall map.',
    keptworkConnection: 'Keptwork checks where HEAD points before and after applying a fix.',
    techExample: 'git rev-parse HEAD',
  },
  {
    term: 'Staging (git add)',
    category: 'Basics',
    plainMeaning: 'The waiting tray for files you plan to include in your next checkpoint.',
    analogy: 'Putting groceries on the checkout belt before paying.',
    keptworkConnection: 'If you staged a file once before losing it, Keptwork can still rescue its text.',
    techExample: 'git add essay-draft.md',
  },
  {
    term: 'Reflog',
    category: 'Recovery',
    plainMeaning: 'A private diary on your computer listing where your branches recently pointed.',
    analogy: 'Your browser history, but for project checkpoints.',
    keptworkConnection: 'Keptwork reads this diary to spot vanished commits and deleted branches.',
    techExample: 'git reflog --all',
  },
  {
    term: 'Unreachable object',
    category: 'Recovery',
    plainMeaning: 'An old checkpoint or draft file still stored inside Git even though no branch points to it.',
    analogy: 'A photo sitting in the recycling bin that has not been emptied yet.',
    keptworkConnection: 'Keptwork rescues both unreachable commits and staged draft blobs.',
    techExample: 'git fsck --unreachable --no-reflogs',
  },
  {
    term: 'Fast-forward',
    category: 'Recovery',
    plainMeaning: 'Moving a branch forward in a straight line without rewriting or erasing any history.',
    analogy: 'Catching up a bookmark to a later chapter in the same book.',
    keptworkConnection: 'Keptwork only allows moving your current branch when it is a clean fast-forward.',
    techExample: 'git merge --ff-only 0100ce2',
  },
  {
    term: 'Last fetch',
    category: 'Recovery',
    plainMeaning: 'The last time your laptop downloaded updates from your team’s shared repository.',
    analogy: 'The timestamp on a downloaded email inbox when you go offline.',
    keptworkConnection: 'Keptwork always adds "as of last fetch" when telling you who a fix might affect.',
    techExample: 'git log origin/main..HEAD',
  },
  {
    term: 'git reset --hard',
    category: 'Safety',
    plainMeaning: 'A forceful rewind command that deletes unsaved edits and moves your branch backwards.',
    analogy: 'Shredding the scratch pad on your desk to go back to yesterday’s page.',
    keptworkConnection: 'Keptwork shows what it would destroy, then hard-blocks it from ever running.',
    techExample: 'git reset --hard <sha> (blocked by spec 2.4)',
  },
  {
    term: 'Sandbox copy',
    category: 'Safety',
    plainMeaning: 'A temporary throwaway copy of your project used to test-drive a fix safely.',
    analogy: 'Trying a haircut filter before picking up the scissors.',
    keptworkConnection: 'Every rehearsal runs inside an isolated temp copy, never in your real folder.',
    techExample: 'git worktree add --detach <tmp>',
  },
  {
    term: 'Fingerprint',
    category: 'Safety',
    plainMeaning: 'A summary snapshot of your branches, staged area, and file status taken during rehearsal.',
    analogy: 'A wax seal that breaks if anyone edits the envelope before you open it.',
    keptworkConnection: 'If your folder changed after previewing, apply stops with exit code 3 instead of guessing.',
    techExample: 'SHA-256 of refs + status + index',
  },
  {
    term: 'Backup ref',
    category: 'Safety',
    plainMeaning: 'A hidden bookmark Keptwork saves right before changing a branch.',
    analogy: 'Dropping a bread-crumb trail so you can walk straight back home.',
    keptworkConnection: 'Powers the one-step keptwork undo command when the repo has not moved since.',
    techExample: 'refs/keptwork-backup/<id>',
  },
];
