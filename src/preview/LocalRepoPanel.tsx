import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  GitBranch,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import type { FileDiff, RescueGuide, Result, SnapshotInfo } from '../core/types';

type LocalStatus = {
  ok: boolean;
  repoRoot: string;
  gate: { ok: boolean; reasons: string[] };
  activeGuide: RescueGuide | null;
  guides: RescueGuide[];
};

const STATIC_GUIDES: RescueGuide[] = [
  {
    topic: 'detached-head',
    title: 'Detached HEAD Rescue Guide',
    summary:
      'You are viewing a past checkpoint directly instead of standing on a named branch. Label it with a branch before switching away.',
    whySafe: 'Attaching a branch saves every commit immediately without touching main.',
    neverDo: 'Do not switch away or run `git reset --hard` before saving your checkpoint.',
    steps: [
      { title: 'Check HEAD and latest commits', plain: 'Verify your files and latest snapshot.', command: 'git status && git log -n 3 --oneline' },
      { title: 'Create a safety branch here', plain: 'Label the detached checkpoint safely.', command: 'git switch -c keptwork/detached-save' },
      { title: 'Compare back against main', plain: 'Inspect what changed before merging.', command: 'git diff --stat main...keptwork/detached-save' },
    ],
  },
  {
    topic: 'unfinished-merge',
    title: 'Unfinished Merge or Rebase Guide',
    summary:
      'Git paused halfway through combining branches because both sides edited the same lines.',
    whySafe: 'Freezing a snapshot first protects local edits before deciding to finish or abort.',
    neverDo: 'Do not force-push, run `git clean -fd`, or delete `.git/MERGE_HEAD` manually.',
    steps: [
      { title: 'List paused conflict files', plain: 'See every file needing review.', command: 'git status --short' },
      { title: 'Save a non-destructive snapshot', plain: 'Skips .env*, *.pem, and *.key automatically.', command: 'keptwork save' },
      { title: 'Finish or cleanly cancel', plain: 'Resolve conflicts or step back safely.', command: 'git merge --abort  # or: git rebase --abort' },
    ],
  },
  {
    topic: 'team-conflict',
    title: 'Interactive Team Conflict Explanation',
    summary:
      'A merge conflict means Git saw two valid edits in the same spot and refused to silently overwrite a teammate.',
    whySafe: 'Reading both sides together keeps everyone’s work intact.',
    neverDo: 'Do not blindly accept "ours" or "theirs" for the entire file.',
    steps: [
      { title: 'Read the three conflict markers', plain: 'Top block is your branch; bottom block is the incoming teammate branch.' },
      { title: 'Merge the intent and remove markers', plain: 'Keep the working lines from either or both sides, then delete `<<<<<<<`, `=======`, and `>>>>>>>`.' },
      { title: 'Verify before committing', plain: 'Ensure no stray markers remain and tests still pass.', command: 'git diff --check && npm test' },
    ],
  },
];

function extractToken(): string {
  const hash = window.location.hash;
  const idx = hash.indexOf('token=');
  if (idx < 0) return '';
  const raw = hash.slice(idx + 6).split('&')[0] ?? '';
  return raw.replace(/[^a-fA-F0-9]/g, '');
}

