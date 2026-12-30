import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { COVERAGE_ITEMS, type CoverageItem } from './data';

type FilterGroup = 'All' | CoverageItem['group'];

const FILTERS: FilterGroup[] = [
  'All',
  'Foundation',
  'Section A',
  'Section B',
  'Section C',
  'Section D',
  'Section 6.9',
];

export function CoverageMatrix({ showTechnical = false }: { showTechnical?: boolean }) {
  const [group, setGroup] = useState<FilterGroup>('All');
  const [query, setQuery] = useState('');

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return COVERAGE_ITEMS.filter((item) => {
      if (group !== 'All' && item.group !== group) {
        return false;
      }
      if (!q) {
        return true;
      }
      return (
        item.id.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.file.toLowerCase().includes(q) ||
        item.detail.toLowerCase().includes(q)
      );
    });
  }, [group, query]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div
          className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1"
          role="tablist"
          aria-label="Filter Keptwork specification tasks"
        >
          {FILTERS.map((item) => {
            const active = item === group;
            return (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setGroup(item)}
                className={`whitespace-nowrap shrink-0 rounded-md px-3.5 py-2 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f5f7a] ${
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
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter tasks or files"
            aria-label="Filter tasks or files"
            className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#0f5f7a] focus:outline-none"
          />
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <th className="py-3 pl-5 pr-3 whitespace-nowrap">ID</th>
              <th className="px-3 py-3 whitespace-nowrap">Scope</th>
              <th className="px-3 py-3">Item</th>
              {showTechnical && <th className="px-3 py-3 whitespace-nowrap">File</th>}
              <th className="py-3 pl-3 pr-5 whitespace-nowrap">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={showTechnical ? 5 : 4} className="px-5 py-8 text-center text-sm text-slate-500">
                  No tasks match &ldquo;{query}&rdquo;. Clear the search box to view all entries.
                </td>
              </tr>
            ) : (
              rows.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="py-3 pl-5 pr-3 font-mono text-xs font-medium text-slate-900 whitespace-nowrap tabular-nums">
                    {item.id}
                  </td>
                  <td className="px-3 py-3 text-xs text-slate-500 whitespace-nowrap">
                    {item.group}
                  </td>
                  <td className="px-3 py-3">
                    <div className="font-medium text-slate-900 text-xs">{item.title}</div>
                    <div className="text-xs text-slate-500 mt-0.5">{item.detail}</div>
                  </td>
                  {showTechnical && (
                    <td className="px-3 py-3 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                      {item.file}
                    </td>
                  )}
                  <td className="py-3 pl-3 pr-5 text-xs font-medium whitespace-nowrap">
                    <span
                      className={
                        item.status === 'Verified (Linux)' ? 'text-emerald-700' : 'text-amber-700'
                      }
                    >
                      {item.status}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
