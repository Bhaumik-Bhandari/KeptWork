import { useState } from 'react';
import { Check, Copy, RotateCcw } from 'lucide-react';
import type { Scenario } from './data';

type Props = {
  scenarios: Scenario[];
  activeScenarioId: Scenario['id'];
  stepIndex: number;
  onSelectScenario: (id: Scenario['id']) => void;
  onChangeStep: (index: number) => void;
  onRestart: () => void;
};

function toneClass(tone?: 'plain' | 'ok' | 'warn' | 'accent' | 'muted'): string {
  switch (tone) {
    case 'ok':
      return 'text-emerald-300';
    case 'warn':
      return 'text-amber-300';
    case 'accent':
      return 'text-sky-300';
    case 'muted':
      return 'text-slate-400';
    default:
      return 'text-slate-100';
  }
}

export function TerminalWalkthrough({
  scenarios,
  activeScenarioId,
  stepIndex,
  onSelectScenario,
  onChangeStep,
  onRestart,
}: Props) {
  const [branchInput, setBranchInput] = useState('');
  const [copied, setCopied] = useState(false);

  const scenario = scenarios.find((s) => s.id === activeScenarioId) ?? scenarios[0];
  const step = scenario.steps[stepIndex] ?? scenario.steps[0];
  const isLastStep = stepIndex >= scenario.steps.length - 1;
  const confirmRequired = step.requiresBranchConfirm;
  const confirmMatches = !confirmRequired || branchInput.trim() === confirmRequired;

  const handleSelectScenario = (id: Scenario['id']) => {
    setBranchInput('');
    setCopied(false);
    onSelectScenario(id);
  };

  const handleNext = () => {
    if (!confirmMatches || isLastStep) {
      return;
    }
    onChangeStep(stepIndex + 1);
  };

  const handlePrev = () => {
    if (stepIndex > 0) {
      onChangeStep(stepIndex - 1);
    }
  };

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(scenario.groupMessage);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div
          className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1"
          role="tablist"
          aria-label="Choose recovery scenario"
        >
          {scenarios.map((item) => {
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
                {item.label}
              </button>
            );
          })}
        </div>

        <p className="text-xs text-slate-500">
          {scenario.summaryMeta}
          <span className="mx-2" aria-hidden="true">
            ·
          </span>
          Recorded output
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-8 flex flex-col overflow-hidden rounded-xl border border-slate-800 bg-[#0f172a]">
          <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3 text-xs text-slate-400">
            <span className="font-mono whitespace-nowrap truncate">{step.command}</span>
            <span className="font-mono tabular-nums whitespace-nowrap shrink-0">
              Step {stepIndex + 1} / {scenario.steps.length}
            </span>
          </div>

          <div
            className="flex-1 px-5 py-5 font-mono text-[13px] leading-relaxed overflow-x-auto min-h-[240px]"
            aria-live="polite"
          >
            {step.lines.map((line, i) => (
              <div key={i} className={`whitespace-pre-wrap ${toneClass(line.tone)}`}>
                {line.text || '\u00a0'}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 bg-[#111b2f] px-5 py-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {scenario.steps.map((s, idx) => (
                <button
                  key={s.screenLabel}
                  type="button"
                  onClick={() => onChangeStep(idx)}
                  className={`whitespace-nowrap shrink-0 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
                    idx === stepIndex
                      ? 'bg-[#0f5f7a] text-white'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                  }`}
                >
                  {s.screenLabel}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handlePrev}
                disabled={stepIndex === 0}
                className="whitespace-nowrap shrink-0 rounded-md border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Previous
              </button>
              <button
                type="button"
                onClick={handleNext}
                disabled={isLastStep || !confirmMatches}
                className="whitespace-nowrap shrink-0 rounded-md bg-[#0f5f7a] px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#0c4d63] disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Next step
              </button>
            </div>
          </div>
        </div>

        <aside className="lg:col-span-4 flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6">
          <div className="space-y-4">
            <p className="text-xs font-medium text-[#0f5f7a]">
              {step.screenLabel}
              <span className="mx-2 text-slate-300" aria-hidden="true">
                ·
              </span>
              {scenario.label}
            </p>
            <h3 className="text-lg font-semibold leading-snug text-slate-900">
              {step.title}
            </h3>
            <p className="text-sm leading-relaxed text-slate-600">{step.explanation}</p>

            {confirmRequired && (
              <div className="pt-2 space-y-2 border-t border-slate-100">
                <label
                  htmlFor="confirm-branch-input"
                  className="block text-xs font-medium text-slate-700"
                >
                  Type <code className="font-mono text-slate-900">{confirmRequired}</code> to unlock Next step
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="confirm-branch-input"
                    type="text"
                    value={branchInput}
                    onChange={(e) => setBranchInput(e.target.value)}
                    placeholder={confirmRequired}
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-900 focus:border-[#0f5f7a] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setBranchInput(confirmRequired)}
                    className="whitespace-nowrap shrink-0 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Fill
                  </button>
                </div>
                <p className="text-xs text-slate-500">
                  {confirmMatches
                    ? 'Confirmed. You can advance to the next step.'
                    : 'Waiting for exact branch name match.'}
                </p>
              </div>
            )}

            {isLastStep && (
              <div className="pt-3 space-y-2 border-t border-slate-100">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900">
                    Group message (F8)
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyMessage}
                    className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    {copied ? 'Copied' : 'Copy'}
                  </button>
                </div>
                <pre className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 font-mono text-[11px] leading-relaxed text-slate-700 border border-slate-200">
                  {scenario.groupMessage}
                </pre>
              </div>
            )}
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between gap-3">
            <span className="text-xs text-slate-500">No Git commands run in your browser</span>
            <button
              type="button"
              onClick={() => {
                setBranchInput('');
                setCopied(false);
                onRestart();
              }}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
