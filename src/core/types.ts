// Shared types for Keptwork (spec section A. Foundation).

export type Commit = {
  sha: string;
  author: string;
  time: number;
  subject: string;
  files: string[];
  pushed: boolean;
};

export type Candidate = {
  commit: Commit;
  source: 'reflog' | 'unreachable';
  branchHint?: string;
  reason: string;
};

export type PlanKind = 'new-branch' | 'restore' | 'wrong-branch';

export type Plan = {
  id: string;
  kind: PlanKind;
  target: string;
  branch: string;
  base?: string;
  recommended: boolean;
  fingerprint: string;
};

export type DiffLine = {
  kind: 'context' | 'add' | 'del' | 'meta';
  oldLine?: number;
  newLine?: number;
  text: string;
};

export type DiffHunk = {
  header: string;
  lines: DiffLine[];
};

export type FileDiff = {
  path: string;
  status: 'added' | 'modified' | 'deleted';
  added: number;
  removed: number;
  binary: boolean;
  truncated: boolean;
  hunks: DiffHunk[];
};

export type Result = {
  plan: Plan;
  goalMet: boolean;
  kept: string[];
  changed: string[];
  lost: string[];
  affected: { author: string; commits: Commit[] }[];
  warnings: string[];
  diffs?: FileDiff[];
};

export type SnapshotInfo = {
  ref: string;
  sha: string;
  createdAt: string;
  message: string;
  fileCount: number;
};

export type RescueGuideTopic = 'detached-head' | 'unfinished-merge' | 'team-conflict';

export type RescueGuideStep = {
  title: string;
  plain: string;
  command?: string;
};

export type RescueGuide = {
  topic: RescueGuideTopic;
  title: string;
  summary: string;
  whySafe: string;
  neverDo: string;
  steps: RescueGuideStep[];
};

export type RescuedFile = {
  sha: string;
  size: number;
  binary: boolean;
  preview: string;
  guess: string;
};

// Supporting contract types used across modules.

export type ExitCode = 0 | 1 | 2 | 3;

export type GateResult = {
  ok: boolean;
  reasons: string[];
  repoRoot: string;
  gitDir: string;
};

export type Sandbox = {
  id: string;
  path: string;
  gitDir: string;
  sourcePath: string;
  cleanup: () => void;
};

export type TimelineEntry = {
  sha: string;
  action: string;
  summary: string;
  time: number;
  author: string;
  selector: string;
};

export type AffectedGroup = {
  author: string;
  commits: Commit[];
};

export type AffectedReport = {
  groups: AffectedGroup[];
  reachableElsewhere: string[];
  lastFetchTime: number | null;
  note: string;
};

export type JournalEntry = {
  id: string;
  plan: Plan;
  backupRef: string;
  previousHead: string;
  previousBranch: string | null;
  previousBranchTip: string | null;
  fingerprintBefore: string;
  fingerprintAfter: string | null;
  createdAt: number;
  status: 'pending' | 'applied' | 'failed' | 'undone';
  error?: string;
};

export type ApplyOutcome = {
  ok: boolean;
  exitCode: ExitCode;
  message: string;
  backupRef?: string;
  journalPath?: string;
  verified: string[];
  undoHint?: string;
};

export type SaveOutcome = {
  ok: boolean;
  ref?: string;
  sha?: string;
  savedFiles: string[];
  skippedFiles: string[];
  message: string;
};

export type MinimumVersions = {
  ok: boolean;
  nodeVersion: string;
  gitVersion: string;
  reasons: string[];
};

export const ZERO_SHA = '0'.repeat(40);
