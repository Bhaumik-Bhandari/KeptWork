import { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Circle, Lock, ShieldCheck } from 'lucide-react';
import type { PageId } from './pages';

const STEPS = [
  {
    id: 'find',
    label: 'Find missing work',
    detail: 'Scans your local history diary and hidden draft locker without changing files.',
    output: 'Found login.ts inside a hidden snapshot and 1 rescued draft.',
  },
  {
    id: 'rehearse',
    label: 'Test on a copy',
    detail: 'Runs every candidate fix inside a temporary throwaway folder first.',
    output: 'Preview ready: 2 kept, 1 restored, 0 lost.',
  },
  {
    id: 'check',
    label: 'Check teammates',
    detail: 'Groups affected commits by author as of your last local fetch.',
    output: 'Safe rescue branch leaves main and teammates untouched.',
  },
  {
    id: 'undo',
    label: 'Apply with 1-step undo',
    detail: 'Saves a hidden backup bookmark before writing anything.',
    output: 'Backup saved. Undo reverses this cleanly if nothing changed.',
  },
];

const QUICK_TERMS = [
  {
    term: 'Reflog',
    plain: 'Your browser history, but for saved project checkpoints on your laptop.',
  },
  {
    term: 'Sandbox copy',
    plain: 'A throwaway duplicate where fixes are test-driven before your real files change.',
  },
  {
    term: 'Backup ref',
    plain: 'A quiet bookmark saved before writing so undo can walk straight back home.',
  },
  {
    term: 'Fingerprint',
    plain: 'A wax seal that stops apply automatically if files changed since preview.',
  },
];

type Props = {
  onNavigate: (pageId: PageId) => void;
};

