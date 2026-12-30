import { useState } from 'react';
import { AlertTriangle, ArrowRight, CheckCircle2, RotateCcw, ShieldCheck } from 'lucide-react';
import {
  PLAYGROUND_SCENARIOS,
  type PlaygroundFileItem,
  type PlaygroundScenarioId,
} from './sections_data';

type Stage = 'healthy' | 'broken' | 'checked' | 'applied' | 'undone';

const STAGE_ORDER: Array<{ id: Stage; label: string }> = [
  { id: 'healthy', label: '1. Healthy' },
  { id: 'broken', label: '2. Broken' },
  { id: 'checked', label: '3. Safe check' },
  { id: 'applied', label: '4. Fixed' },
  { id: 'undone', label: '5. Undone' },
];

type Props = {
  showTechnical: boolean;
};

function fileStatusStyle(state: PlaygroundFileItem['state']): {
  label: string;
  className: string;
} {
  switch (state) {
    case 'missing':
      return { label: 'MISSING', className: 'text-rose-700' };
    case 'rescued':
      return { label: 'FOUND', className: 'text-[#0f5f7a]' };
    case 'new':
      return { label: 'SAVED COPY', className: 'text-emerald-700' };
    case 'changed':
      return { label: 'UNSAVED', className: 'text-amber-700' };
    default:
      return { label: 'SAFE', className: 'text-emerald-700' };
  }
}