function CollapsibleDiffList({ diffs }: { diffs?: FileDiff[] }) {
  const [openMap, setOpenMap] = useState<Record<string, boolean>>({});
  if (!diffs || diffs.length === 0) return null;

  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-[#f7e6c4]">Before / after file diffs ({diffs.length})</p>
      {diffs.map((file) => {
        const isOpen = Boolean(openMap[file.path]);
        return (
          <div key={file.path} className="rounded-lg border border-[#fff0d7]/12 bg-[#0e0904]/70 overflow-hidden">
            <button
              type="button"
              onClick={() => setOpenMap((prev) => ({ ...prev, [file.path]: !prev[file.path] }))}
              className="w-full flex items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-[#fff0d7]/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e7bd64]"
            >
              <span className="inline-flex items-center gap-1.5 font-mono text-[#fff6e6] truncate">
                {isOpen ? (
                  <ChevronDown className="h-3.5 w-3.5 text-[#e7bd64] shrink-0" aria-hidden="true" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 text-[#f5f4f7]/50 shrink-0" aria-hidden="true" />
                )}
                <span className="truncate">{file.path}</span>
              </span>
              <span className="inline-flex items-center gap-2 shrink-0 font-mono text-[11px]">
                <span className="uppercase text-[#f5f4f7]/45">{file.status}</span>
                <span className="text-emerald-300">+{file.added}</span>
                <span className="text-rose-300">-{file.removed}</span>
              </span>
            </button>

            {isOpen && (
              <div className="border-t border-[#fff0d7]/10 overflow-x-auto font-mono text-[11px] leading-relaxed">
                {file.binary ? (
                  <p className="px-3 py-2 text-[#f5f4f7]/55">Binary file — line preview hidden.</p>
                ) : (
                  file.hunks.map((hunk, hIdx) => (
                    <div key={hIdx}>
                      <div className="bg-[#fff0d7]/6 px-3 py-1 text-[#c9bc9f]">{hunk.header}</div>
                      {hunk.lines.map((line, lIdx) => (
                        <div
                          key={lIdx}
                          className={`grid grid-cols-[2.5rem_2.5rem_1rem_1fr] px-2 whitespace-pre ${
                            line.kind === 'add'
                              ? 'bg-emerald-500/12 text-emerald-200'
                              : line.kind === 'del'
                                ? 'bg-rose-500/12 text-rose-200'
                                : 'text-[#f5f4f7]/75'
                          }`}
                        >
                          <span className="text-right pr-2 opacity-45 select-none">
                            {line.oldLine ?? ''}
                          </span>
                          <span className="text-right pr-2 opacity-45 select-none">
                            {line.newLine ?? ''}
                          </span>
                          <span className="opacity-70 select-none">
                            {line.kind === 'add' ? '+' : line.kind === 'del' ? '-' : ' '}
                          </span>
                          <span>{line.text}</span>
                        </div>
                      ))}
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function LocalRepoPanel() {
  const isLoopback =
    typeof window !== 'undefined' &&
    (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost') &&
    window.location.hash.includes('token=');

  const [token] = useState(() => (isLoopback ? extractToken() : ''));
  const [status, setStatus] = useState<LocalStatus | null>(null);
  const [snaps, setSnaps] = useState<SnapshotInfo[]>([]);
  const [results, setResults] = useState<Result[]>([]);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [confirmInputs, setConfirmInputs] = useState<Record<string, string>>({});
  const [undoText, setUndoText] = useState('');
  const [activeGuideTopic, setActiveGuideTopic] = useState<RescueGuide['topic']>('detached-head');

  const loadLive = useCallback(async () => {
    if (!isLoopback || !token) return;
    setLoading(true);
    setFeedback('');
    try {
      const [statusRes, snapsRes, rehRes] = await Promise.all([
        fetch('/api/status'),
        fetch('/api/snaps'),
        fetch('/api/rehearse'),
      ]);
      const stData = (await statusRes.json()) as LocalStatus;
      const snData = (await snapsRes.json()) as { snaps?: SnapshotInfo[] };
      const rehData = (await rehRes.json()) as { results?: Result[] };
      setStatus(stData);
      setSnaps(snData.snaps ?? []);
      setResults(rehData.results ?? []);
      if (stData.activeGuide) {
        setActiveGuideTopic(stData.activeGuide.topic);
      }
    } catch (err: unknown) {
      setFeedback(err instanceof Error ? err.message : 'Could not reach local Keptwork server.');
    } finally {
      setLoading(false);
    }
  }, [isLoopback, token]);

  useEffect(() => {
    if (isLoopback && token) {
      void loadLive();
    }
  }, [isLoopback, token, loadLive]);

  const handleSaveSnap = async () => {
    if (!token) return;
    const res = await fetch('/api/save', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-keptwork-token': token },
      body: JSON.stringify({}),
    });
    const data = (await res.json()) as { message?: string };
    setFeedback(data.message ?? 'Snapshot completed.');
    await loadLive();
  };

  const handleApply = async (planId: string, expectedBranch: string) => {
    const confirmBranch = (confirmInputs[planId] ?? '').trim();
    if (confirmBranch !== expectedBranch) {
      setFeedback(`Type the exact branch name "${expectedBranch}" to confirm apply.`);
      return;
    }
    const res = await fetch('/api/apply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-keptwork-token': token },
      body: JSON.stringify({ planId, confirmBranch }),
    });
    const data = (await res.json()) as { message?: string };
    setFeedback(data.message ?? 'Apply finished.');
    await loadLive();
  };

  const handleUndo = async () => {
    if (undoText.trim() !== 'UNDO') {
      setFeedback('Type UNDO in uppercase to confirm reversing the last apply.');
      return;
    }
    const res = await fetch('/api/undo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-keptwork-token': token },
      body: JSON.stringify({ confirm: 'UNDO' }),
    });
    const data = (await res.json()) as { message?: string };
    setFeedback(data.message ?? 'Undo finished.');
    setUndoText('');
    await loadLive();
  };

  const guides = status?.guides ?? STATIC_GUIDES;
  const selectedGuide = guides.find((g) => g.topic === activeGuideTopic) ?? guides[0];

  return (
    <div className="space-y-8">
      {!isLoopback ? (
        <div className="kw-tray">
          <div className="kw-card p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1.5 max-w-2xl">
                <div className="inline-flex items-center gap-2 text-xs font-medium text-[#e7bd64]">
                  <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Connect your real laptop repository</span>
                </div>
                <h2 className="text-lg font-semibold text-[#fff6e6]">
                  Run <code className="font-mono text-[#f7e6c4]">keptwork ui</code> inside any Git folder
                </h2>
                <p className="text-sm leading-relaxed text-[#c9bc9f]">
                  For your privacy and security, this hosted preview never reads your computer&rsquo;s files. Run the local loopback bridge to inspect your real repo live, review collapsible before/after diffs, and apply only when you type the exact branch name to confirm.
                </p>
              </div>
              <span className="rounded-full border border-emerald-400/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
                127.0.0.1 only
              </span>
            </div>

            <div className="rounded-xl border border-[#fff0d7]/12 bg-[#0e0904]/85 p-4 font-mono text-xs leading-relaxed text-[#f7e6c4] space-y-1.5 overflow-x-auto">
              <p className="text-[#c9bc9f]"># 1. Build the CLI and frontend once</p>
              <p>npm run build && npm run build:cli && npm link</p>
              <p className="pt-2 text-[#c9bc9f]"># 2. Go to your real repo and launch the live UI</p>
              <p>cd /path/to/your-project && keptwork ui</p>
              <p className="pt-2 text-[#c9bc9f]"># Useful CLI commands added in this release</p>
              <p>keptwork check --json</p>
              <p>keptwork snaps --json</p>
              <p>keptwork restore &lt;refs/keptwork/snap/...&gt; ./rescued-copy</p>
              <p>keptwork guide detached-head</p>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="kw-tray">
            <div className="kw-card p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-2 text-xs font-medium text-emerald-300">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  <span>Connected to local repository</span>
                </div>
                <p className="font-mono text-xs text-[#fff6e6] break-all">
                  {status?.repoRoot ?? 'Checking repository…'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleSaveSnap()}
                  className="kw-press inline-flex items-center gap-1.5 rounded-lg border border-[#e7bd64]/35 bg-[#e7bd64]/15 px-3 py-1.5 text-xs font-medium text-[#f7e6c4] hover:bg-[#e7bd64]/25"
                >
                  <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                  Save snapshot
                </button>
                <button
                  type="button"
                  onClick={() => void loadLive()}
                  disabled={loading}
                  className="kw-press inline-flex items-center gap-1.5 rounded-lg border border-[#fff0d7]/15 bg-[#fff0d7]/5 px-3 py-1.5 text-xs font-medium text-[#f5f4f7] hover:bg-[#fff0d7]/10"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
                  Re-check
                </button>
              </div>
            </div>
          </div>

          {feedback && (
            <div role="status" className="rounded-xl border border-[#e7bd64]/35 bg-[#e7bd64]/12 px-4 py-3 text-xs text-[#f7e6c4]">
              {feedback}
            </div>
          )}

          {status && !status.gate.ok && (
            <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 p-5 space-y-2">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#f7e6c4]">
                <AlertTriangle className="h-4 w-4 text-[#e7bd64]" aria-hidden="true" />
                <span>Safety check refused automatic edits</span>
              </div>
              <ul className="list-disc pl-5 text-xs text-[#e6d7be] space-y-1">
                {status.gate.reasons.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </div>
          )}

          {results.length > 0 && (
            <div className="space-y-4">
              <h2 className="text-base font-semibold text-[#fff6e6]">Rehearsed recovery plans</h2>
              {results.map((result) => {
                const { plan } = result;
                return (
                  <div key={plan.id} className="kw-tray">
                    <div className="kw-card p-5 space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="inline-flex items-center gap-2">
                            <GitBranch className="h-4 w-4 text-[#e7bd64]" aria-hidden="true" />
                            <h3 className="text-sm font-semibold text-[#fff6e6]">
                              {plan.kind} &rarr; <code className="font-mono text-[#f7e6c4]">{plan.branch}</code>
                            </h3>
                          </div>
                          <p className="text-xs text-[#c9bc9f]">
                            Kept: {result.kept.length} · Changed: {result.changed.length} · Lost: {result.lost.length}
                          </p>
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/12 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          {result.goalMet ? 'Verified in sandbox' : 'Needs review'}
                        </span>
                      </div>

                      <CollapsibleDiffList diffs={result.diffs} />

                      <div className="border-t border-[#fff0d7]/10 pt-3 flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={confirmInputs[plan.id] ?? ''}
                          onChange={(e) =>
                            setConfirmInputs((prev) => ({ ...prev, [plan.id]: e.target.value }))
                          }
                          placeholder={`Type "${plan.branch}" to confirm`}
                          className="flex-1 min-w-[220px] rounded-lg border border-[#fff0d7]/16 bg-[#0e0904] px-3 py-2 font-mono text-xs text-[#fff6e6]"
                        />
                        <button
                          type="button"
                          onClick={() => void handleApply(plan.id, plan.branch)}
                          className="kw-press kw-btn-sheen rounded-lg bg-gradient-to-r from-[#f7e6c4] via-[#f2ce7e] to-[#e7bd64] px-4 py-2 text-xs font-semibold text-[#141008]"
                        >
                          Confirm &amp; apply
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="kw-tray">
              <div className="kw-card p-5 space-y-3">
                <h2 className="text-sm font-semibold text-[#fff6e6]">Safety snapshots ({snaps.length})</h2>
                {snaps.length === 0 ? (
                  <p className="text-xs text-[#c9bc9f]">No snapshots yet. Click Save snapshot above before risky changes.</p>
                ) : (
                  <ul className="space-y-2 text-xs">
                    {snaps.map((snap) => (
                      <li key={snap.ref} className="rounded-lg border border-[#fff0d7]/10 bg-[#0e0904]/60 p-2.5 space-y-0.5">
                        <p className="font-mono text-[#f7e6c4] break-all">{snap.ref}</p>
                        <p className="text-[#c9bc9f]">
                          {snap.fileCount} files · {snap.sha.slice(0, 7)}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="kw-tray">
              <div className="kw-card p-5 space-y-3">
                <div className="inline-flex items-center gap-2 text-sm font-semibold text-[#fff6e6]">
                  <RotateCcw className="h-4 w-4 text-[#e7bd64]" aria-hidden="true" />
                  <span>1-Step Undo</span>
                </div>
                <p className="text-xs text-[#c9bc9f]">
                  Reverses the last Keptwork apply only if your repo fingerprint has not changed since.
                </p>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={undoText}
                    onChange={(e) => setUndoText(e.target.value)}
                    placeholder="Type UNDO"
                    className="flex-1 min-w-[140px] rounded-lg border border-[#fff0d7]/16 bg-[#0e0904] px-3 py-2 font-mono text-xs text-[#fff6e6]"
                  />
                  <button
                    type="button"
                    onClick={() => void handleUndo()}
                    className="kw-press rounded-lg border border-rose-400/35 bg-rose-500/12 px-4 py-2 text-xs font-medium text-rose-200 hover:bg-rose-500/20"
                  >
                    Undo last apply
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Always-available plain-English rescue guides for detached HEAD, unfinished merges & team conflicts */}
      <div className="space-y-4">
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-[#fff6e6]">Plain-English Rescue Guides</h2>
          <p className="text-xs text-[#c9bc9f]">
            Safe step-by-step guidance for situations where Keptwork deliberately stops instead of guessing.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-xl bg-[#fff0d7]/6 p-1 w-fit" role="tablist" aria-label="Rescue guide topics">
          {guides.map((guide) => {
            const active = guide.topic === selectedGuide.topic;
            return (
              <button
                key={guide.topic}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveGuideTopic(guide.topic)}
                className={`kw-press rounded-lg px-3 py-1.5 text-xs font-medium ${
                  active
                    ? 'bg-[#e7bd64]/20 text-[#f7e6c4] border border-[#e7bd64]/45'
                    : 'text-[#c9bc9f] hover:text-[#fff6e6] border border-transparent'
                }`}
              >
                {guide.title.replace(' Rescue Guide', '').replace(' Guide', '').replace('Interactive ', '')}
              </button>
            );
          })}
        </div>

        <div className="kw-tray">
          <div className="kw-card p-6 space-y-5">
            <div className="space-y-1.5">
              <h3 className="text-base font-semibold text-[#fff6e6]">{selectedGuide.title}</h3>
              <p className="text-sm leading-relaxed text-[#e6d7be]">{selectedGuide.summary}</p>
            </div>

            <div className="space-y-3">
              {selectedGuide.steps.map((step, idx) => (
                <div key={step.title} className="rounded-xl border border-[#fff0d7]/10 bg-[#0e0904]/65 p-4 space-y-1.5">
                  <p className="text-xs font-semibold text-[#f7e6c4]">
                    {idx + 1}. {step.title}
                  </p>
                  <p className="text-xs leading-relaxed text-[#c9bc9f]">{step.plain}</p>
                  {step.command && (
                    <pre className="mt-1 overflow-x-auto rounded-lg border border-[#fff0d7]/10 bg-[#151210] px-3 py-2 font-mono text-[11px] text-[#e7bd64]">
                      $ {step.command}
                    </pre>
                  )}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
              <div className="rounded-lg border border-emerald-400/25 bg-emerald-500/10 p-3 text-emerald-200">
                <strong className="block mb-0.5 text-emerald-300">Why this is safe</strong>
                {selectedGuide.whySafe}
              </div>
              <div className="rounded-lg border border-rose-400/25 bg-rose-500/10 p-3 text-rose-200">
                <strong className="block mb-0.5 text-rose-300">Avoid</strong>
                {selectedGuide.neverDo}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
