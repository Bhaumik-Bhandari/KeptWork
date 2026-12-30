import { useMemo, useState } from 'react';
import { Check, Copy, Search } from 'lucide-react';
import {
  BLOB_SAMPLES,
  FEATURES,
  GATE_DEMO_OPTIONS,
  type FeatureId,
  type FeatureTier,
  type TerminalLine,
} from './features';

type TierFilter = 'All' | FeatureTier;

const TIER_TABS: Array<{ id: TierFilter; label: string }> = [
  { id: 'All', label: 'All (12)' },
  { id: 'Core', label: 'Core (F1–F5)' },
  { id: 'Wow', label: 'Wow (F6–F8)' },
  { id: 'Stretch', label: 'Stretch (F9–F12)' },
];

function toneClass(tone: TerminalLine['tone']): string {
  switch (tone) {
    case 'ok':
      return 'text-emerald-300';
    case 'warn':
      return 'text-amber-300';
    case 'err':
      return 'text-rose-300';
    case 'accent':
      return 'text-cyan-300';
    case 'muted':
      return 'text-slate-400';
    default:
      return 'text-slate-100';
  }
}

export function FeatureGuide({ showTechnical = false }: { showTechnical?: boolean }) {
  const [tier, setTier] = useState<TierFilter>('All');
  const [selectedId, setSelectedId] = useState<FeatureId>('F1');
  const [gateOptionId, setGateOptionId] = useState<string>('clean');
  const [applyChanged, setApplyChanged] = useState(false);
  const [blobQuery, setBlobQuery] = useState('');
  const [guessValue, setGuessValue] = useState('');
  const [guessChecked, setGuessChecked] = useState(false);
  const [copied, setCopied] = useState(false);

  const visibleFeatures = useMemo(() => {
    if (tier === 'All') {
      return FEATURES;
    }
    return FEATURES.filter((f) => f.tier === tier);
  }, [tier]);

  const activeFeature =
    visibleFeatures.find((f) => f.id === selectedId) ?? visibleFeatures[0] ?? FEATURES[0];

  const activeGateOption =
    GATE_DEMO_OPTIONS.find((opt) => opt.id === gateOptionId) ?? GATE_DEMO_OPTIONS[0];

  const matchedBlobs = useMemo(() => {
    const q = blobQuery.trim().toLowerCase();
    if (!q) {
      return BLOB_SAMPLES;
    }
    return BLOB_SAMPLES.filter(
      (b) =>
        b.sha.toLowerCase().includes(q) ||
        b.guess.toLowerCase().includes(q) ||
        b.preview.toLowerCase().includes(q) ||
        (!b.binary && b.fullText.toLowerCase().includes(q)),
    );
  }, [blobQuery]);

  const displayLines: TerminalLine[] = useMemo(() => {
    if (activeFeature.id === 'F1') {
      return activeGateOption.lines;
    }
    if (activeFeature.id === 'F4' && applyChanged) {
      return [
        { text: '$ keptwork apply plan-new-0100ce2', tone: 'muted' },
        { text: '[REFUSED] The repository changed since rehearsal.', tone: 'err' },
        { text: 'Rehearse the plan again before applying.', tone: 'warn' },
        { text: 'Exit code: 3 (existing files and branches were NOT touched).', tone: 'muted' },
      ];
    }
    if (activeFeature.id === 'F6') {
      const header: TerminalLine[] = [
        { text: 'Note: files never staged or committed cannot be recovered.', tone: 'warn' },
      ];
      if (matchedBlobs.length === 0) {
        return [
          ...header,
          { text: `No rescued files matched "${blobQuery}".`, tone: 'muted' },
        ];
      }
      return [
        ...header,
        ...matchedBlobs.map((b, i): TerminalLine => ({
          text: `  ${i + 1}. [${b.sha}] ${b.guess} (${b.size}) — ${b.preview}`,
          tone: b.binary ? 'muted' : 'ok',
        })),
      ];
    }
    if (activeFeature.id === 'F12' && guessChecked) {
      const numeric = Number(guessValue);
      const isRight = guessValue.trim() !== '' && Number.isFinite(numeric) && numeric === 0;
      return [
        ...activeFeature.output,
        { text: `> Your guess: ${guessValue.trim() || '(blank)'}`, tone: 'plain' },
        isRight
          ? { text: '[OK] Spot on! Actual lost files: 0.', tone: 'ok' }
          : {
              text: '[INFO] Actual lost files: 0. Creating a new branch leaves main untouched.',
              tone: 'accent',
            },
        { text: 'Rehearsal result: 1 kept, 1 added/changed, 0 lost.', tone: 'muted' },
      ];
    }
    return activeFeature.output;
  }, [activeFeature, activeGateOption, applyChanged, matchedBlobs, blobQuery, guessChecked, guessValue]);

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-5">
      <div
        className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1"
        role="tablist"
        aria-label="Filter features by tier"
      >
        {TIER_TABS.map((tab) => {
          const active = tab.id === tier;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setTier(tab.id);
                const nextList =
                  tab.id === 'All' ? FEATURES : FEATURES.filter((f) => f.tier === tab.id);
                if (!nextList.some((f) => f.id === selectedId) && nextList[0]) {
                  setSelectedId(nextList[0].id);
                }
              }}
              className={`whitespace-nowrap shrink-0 rounded-md px-3.5 py-2 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f5f7a] ${
                active ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div
          className="lg:col-span-5 rounded-xl border border-slate-200 bg-white divide-y divide-slate-100 overflow-hidden"
          role="listbox"
          aria-label="Choose a feature to inspect"
        >
          {visibleFeatures.map((feature) => {
            const active = feature.id === activeFeature.id;
            return (
              <button
                key={feature.id}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  setSelectedId(feature.id);
                  setCopied(false);
                }}
                className={`w-full text-left px-4 py-3 transition-colors flex items-start gap-3 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#0f5f7a] ${
                  active ? 'bg-[#0f5f7a]/6 border-l-2 border-l-[#0f5f7a]' : 'hover:bg-slate-50 border-l-2 border-l-transparent'
                }`}
              >
                <span
                  className={`font-mono text-xs font-semibold pt-0.5 shrink-0 tabular-nums ${
                    active ? 'text-[#0f5f7a]' : 'text-slate-500'
                  }`}
                >
                  {feature.id}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900">{feature.name}</span>
                    <span className="text-[11px] font-medium text-slate-500 shrink-0">
                      {feature.tier}
                    </span>
                  </span>
                  <span className="block text-xs text-slate-500 mt-0.5">{feature.shortDesc}</span>
                </span>
              </button>
            );
          })}
        </div>

        <div className="lg:col-span-7 flex flex-col gap-4">
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="space-y-1">
                <p className="text-xs font-medium text-[#0f5f7a]">
                  {activeFeature.id} · {activeFeature.tier} feature
                </p>
                <h3 className="text-xl font-semibold tracking-tight text-slate-900">
                  {activeFeature.name}
                </h3>
              </div>
              {showTechnical && (
                <code className="rounded bg-slate-100 px-2.5 py-1 font-mono text-[11px] text-slate-700">
                  {activeFeature.sourceFile}
                </code>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  What it is for
                </h4>
                <p className="text-sm leading-relaxed text-slate-700">
                  {activeFeature.whatItIsFor}
                </p>
              </div>
              <div className="space-y-1">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Why it matters
                </h4>
                <p className="text-sm leading-relaxed text-slate-700">
                  {activeFeature.whyItMatters}
                </p>
              </div>
            </div>

            {activeFeature.id === 'F1' && (
              <div className="space-y-2 border-t border-slate-100 pt-4">
                <p className="text-xs font-medium text-slate-600">
                  Try different repository layouts (recorded output):
                </p>
                <div className="flex flex-wrap gap-2">
                  {GATE_DEMO_OPTIONS.map((opt) => {
                    const active = opt.id === gateOptionId;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setGateOptionId(opt.id)}
                        className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                          active
                            ? 'border-[#0f5f7a] bg-[#0f5f7a] text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {activeFeature.id === 'F4' && (
              <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setApplyChanged(false)}
                  className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                    !applyChanged
                      ? 'border-[#0f5f7a] bg-[#0f5f7a] text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  State unchanged (applies)
                </button>
                <button
                  type="button"
                  onClick={() => setApplyChanged(true)}
                  className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors ${
                    applyChanged
                      ? 'border-rose-700 bg-rose-700 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  File edited after rehearsal (exit 3)
                </button>
              </div>
            )}

            {activeFeature.id === 'F6' && (
              <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                <div className="relative flex-1 min-w-[200px]">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={blobQuery}
                    onChange={(e) => setBlobQuery(e.target.value)}
                    placeholder="Try Final Draft or needleTokenBeyondPreview"
                    aria-label="Search recorded staged blobs"
                    className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0f5f7a] focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setBlobQuery('needleTokenBeyondPreview')}
                  className="rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                >
                  Test deep match
                </button>
              </div>
            )}

            {activeFeature.id === 'F12' && (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setGuessChecked(true);
                }}
                className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4"
              >
                <label htmlFor="guess-first-input" className="text-xs font-medium text-slate-700">
                  How many files on main are lost?
                </label>
                <input
                  id="guess-first-input"
                  type="number"
                  min={0}
                  value={guessValue}
                  onChange={(e) => {
                    setGuessValue(e.target.value);
                    setGuessChecked(false);
                  }}
                  placeholder="0"
                  className="w-20 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-[#0f5f7a] focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-md bg-[#0f5f7a] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#0c4d63]"
                >
                  Check guess
                </button>
              </form>
            )}

            <div className="rounded-lg bg-slate-950 overflow-hidden">
              <div className="flex items-center justify-between gap-2 border-b border-slate-800 px-4 py-2 text-[11px] font-mono text-slate-400">
                <span className="truncate">
                  {showTechnical ? activeFeature.command : 'Example terminal output'}
                </span>
                <span className="whitespace-nowrap shrink-0">Recorded output</span>
              </div>
              <div className="p-4 font-mono text-xs leading-relaxed space-y-1 overflow-x-auto min-h-[120px]">
                {displayLines.map((line, idx) => (
                  <div key={`${activeFeature.id}-${idx}`} className={toneClass(line.tone)}>
                    {line.text || '\u00a0'}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-slate-500">
                {activeFeature.honestNote ??
                  'Pure recorded simulation — no Git commands or AI run in the browser.'}
              </p>
              {activeFeature.copyText && (
                <button
                  type="button"
                  onClick={() => handleCopy(activeFeature.copyText!)}
                  className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-700" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? 'Copied' : 'Copy message'}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