export function RepoPlayground({ showTechnical }: Props) {
  const [scenarioId, setScenarioId] = useState<PlaygroundScenarioId>('reset-commit');
  const [stage, setStage] = useState<Stage>('healthy');
  const [blockedAttempt, setBlockedAttempt] = useState(false);

  const scenario =
    PLAYGROUND_SCENARIOS.find((s) => s.id === scenarioId) ?? PLAYGROUND_SCENARIOS[0];
  const current = scenario.states[stage];

  const handleSelectScenario = (id: PlaygroundScenarioId) => {
    setScenarioId(id);
    setStage('healthy');
    setBlockedAttempt(false);
  };

  const handlePrimaryAction = () => {
    setBlockedAttempt(false);
    if (stage === 'healthy') setStage('broken');
    else if (stage === 'broken') setStage('checked');
    else if (stage === 'checked') setStage('applied');
    else if (stage === 'applied') setStage('undone');
    else setStage('healthy');
  };

  const primaryLabel =
    stage === 'healthy'
      ? 'Break this fake project'
      : stage === 'broken'
        ? 'Run safe Keptwork check'
        : stage === 'checked'
          ? 'Apply safe fix'
          : stage === 'applied'
            ? 'Undo the fix'
            : 'Start over';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div
          className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1"
          role="tablist"
          aria-label="Choose a fake project scenario"
        >
          {PLAYGROUND_SCENARIOS.map((item) => {
            const active = item.id === scenario.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleSelectScenario(item.id)}
                className={`whitespace-nowrap shrink-0 rounded-md px-3.5 py-2 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f5f7a] ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.tabLabel}
              </button>
            );
          })}
        </div>

        <p className="text-xs text-slate-500">
          Interactive simulation · Safe fake files in memory only
        </p>
      </div>

      <div className="kw-tray">
        <div className="kw-card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-3">
          <div className="flex flex-wrap items-center gap-1.5" aria-label="Playground progress">
            {STAGE_ORDER.map((item) => {
              const active = item.id === stage;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setStage(item.id);
                    setBlockedAttempt(false);
                  }}
                  className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    active
                      ? 'bg-[#0f5f7a] text-white'
                      : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              setStage('healthy');
              setBlockedAttempt(false);
            }}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
          <div key={stage} className="kw-page-enter lg:col-span-7 p-6 space-y-5">
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-[#0f5f7a]">{scenario.shortTitle}</p>
              <h2 className="text-xl font-semibold tracking-tight text-slate-900">
                {current.headline}
              </h2>
              <p className="text-sm leading-relaxed text-slate-600">{current.plainSummary}</p>
            </div>

            {showTechnical && (
              <div className="rounded-lg bg-slate-950 px-4 py-2.5 font-mono text-xs text-slate-200 overflow-x-auto">
                <span className="text-slate-500 select-none">$ </span>
                {current.techCommand}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-lg border border-slate-200 p-4 space-y-3">
                <h3 className="text-xs font-semibold text-slate-600">
                  Fake project folder
                </h3>
                <ul className="space-y-2.5">
                  {current.files.map((file) => {
                    const style = fileStatusStyle(file.state);
                    return (
                      <li key={file.path} className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-mono text-xs font-medium text-slate-900 truncate">
                            {file.path}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
                            {showTechnical ? file.techNote : file.plainNote}
                          </div>
                        </div>
                        <span className={`font-mono text-[11px] font-semibold shrink-0 ${style.className}`}>
                          {style.label}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>

              <div className="rounded-lg border border-slate-200 p-4 space-y-3">
                <h3 className="text-xs font-semibold text-slate-600">
                  Branches (timelines)
                </h3>
                <ul className="space-y-2.5">
                  {current.branches.map((branch) => (
                    <li key={branch.name} className="space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-medium text-slate-900 truncate">
                          {branch.name}
                        </span>
                        <span
                          className={`font-mono text-[11px] font-semibold shrink-0 ${
                            branch.status === 'deleted'
                              ? 'text-rose-700'
                              : branch.status === 'backup'
                                ? 'text-amber-700'
                                : branch.status === 'safe'
                                  ? 'text-[#0f5f7a]'
                                  : 'text-emerald-700'
                          }`}
                        >
                          {showTechnical ? branch.target : branch.status.toUpperCase()}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500">{branch.note}</p>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {current.warning && (
              <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{current.warning}</span>
              </div>
            )}
          </div>

          <div className="lg:col-span-5 p-6 flex flex-col justify-between gap-5 bg-slate-50/60">
            <div className="space-y-4">
              <div className="rounded-lg border border-emerald-200 bg-white p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Safe fix: {scenario.safePlanTitle}
                </div>
                <p className="text-xs leading-relaxed text-slate-600">
                  {scenario.safePlanPlain}
                </p>
                {showTechnical && (
                  <code className="block mt-2 rounded bg-slate-100 px-2.5 py-1.5 font-mono text-[11px] text-slate-800 overflow-x-auto">
                    {scenario.safePlanTech}
                  </code>
                )}
              </div>

              <div className="rounded-lg border border-rose-200 bg-white p-4 space-y-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-rose-800">
                  <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                  {scenario.unsafeTitle}
                </div>
                <p className="text-xs leading-relaxed text-slate-600">{scenario.unsafePlain}</p>
                {showTechnical && (
                  <code className="block rounded bg-rose-50 px-2.5 py-1.5 font-mono text-[11px] text-rose-800 overflow-x-auto">
                    {scenario.unsafeTech}
                  </code>
                )}
                <button
                  type="button"
                  onClick={() => setBlockedAttempt(true)}
                  className="rounded-md border border-rose-300 bg-white px-3 py-1.5 text-xs font-medium text-rose-800 hover:bg-rose-50 transition-colors"
                >
                  Try the unsafe shortcut
                </button>
                {blockedAttempt && (
                  <p className="rounded-md bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-900">
                    <strong>Blocked by Keptwork:</strong> {scenario.unsafeLossNote}
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                onClick={handlePrimaryAction}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-[#0f5f7a] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#0c4d63] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f5f7a]"
              >
                {primaryLabel}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <p className="text-center text-xs text-slate-500">
                {stage === 'healthy'
                  ? scenario.setupText
                  : stage === 'broken'
                    ? scenario.brokenText
                    : 'Your real computer files are never touched by this demo.'}
              </p>
            </div>
          </div>
        </div>
      </div>
      </div>
    </div>
  );
}
