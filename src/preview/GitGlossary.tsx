import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { GLOSSARY_TERMS, type GlossaryCategory } from './sections_data';

type Filter = 'All' | GlossaryCategory;

const FILTERS: Filter[] = ['All', 'Basics', 'Recovery', 'Safety'];

type Props = {
  showTechnical: boolean;
};

export function GitGlossary({ showTechnical }: Props) {
  const [category, setCategory] = useState<Filter>('All');
  const [query, setQuery] = useState('');

  const items = useMemo(() => {
    const q = query.trim().toLowerCase();
    return GLOSSARY_TERMS.filter((entry) => {
      if (category !== 'All' && entry.category !== category) {
        return false;
      }
      if (!q) {
        return true;
      }
      return (
        entry.term.toLowerCase().includes(q) ||
        entry.plainMeaning.toLowerCase().includes(q) ||
        entry.analogy.toLowerCase().includes(q) ||
        entry.keptworkConnection.toLowerCase().includes(q) ||
        (entry.techExample?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [category, query]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div
          className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1"
          role="tablist"
          aria-label="Filter glossary terms by category"
        >
          {FILTERS.map((item) => {
            const active = item === category;
            return (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setCategory(item)}
                className={`whitespace-nowrap shrink-0 rounded-md px-3.5 py-2 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item}
              </button>
            );
          })}
        </div>

        <div className="relative w-full sm:w-64">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            name="glossary-search"
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search a Git word (e.g. reflog)…"
            aria-label="Search Git glossary terms"
            className="w-full rounded-lg border border-zinc-200 bg-white py-2 pl-9 pr-3 text-xs text-zinc-900 placeholder:text-zinc-400 focus-visible:border-[#0f5f7a] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[#0f5f7a]/30"
          />
        </div>
      </div>

      {items.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-8 text-center text-sm text-slate-500">
          No glossary words match &ldquo;{query}&rdquo;. Clear the search box to see all terms.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {items.map((entry) => (
            <article
              key={entry.term}
              className="rounded-xl border border-slate-200 bg-white p-5 space-y-2.5 flex flex-col"
            >
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-sm font-semibold text-zinc-950">{entry.term}</h2>
                <span className="text-[11px] font-medium text-zinc-500 shrink-0">
                  {entry.category}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-slate-700">{entry.plainMeaning}</p>
              <p className="text-xs leading-relaxed text-slate-500">
                <span className="font-medium text-slate-700">Think of it like:</span> {entry.analogy}
              </p>
              <p className="text-xs leading-relaxed text-[#0f5f7a] mt-auto pt-2 border-t border-slate-100">
                {entry.keptworkConnection}
              </p>
              {showTechnical && entry.techExample && (
                <code className="block rounded bg-slate-100 px-2.5 py-1.5 font-mono text-[11px] text-slate-700 overflow-x-auto">
                  {entry.techExample}
                </code>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
