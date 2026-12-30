import fs from 'node:fs';
import path from 'node:path';
import { runGit } from '../core/git.js';
import type { JournalEntry, Plan } from '../core/types.js';

export type StoredPlan = {
  plan: Plan;
  oldBranch?: string;
  createdAt: number;
};

export function keptworkDir(repoPath: string): string {
  return path.join(path.resolve(repoPath), '.git', 'keptwork');
}

export function journalFilePath(repoPath: string): string {
  return path.join(keptworkDir(repoPath), 'journal.json');
}

export function plansDirPath(repoPath: string): string {
  return path.join(keptworkDir(repoPath), 'plans');
}

function ensureKeptworkDirs(repoPath: string): void {
  fs.mkdirSync(plansDirPath(repoPath), { recursive: true, mode: 0o700 });
}

export function readJournal(repoPath: string): JournalEntry[] {
  const file = journalFilePath(repoPath);
  if (!fs.existsSync(file)) {
    return [];
  }
  try {
    const raw = fs.readFileSync(file, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as JournalEntry[]) : [];
  } catch {
    return [];
  }
}

export function writeJournal(repoPath: string, entries: readonly JournalEntry[]): string {
  ensureKeptworkDirs(repoPath);
  const file = journalFilePath(repoPath);
  const tmpFile = `${file}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(entries, null, 2) + '\n', { mode: 0o600 });
  fs.renameSync(tmpFile, file);
  return file;
}

export function appendJournalEntry(repoPath: string, entry: JournalEntry): string {
  const entries = readJournal(repoPath);
  entries.push(entry);
  return writeJournal(repoPath, entries);
}

export function updateJournalEntry(
  repoPath: string,
  id: string,
  patch: Partial<JournalEntry>,
): JournalEntry | null {
  const entries = readJournal(repoPath);
  const idx = entries.findIndex((item) => item.id === id);
  if (idx === -1) {
    return null;
  }
  const current = entries[idx];
  if (!current) {
    return null;
  }
  const updated: JournalEntry = { ...current, ...patch };
  entries[idx] = updated;
  writeJournal(repoPath, entries);
  return updated;
}

export function findInterruptedApplies(repoPath: string): JournalEntry[] {
  return readJournal(repoPath).filter((entry) => entry.status === 'pending');
}

export function findLastAppliedEntry(repoPath: string): JournalEntry | null {
  const entries = readJournal(repoPath);
  for (let i = entries.length - 1; i >= 0; i -= 1) {
    const entry = entries[i];
    if (entry && entry.status === 'applied') {
      return entry;
    }
  }
  return null;
}

function sanitizePlanFileName(id: string): string {
  return id.replace(/[^a-zA-Z0-9._-]/g, '_');
}

export function savePlan(repoPath: string, plan: Plan, oldBranch?: string): string {
  ensureKeptworkDirs(repoPath);
  const file = path.join(plansDirPath(repoPath), `${sanitizePlanFileName(plan.id)}.json`);
  const record: StoredPlan = {
    plan,
    ...(oldBranch ? { oldBranch } : {}),
    createdAt: Date.now(),
  };
  fs.writeFileSync(file, JSON.stringify(record, null, 2) + '\n', { mode: 0o600 });
  return file;
}

export function loadPlan(repoPath: string, planId: string): StoredPlan | null {
  const file = path.join(plansDirPath(repoPath), `${sanitizePlanFileName(planId)}.json`);
  if (!fs.existsSync(file)) {
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8')) as StoredPlan;
  } catch {
    return null;
  }
}

export async function createBackupRef(
  repoPath: string,
  planId: string,
  sha: string,
): Promise<string> {
  const safeId = sanitizePlanFileName(planId);
  const backupRef = `refs/keptwork/backup/${safeId}`;
  await runGit(['update-ref', backupRef, sha], { cwd: repoPath });
  return backupRef;
}

export async function listBackupRefs(repoPath: string): Promise<string[]> {
  const res = await runGit(['for-each-ref', '--format=%(refname)', 'refs/keptwork/backup/'], {
    cwd: repoPath,
    allowFailure: true,
  });
  if (res.exitCode !== 0) {
    return [];
  }
  return res.stdout
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}