export function HomeShowcase({ onNavigate }: Props) {
  const [stepIdx, setStepIdx] = useState(1);
  const [termIdx, setTermIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  // Gently cycle through the 4 recovery steps so the preview stays alive after the intro animation.
  useEffect(() => {
    if (paused) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setInterval(() => {
      setStepIdx((prev) => (prev + 1) % STEPS.length);
    }, 3600);
    return () => window.clearInterval(id);
  }, [paused]);

  const activeStep = STEPS[stepIdx] ?? STEPS[0];
  const activeTerm = QUICK_TERMS[termIdx] ?? QUICK_TERMS[0];

  const progressPct = ((stepIdx + 1) / STEPS.length) * 100;
  const ringCircumference = 2 * Math.PI * 26;

  return (
    <div className="relative">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-[2rem]"
      >
        <div className="kw-halo-glow h-full w-full blur-2xl" />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-stretch">
        {/* Left tray: Interactive recovery step list with live golden progress stream */}
        <div
          className="kw-tray lg:col-span-5 flex flex-col"
          onMouseEnter={() => setPaused(true)}
          onMouseLeave={() => setPaused(false)}
          onFocus={() => setPaused(true)}
          onBlur={() => setPaused(false)}
        >
          <div className="kw-card flex-1 p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-2">
                  <span className="kw-pulse-dot h-2 w-2 rounded-full bg-[#e7bd64]" aria-hidden="true" />
                  <p className="text-xs font-medium text-[#f7e6c4]">How recovery works</p>
                </div>
                <span className="font-mono text-xs text-zinc-400 tabular-nums">
                  Step {stepIdx + 1} of {STEPS.length}
                </span>
              </div>

              {/* Animated branch-flow SVG echoing the golden strand backdrop */}
              <div className="rounded-lg border border-[#fff0d7]/10 bg-[#0e0904]/60 px-3 py-2.5 overflow-hidden">
                <svg viewBox="0 0 360 36" className="w-full h-7" aria-hidden="true">
                  <defs>
                    <linearGradient id="kwFlowGold" x1="0" y1="0" x2="1" y2="0">
                      <stop offset="0%" stopColor="#a56e36" stopOpacity="0.4" />
                      <stop offset="50%" stopColor="#f7e6c4" stopOpacity="1" />
                      <stop offset="100%" stopColor="#e7bd64" stopOpacity="0.9" />
                    </linearGradient>
                    <filter id="kwNodeGlow" x="-60%" y="-60%" width="220%" height="220%">
                      <feGaussianBlur stdDeviation="2.5" result="blur" />
                      <feMerge>
                        <feMergeNode in="blur" />
                        <feMergeNode in="SourceGraphic" />
                      </feMerge>
                    </filter>
                  </defs>
                  {/* Base main branch + rescue fork */}
                  <path
                    d="M 18 22 L 122 22 C 154 22 158 10 190 10 L 342 10"
                    fill="none"
                    stroke="rgba(255,240,215,0.14)"
                    strokeWidth="2"
                  />
                  <path
                    d="M 18 22 L 342 22"
                    fill="none"
                    stroke="rgba(255,240,215,0.1)"
                    strokeWidth="1.5"
                    strokeDasharray="4 4"
                  />
                  {/* Traveling golden energy pulse along the rescue path */}
                  <path
                    d="M 18 22 L 122 22 C 154 22 158 10 190 10 L 342 10"
                    fill="none"
                    stroke="url(#kwFlowGold)"
                    strokeWidth="2.2"
                    className="kw-flow-path"
                  />
                  {[
                    { cx: 18, cy: 22 },
                    { cx: 122, cy: 22 },
                    { cx: 230, cy: 10 },
                    { cx: 342, cy: 10 },
                  ].map((pt, i) => {
                    const active = i === stepIdx;
                    const reached = i <= stepIdx;
                    return (
                      <g key={i}>
                        {active && (
                          <circle
                            cx={pt.cx}
                            cy={pt.cy}
                            r="8"
                            fill="rgba(231,189,100,0.28)"
                            filter="url(#kwNodeGlow)"
                          />
                        )}
                        <circle
                          cx={pt.cx}
                          cy={pt.cy}
                          r={active ? 4.5 : 3.2}
                          fill={active ? '#fff6e0' : reached ? '#e7bd64' : '#3a2e1e'}
                          stroke={reached ? '#f7e6c4' : 'rgba(255,240,215,0.2)'}
                          strokeWidth="1"
                        />
                      </g>
                    );
                  })}
                </svg>
                <div className="mt-1 h-0.5 w-full overflow-hidden rounded-full bg-[#fff0d7]/10">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#a56e36] via-[#e7bd64] to-[#fff6e0] transition-[width] duration-500 ease-out"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>

              <div className="space-y-1.5" role="tablist" aria-label="Recovery steps">
                {STEPS.map((step, idx) => {
                  const active = idx === stepIdx;
                  const done = idx < stepIdx;
                  return (
                    <button
                      key={step.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setStepIdx(idx)}
                      className={`kw-press w-full flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e7bd64] ${
                        active
                          ? 'bg-[#e7bd64]/16 text-[#fff6e6] border-[#e7bd64]/45 font-medium shadow-[0_0_20px_rgba(231,189,100,0.14)]'
                          : 'border-transparent text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900'
                      }`}
                    >
                      {done || active ? (
                        <CheckCircle2
                          className={`h-4 w-4 shrink-0 ${
                            active ? 'text-[#f7e6c4]' : 'text-emerald-400'
                          }`}
                          aria-hidden="true"
                        />
                      ) : (
                        <Circle className="h-4 w-4 shrink-0 text-zinc-300" aria-hidden="true" />
                      )}
                      <span className="truncate">{step.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div
              key={activeStep.id}
              className="kw-page-enter rounded-lg border border-[#e7bd64]/22 bg-[#0e0904]/65 p-3.5 space-y-1"
              aria-live="polite"
            >
              <p className="text-xs text-[#e6d7be] leading-relaxed">{activeStep.detail}</p>
              <p className="text-xs font-medium text-[#e7bd64]">{activeStep.output}</p>
            </div>
          </div>
        </div>

        {/* Middle tray: Safety posture readout with glowing golden arc gauge */}
        <div className="kw-tray lg:col-span-4 flex flex-col">
          <div className="kw-card flex-1 p-5 flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-zinc-500">Safety posture</p>
                <ShieldCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
              </div>

              <div className="flex items-center gap-4">
                <div className="relative h-16 w-16 shrink-0">
                  <svg viewBox="0 0 64 64" className="h-full w-full -rotate-90" aria-hidden="true">
                    <defs>
                      <linearGradient id="kwSafetyArc" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#6ee7b7" />
                        <stop offset="55%" stopColor="#e7bd64" />
                        <stop offset="100%" stopColor="#fff6e0" />
                      </linearGradient>
                    </defs>
                    <circle
                      cx="32"
                      cy="32"
                      r="26"
                      fill="none"
                      stroke="rgba(255,240,215,0.1)"
                      strokeWidth="4.5"
                    />
                    <circle
                      cx="32"
                      cy="32"
                      r="26"
                      fill="none"
                      stroke="url(#kwSafetyArc)"
                      strokeWidth="4.5"
                      strokeLinecap="round"
                      strokeDasharray={ringCircumference}
                      strokeDashoffset={0}
                      style={{ filter: 'drop-shadow(0 0 6px rgba(231,189,100,0.45))' }}
                    />
                  </svg>
                  <span className="absolute inset-0 flex items-center justify-center font-mono text-xs font-semibold text-[#f7e6c4]">
                    100%
                  </span>
                </div>

                <div>
                  <div className="text-4xl font-semibold tracking-tight text-zinc-950 tabular-nums">
                    12 / 12
                  </div>
                  <p className="text-[11px] font-medium text-emerald-400">
                    All layout guards armed
                  </p>
                </div>
              </div>

              <p className="text-xs leading-relaxed text-zinc-600">
                Repository layout checks run before any temporary copy is created. Unsupported
                setups are refused instead of guessed.
              </p>
            </div>

            <div className="space-y-2.5 border-t border-zinc-100 pt-4 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-600">Guided recovery screens</span>
                <span className="font-mono font-medium text-zinc-900 tabular-nums">6</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-600">Destructive commands run</span>
                <span className="font-mono font-medium text-emerald-400 tabular-nums">0</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-600">Runtime AI or cloud uploads</span>
                <span className="font-mono font-medium text-emerald-400 tabular-nums">0</span>
              </div>
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate('coverage')}
                  className="kw-press inline-flex items-center gap-1.5 text-xs font-medium text-[#e7bd64] hover:text-[#f7e6c4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e7bd64]"
                >
                  Review all safety checks
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right tray: Quick plain-English translator + offline badge */}
        <div className="kw-tray lg:col-span-3 flex flex-col gap-1.5">
          <div className="kw-card p-5 flex-1 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <p className="text-xs font-medium text-zinc-500">Plain-English translator</p>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_TERMS.map((item, idx) => {
                  const active = idx === termIdx;
                  return (
                    <button
                      key={item.term}
                      type="button"
                      onClick={() => setTermIdx(idx)}
                      className={`kw-press rounded-md border px-2.5 py-1 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e7bd64] ${
                        active
                          ? 'border-[#e7bd64]/60 bg-[#e7bd64]/18 text-[#f7e6c4] shadow-[0_0_16px_rgba(231,189,100,0.18)]'
                          : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50'
                      }`}
                    >
                      {item.term}
                    </button>
                  );
                })}
              </div>
              <p
                key={activeTerm.term}
                className="kw-page-enter text-xs leading-relaxed text-zinc-700"
              >
                {activeTerm.plain}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('glossary')}
              className="kw-press inline-flex items-center gap-1.5 text-xs font-medium text-[#e7bd64] hover:text-[#f7e6c4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e7bd64]"
            >
              Browse full glossary
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="kw-card px-4 py-3 flex items-center gap-2.5 text-xs text-zinc-600">
            <Lock className="h-3.5 w-3.5 text-[#e7bd64] shrink-0" aria-hidden="true" />
            <span>100% offline CLI on your laptop</span>
          </div>
        </div>
      </div>
    </div>
  );
}
