import { useState } from 'react';
import { PLAN_COMPARISONS, type PlanComparison } from './data';

export function PlanCompare({ showTechnical = false }: { showTechnical?: boolean }) {
  const [selectedId, setSelectedId] = useState<PlanComparison['id']>('new-branch');
  const [pushed, setPushed] = useState(false);

  const plan = PLAN_COMPARISONS.find((p) => p.id === selectedId) ?? PLAN_COMPARISONS[0];

  const effectiveApply =
    plan.id === 'wrong-branch' && pushed
      ? 'git switch -c <NEW>  (OLD branch stays untouched because commit is pushed)'
      : plan.applyCommand;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div
          className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1"
          role="tablist"
          aria-label="Compare recovery plans"
        >
          {PLAN_COMPARISONS.map((item) => {
            const active = item.id === plan.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedId(item.id)}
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

        {plan.id === 'wrong-branch' && (
          <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
            <button
              type="button"
              onClick={() => setPushed(false)}
              className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                !pushed ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Unpushed
            </button>
            <button
              type="button"
              onClick={() => setPushed(true)}
              className={`whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                pushed ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Already pushed
            </button>
          </div>
        )}
      </div>

      <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-slate-200 px-6 py-5">
          <div className="space-y-1 max-w-2xl">
            <p className="text-xs font-medium text-slate-500">
              {plan.executable ? (plan.recommended ? 'Recommended · Executable' : 'Alternative · Executable') : 'Blocked · Never executed'}
            </p>
            <h3 className="text-lg font-semibold text-slate-900">{plan.label}</h3>
            <p className="text-sm text-slate-600">{plan.summary}</p>
          </div>
          <span
            className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
              plan.executable ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            {plan.executable ? 'Allowed by Keptwork' : 'Blocked by spec 2.4'}
          </span>
        </div>

        <div className="grid grid-cols-1 divide-y divide-slate-200 md:grid-cols-3 md:divide-x md:divide-y-0">
          <div className="p-6">
            <h4 className="text-xs font-semibold text-emerald-800 mb-3">
              Kept ({plan.kept.length})
            </h4>
            <ul className="space-y-1.5 text-sm text-slate-700 font-mono">
              {plan.kept.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
          <div className="p-6">
            <h4 className="text-xs font-semibold text-slate-700 mb-3">
              Added or changed ({plan.changed.length})
            </h4>
            <ul className="space-y-1.5 text-sm text-slate-700 font-mono">
              {plan.changed.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
          <div className="p-6">
            <h4 className="text-xs font-semibold text-rose-800 mb-3">
              Lost ({plan.lost.length})
            </h4>
            {plan.lost.length === 0 ? (
              <p className="text-sm text-slate-500">None in rehearsal</p>
            ) : (
              <ul className="space-y-1.5 text-sm text-rose-700 font-mono">
                {plan.lost.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="border-t border-slate-200 bg-slate-50 px-6 py-5 space-y-3">
          {showTechnical && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <p className="text-xs font-medium text-slate-500 mb-1">Apply command</p>
                <code className="block overflow-x-auto rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-800">
                  {effectiveApply}
                </code>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500 mb-1">Undo command</p>
                <code className="block overflow-x-auto rounded-md border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-800">
                  {plan.undoCommand}
                </code>
              </div>
            </div>
          )}
          <p className="text-xs text-slate-600">
            {plan.pushedNote && pushed ? plan.pushedNote : plan.warning}
          </p>
        </div>
      </div>
    </div>
  );
}
