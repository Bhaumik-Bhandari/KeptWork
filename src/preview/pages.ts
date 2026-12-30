export type PageId =
  | 'home'
  | 'live'
  | 'playground'
  | 'vs-ai'
  | 'report'
  | 'glossary'
  | 'features'
  | 'walkthrough'
  | 'plans'
  | 'coverage';

export type NavGroup = 'Start' | 'Recover & Learn' | 'Verify';

export type PageMeta = {
  id: PageId;
  hash: string;
  navLabel: string;
  group: NavGroup;
  title: string;
  description: string;
  summary: string;
};

export const NAV_GROUPS: NavGroup[] = ['Start', 'Recover & Learn', 'Verify'];

export const PAGES: PageMeta[] = [
  {
    id: 'home',
    hash: '#/',
    navLabel: 'Overview',
    group: 'Start',
    title: 'An undo button and safety preview for student coding projects',
    description:
      'When files vanish or a branch disappears, Keptwork finds what is still recoverable, tests each fix on a throwaway copy first, shows who it affects, and lets you undo in one step.',
    summary: 'Quick overview and links to every section.',
  },
  {
    id: 'live',
    hash: '#/live',
    navLabel: 'Live Repo',
    group: 'Start',
    title: 'Live Repo Bridge & Rescue Guides',
    description:
      'Connect directly to a real laptop repository via `keptwork ui`, inspect collapsible diffs, save snapshots, and follow plain-English rescue guides for detached HEAD or merges.',
    summary: 'Connect via keptwork ui (127.0.0.1) plus detached HEAD & merge guides.',
  },
  {
    id: 'playground',
    hash: '#/playground',
    navLabel: 'Playground',
    group: 'Start',
    title: 'Try Breaking and Fixing a Fake Project',
    description:
      'Pick a common mistake below, break the fake folder, watch Keptwork test the fix safely, apply it, and undo it cleanly.',
    summary: 'Break a fake folder, test a safe fix, block risky shortcuts, and undo.',
  },
  {
    id: 'vs-ai',
    hash: '#/vs-ai',
    navLabel: 'Why Not AI',
    group: 'Start',
    title: 'Why Not Just Ask AI?',
    description:
      'AI chatbots are great for explaining ideas. Here is why a repeatable, offline safety tool matters when real team code is on the line.',
    summary: 'Honest comparison and a one-line pitch for judges.',
  },
  {
    id: 'report',
    hash: '#/report',
    navLabel: 'Report Preview',
    group: 'Recover & Learn',
    title: 'Preview the Offline HTML Report',
    description:
      'Keptwork saves a single self-contained report file you can open in any browser without internet. Switch themes, expand line-by-line diffs, or test how hostile commit text is escaped.',
    summary: 'Light/dark report preview, collapsible diffs, and hostile text safety test.',
  },
  {
    id: 'glossary',
    hash: '#/glossary',
    navLabel: 'Git Glossary',
    group: 'Recover & Learn',
    title: 'Plain-English Git Glossary',
    description:
      'New to Git? Search or filter any word from this preview to read a simple everyday analogy.',
    summary: 'Everyday analogies for 12 common Git and safety terms.',
  },
  {
    id: 'features',
    hash: '#/features',
    navLabel: 'Features',
    group: 'Recover & Learn',
    title: 'Every Feature Explained and Working',
    description:
      'Select any feature from F1 through F12 to see what it does, why it matters, and a recorded working example.',
    summary: 'Interactive guide covering all 12 Keptwork features.',
  },
  {
    id: 'walkthrough',
    hash: '#/walkthrough',
    navLabel: 'Walkthrough',
    group: 'Recover & Learn',
    title: 'Recorded CLI Walkthrough',
    description:
      'Step through seven recovery scenarios screen by screen, including detached HEAD, unfinished merges, and team conflicts.',
    summary: 'Step-by-step replay of all 7 terminal recovery scenarios.',
  },
  {
    id: 'plans',
    hash: '#/plans',
    navLabel: 'Compare Plans',
    group: 'Verify',
    title: 'Compare Recovery Plans',
    description:
      'Every plan runs on an isolated copy before you decide. Turn on “Show Git commands” to inspect the exact apply and undo commands.',
    summary: 'Compare safe plans against blocked destructive shortcuts.',
  },
  {
    id: 'coverage',
    hash: '#/coverage',
    navLabel: 'Coverage & Safety',
    group: 'Verify',
    title: 'Spec Coverage and Safety Checks',
    description:
      'Every task across Foundation and Sections A–D, plus the tested Git behaviors from section 6.9 of the specification.',
    summary: 'Spec checklist, safety guarantees, CLI commands, and known limits.',
  },
];

const VALID_IDS = new Set<string>(PAGES.map((p) => p.id));

export function parsePageFromHash(hash: string): PageId {
  const cleaned = hash.replace(/^#\/?/, '').split('?')[0].trim().toLowerCase();
  if (!cleaned || cleaned === 'top') {
    return 'home';
  }
  if (cleaned === 'compare') {
    return 'plans';
  }
  if (cleaned === 'safety') {
    return 'coverage';
  }
  if (VALID_IDS.has(cleaned)) {
    return cleaned as PageId;
  }
  return 'home';
}

export function getPageMeta(id: PageId): PageMeta {
  return PAGES.find((p) => p.id === id) ?? PAGES[0];
}
