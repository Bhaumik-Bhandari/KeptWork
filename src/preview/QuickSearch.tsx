import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, CornerDownLeft, FileCode2, LayoutGrid, Search, X } from 'lucide-react';
import { FEATURES } from './features';
import { PAGES, type PageId } from './pages';
import { GLOSSARY_TERMS } from './sections_data';

type SearchEntry = {
  id: string;
  title: string;
  subtitle: string;
  category: 'Pages' | 'Features' | 'Glossary';
  pageId: PageId;
  keywords: string;
};

const ALL_ENTRIES: SearchEntry[] = [
  ...PAGES.map((p) => ({
    id: `page-${p.id}`,
    title: p.navLabel,
    subtitle: p.summary,
    category: 'Pages' as const,
    pageId: p.id,
    keywords: `${p.navLabel} ${p.title} ${p.description} ${p.summary}`.toLowerCase(),
  })),
  ...FEATURES.map((f) => ({
    id: `feature-${f.id}`,
    title: `${f.id} — ${f.name}`,
    subtitle: f.shortDesc,
    category: 'Features' as const,
    pageId: 'features' as const,
    keywords: `${f.id} ${f.name} ${f.shortDesc} ${f.whatItIsFor}`.toLowerCase(),
  })),
  ...GLOSSARY_TERMS.map((g) => ({
    id: `term-${g.term}`,
    title: g.term,
    subtitle: g.plainMeaning,
    category: 'Glossary' as const,
    pageId: 'glossary' as const,
    keywords: `${g.term} ${g.plainMeaning} ${g.analogy} ${g.category} ${g.techExample}`.toLowerCase(),
  })),
];

function scoreEntry(entry: SearchEntry, q: string): number {
  const title = entry.title.toLowerCase();
  if (title === q) return 0;
  if (title.startsWith(q)) return 1;
  if (title.includes(q)) return 2;
  if (entry.subtitle.toLowerCase().includes(q)) return 3;
  return 4;
}

type Props = {
  open: boolean;
  onClose: () => void;
  onNavigate: (pageId: PageId) => void;
};

export function QuickSearch({ open, onClose, onNavigate }: Props) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return ALL_ENTRIES.slice(0, 9);
    }
    return ALL_ENTRIES.filter((entry) => entry.keywords.includes(q))
      .sort((a, b) => scoreEntry(a, q) - scoreEntry(b, q))
      .slice(0, 12);
  }, [query]);

  useEffect(() => {
    if (!open) {
      return;
    }
    setQuery('');
    setActiveIndex(0);
    const id = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => window.cancelAnimationFrame(id);
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (matches.length ? (prev + 1) % matches.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          matches.length ? (prev - 1 + matches.length) % matches.length : 0,
        );
      } else if (e.key === 'Enter' && matches[activeIndex]) {
        e.preventDefault();
        onNavigate(matches[activeIndex].pageId);
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, matches, activeIndex, onClose, onNavigate]);

  if (!open) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh] sm:pt-[15vh]"
      role="dialog"
      aria-modal="true"
      aria-label="Quick search"
    >
      <div
        className="kw-backdrop-enter fixed inset-0 bg-zinc-950/35 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="kw-dialog-enter relative z-10 w-full max-w-xl rounded-2xl bg-[#f4f4f6] p-1.5 shadow-xl border border-zinc-200/80">
        <div className="rounded-xl bg-white border border-zinc-200 overflow-hidden">
          <div className="flex items-center gap-3 border-b border-zinc-200 px-4 py-3">
            <Search className="h-4 w-4 text-zinc-400 shrink-0" aria-hidden="true" />
            <input
              ref={inputRef}
              type="search"
              name="quick-search"
              autoComplete="off"
              spellCheck={false}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIndex(0);
              }}
              placeholder="Jump to a page, feature, or Git word…"
              aria-label="Search pages, features, and glossary terms"
              className="w-full bg-transparent text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none appearance-none [&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden"
            />
            <button
              type="button"
              onClick={onClose}
              aria-label="Close quick search"
              className="kw-press rounded-md p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0f5f7a]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div
            className="max-h-[55vh] overflow-y-auto overscroll-contain p-2"
            role="listbox"
            aria-label="Search results"
          >
            {matches.length === 0 ? (
              <p className="px-3 py-8 text-center text-sm text-zinc-500">
                No results for “{query}”. Try searching “playground”, “reflog”, or “undo”.
              </p>
            ) : (
              matches.map((entry, idx) => {
                const selected = idx === activeIndex;
                const Icon =
                  entry.category === 'Pages'
                    ? LayoutGrid
                    : entry.category === 'Features'
                      ? FileCode2
                      : BookOpen;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    role="option"
                    aria-selected={selected}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => {
                      onNavigate(entry.pageId);
                      onClose();
                    }}
                    className={`kw-press flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#0f5f7a] ${
                      selected ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-700 hover:bg-zinc-50'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        selected ? 'text-[#0f5f7a]' : 'text-zinc-400'
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-medium truncate">{entry.title}</span>
                        <span className="text-[11px] text-zinc-400 shrink-0">
                          {entry.category}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-500 truncate mt-0.5">{entry.subtitle}</p>
                    </div>
                    {selected && (
                      <CornerDownLeft
                        className="h-3.5 w-3.5 text-zinc-400 shrink-0"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })
            )}
          </div>

          <div
            aria-live="polite"
            className="flex items-center justify-between border-t border-zinc-100 bg-zinc-50 px-4 py-2 text-[11px] text-zinc-500"
          >
            <span>
              {matches.length} {matches.length === 1 ? 'result' : 'results'}
            </span>
            <span className="hidden sm:inline">Use arrow keys, Enter to open, Esc to close</span>
          </div>
        </div>
      </div>
    </div>
  );
}
