import { useState } from 'react';
import { Moon, ShieldCheck, Sun } from 'lucide-react';
import { HOSTILE_REPORT_CARDS, NORMAL_REPORT_CARDS } from './sections_data';

type Props = {
  showTechnical: boolean;
};

export function ReportPreview({ showTechnical }: Props) {
  const [darkTheme, setDarkTheme] = useState(false);
  const [hostileMode, setHostileMode] = useState(false);

  const cards = hostileMode ? HOSTILE_REPORT_CARDS : NORMAL_REPORT_CARDS;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 rounded-lg bg-slate-200/70 p-1" role="tablist" aria-label="Choose sample report data">
          <button
            type="button"
            role="tab"
            aria-selected={!hostileMode}
            onClick={() => setHostileMode(false)}
            className={`whitespace-nowrap shrink-0 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
              !hostileMode ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Normal project
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={hostileMode}
            onClick={() => setHostileMode(true)}
            className={`whitespace-nowrap shrink-0 rounded-md px-3.5 py-1.5 text-xs font-medium transition-colors ${
              hostileMode ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Hostile commit text (safety test)
          </button>
        </div>

        <button
          type="button"
          onClick={() => setDarkTheme((prev) => !prev)}
          className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
        >
          {darkTheme ? (
            <>
              <Sun className="h-3.5 w-3.5 text-amber-600" aria-hidden="true" />
              Light report
            </>
          ) : (
            <>
              <Moon className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
              Dark report
            </>
          )}
        </button>
      </div>

      <div
        className={`kw-report-paper rounded-xl border overflow-hidden transition-colors ${
          darkTheme
            ? 'border-[#2e3744] bg-[#12161c] text-[#e6ebf2]'
            : 'border-[#d7dce3] bg-[#f6f7f9] text-[#1c2430]'
        }`}
      >
        <div
          className={`flex flex-wrap items-center justify-between gap-2 border-b px-5 py-2.5 text-[11px] font-mono ${
            darkTheme
              ? 'border-[#2e3744] bg-[#1a2029] text-[#9aa6b8]'
              : 'border-[#d7dce3] bg-white text-[#5a6678]'
          }`}
        >
          <span>keptwork-report.html · Single offline file (no internet or scripts)</span>
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            {showTechnical ? "CSP: default-src 'none'; style-src 'unsafe-inline';" : 'Safe text escaping on'}
          </span>
        </div>

        <div className="p-5 md:p-6 space-y-4">
          <div
            className={`pb-3 border-b-2 ${
              darkTheme ? 'border-[#2e3744]' : 'border-[#d7dce3]'
            }`}
          >
            <h3 className="text-lg font-bold tracking-tight">Keptwork Rehearsal Report</h3>
            <p className={`text-xs mt-1 ${darkTheme ? 'text-[#9aa6b8]' : 'text-[#5a6678]'}`}>
              Rehearsed on isolated copies — your repository has not been changed.
            </p>
          </div>

          <div className="space-y-4">
            {cards.map((card) => (
              <article
                key={card.planId}
                className={`rounded-lg p-4 md:p-5 space-y-4 ${
                  darkTheme ? 'bg-[#1a2029]' : 'bg-white'
                } ${
                  card.recommended
                    ? darkTheme
                      ? 'border-2 border-[#56b6d6]'
                      : 'border-2 border-[#0f5f7a]'
                    : darkTheme
                      ? 'border border-[#2e3744]'
                      : 'border border-[#d7dce3]'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p
                      className={`text-[11px] font-semibold uppercase tracking-wide ${
                        darkTheme ? 'text-[#9aa6b8]' : 'text-[#5a6678]'
                      }`}
                    >
                      Plan {card.planNum}
                    </p>
                    <h4 className="text-base font-semibold mt-0.5">{card.title}</h4>
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs font-semibold">
                    {card.recommended && (
                      <span
                        className={`rounded px-2 py-0.5 border ${
                          darkTheme
                            ? 'bg-[#252d39] text-[#56b6d6] border-[#56b6d6]'
                            : 'bg-[#eef1f5] text-[#0f5f7a] border-[#0f5f7a]'
                        }`}
                      >
                        Recommended
                      </span>
                    )}
                    <span
                      className={`rounded px-2 py-0.5 border ${
                        darkTheme
                          ? 'bg-[#142c1e] text-[#7dcea0] border-[#7dcea0]'
                          : 'bg-[#e8f5ee] text-[#145a32] border-[#145a32]'
                      }`}
                    >
                      Goal met
                    </span>
                  </div>
                </div>

                <dl className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
                  <div>
                    <dt className={darkTheme ? 'text-[#9aa6b8]' : 'text-[#5a6678]'}>Branch</dt>
                    <dd className="font-mono mt-0.5 break-all">{card.branch}</dd>
                  </div>
                  {showTechnical && (
                    <>
                      <div>
                        <dt className={darkTheme ? 'text-[#9aa6b8]' : 'text-[#5a6678]'}>Target</dt>
                        <dd className="font-mono mt-0.5">{card.target}</dd>
                      </div>
                      <div>
                        <dt className={darkTheme ? 'text-[#9aa6b8]' : 'text-[#5a6678]'}>Plan ID</dt>
                        <dd className="font-mono mt-0.5">{card.planId}</dd>
                      </div>
                    </>
                  )}
                </dl>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-3 text-xs">
                  <div
                    className={`rounded-md border p-3 ${
                      darkTheme
                        ? 'bg-[#142c1e] border-[#2e5c40] text-[#7dcea0]'
                        : 'bg-[#e8f5ee] border-[#b7e1c7] text-[#145a32]'
                    }`}
                  >
                    <p className="font-semibold mb-1.5">Kept ({card.kept.length})</p>
                    <ul className="list-disc pl-4 space-y-0.5 font-mono break-all">
                      {card.kept.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>

                  <div
                    className={`rounded-md border p-3 ${
                      darkTheme
                        ? 'bg-[#252d39] border-[#2e3744] text-[#e6ebf2]'
                        : 'bg-[#f6f7f9] border-[#d7dce3] text-[#1c2430]'
                    }`}
                  >
                    <p className="font-semibold mb-1.5">Added / Changed ({card.changed.length})</p>
                    <ul className="list-disc pl-4 space-y-0.5 font-mono break-all">
                      {card.changed.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>

                  <div
                    className={`rounded-md border p-3 ${
                      darkTheme
                        ? 'bg-[#341816] border-[#6b302c] text-[#f1948a]'
                        : 'bg-[#fdedec] border-[#f5c6c2] text-[#78281f]'
                    }`}
                  >
                    <p className="font-semibold mb-1.5">Lost ({card.lost.length})</p>
                    <p>{card.lost.length === 0 ? 'None' : card.lost.join(', ')}</p>
                  </div>
                </div>

                <div
                  className={`rounded-md border p-3 text-xs space-y-2 ${
                    darkTheme ? 'border-[#2e3744]' : 'border-[#d7dce3]'
                  }`}
                >
                  <p className="font-semibold">Who is affected</p>
                  {card.affected.length === 0 ? (
                    <p className={darkTheme ? 'text-[#9aa6b8]' : 'text-[#5a6678]'}>
                      No affected teammate commits found as of last fetch.
                    </p>
                  ) : (
                    card.affected.map((group) => (
                      <div key={group.author} className="space-y-1">
                        <p className="font-semibold break-all">
                          {group.author} ({group.commits.length})
                        </p>
                        <ul className="list-disc pl-4 space-y-1 break-all">
                          {group.commits.map((c) => (
                            <li key={c.sha}>
                              {showTechnical && <code className="mr-1.5 font-mono">{c.sha}</code>}
                              <span>{c.subject}</span>{' '}
                              <span className={darkTheme ? 'text-[#9aa6b8]' : 'text-[#5a6678]'}>
                                ({c.time}
                                {c.pushed ? ', pushed' : ''})
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))
                  )}
                </div>

                {card.diffs && card.diffs.length > 0 && (
                  <div className="space-y-2">
                    <p className={`text-xs font-semibold ${darkTheme ? 'text-[#e6ebf2]' : 'text-[#1c2430]'}`}>
                      File changes (click to expand before / after diff)
                    </p>
                    {card.diffs.map((file) => (
                      <details
                        key={file.path}
                        className={`rounded-md border overflow-hidden text-xs ${
                          darkTheme ? 'border-[#2e3744] bg-[#12161c]' : 'border-[#d7dce3] bg-[#f6f7f9]'
                        }`}
                      >
                        <summary
                          className={`cursor-pointer select-none flex flex-wrap items-center justify-between gap-2 px-3 py-2 font-mono ${
                            darkTheme ? 'bg-[#252d39] text-[#e6ebf2]' : 'bg-[#eef1f5] text-[#1c2430]'
                          }`}
                        >
                          <span className="truncate font-medium">{file.path}</span>
                          <span className="inline-flex items-center gap-2 shrink-0 text-[11px]">
                            <span className="uppercase opacity-65">{file.status}</span>
                            <span className={darkTheme ? 'text-[#7dcea0]' : 'text-[#145a32]'}>+{file.added}</span>
                            <span className={darkTheme ? 'text-[#f1948a]' : 'text-[#78281f]'}>-{file.removed}</span>
                          </span>
                        </summary>
                        <div className="overflow-x-auto font-mono text-[11px] leading-relaxed">
                          <div
                            className={`px-3 py-1 ${
                              darkTheme ? 'bg-[#1a2029] text-[#9aa6b8]' : 'bg-white text-[#5a6678]'
                            }`}
                          >
                            {file.header}
                          </div>
                          {file.lines.map((line, lIdx) => {
                            const rowClass =
                              line.kind === 'add'
                                ? darkTheme
                                  ? 'bg-[#142c1e] text-[#b8e8cb]'
                                  : 'bg-[#e8f5ee] text-[#145a32]'
                                : line.kind === 'del'
                                  ? darkTheme
                                    ? 'bg-[#341816] text-[#f5b7b1]'
                                    : 'bg-[#fdedec] text-[#78281f]'
                                  : darkTheme
                                    ? 'text-[#c8d1de]'
                                    : 'text-[#344054]';
                            return (
                              <div
                                key={lIdx}
                                className={`grid grid-cols-[2.25rem_2.25rem_1rem_1fr] px-2 whitespace-pre ${rowClass}`}
                              >
                                <span className="text-right pr-2 opacity-50 select-none">
                                  {line.oldLine ?? ''}
                                </span>
                                <span className="text-right pr-2 opacity-50 select-none">
                                  {line.newLine ?? ''}
                                </span>
                                <span className="opacity-70 select-none">
                                  {line.kind === 'add' ? '+' : line.kind === 'del' ? '-' : ' '}
                                </span>
                                <span>{line.text}</span>
                              </div>
                            );
                          })}
                        </div>
                      </details>
                    ))}
                  </div>
                )}

                {card.warnings.length > 0 && (
                  <div
                    className={`rounded-md border p-3 text-xs ${
                      darkTheme
                        ? 'bg-[#332711] border-[#6b5324] text-[#f5cba7]'
                        : 'bg-[#fef5e7] border-[#f4d8a8] text-[#7e5109]'
                    }`}
                  >
                    <p className="font-semibold mb-1">Warnings</p>
                    <ul className="list-disc pl-4 space-y-0.5">
                      {card.warnings.map((w) => (
                        <li key={w}>{w}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </article>
            ))}
          </div>
        </div>
      </div>

      <p className="text-xs text-slate-500">
        Mirrors the real <code className="font-mono text-slate-700">renderReport()</code> output
        style. Rendered declaratively with escaped text — hostile tags never run.
      </p>
    </div>
  );
}
