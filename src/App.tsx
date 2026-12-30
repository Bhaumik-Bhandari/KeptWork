import { lazy, Suspense, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Code2,
  FileText,
  FlaskConical,
  Home,
  Laptop,
  Layers,
  LogOut,
  Menu,
  Scale,
  Search,
  ShieldCheck,
  Terminal,
  X,
} from 'lucide-react';
import {
  CLI_COMMANDS,
  KNOWN_LIMITS,
  SAFETY_RULES,
  SCENARIOS,
  type ScenarioId,
} from './preview/data';
import { AmbientGoldBackdrop } from './preview/AmbientGoldBackdrop';
import { LoginGate, type LocalSession } from './preview/LoginGate';
import { getPageMeta, NAV_GROUPS, PAGES, parsePageFromHash, type PageId } from './preview/pages';

const HomeShowcase = lazy(() =>
  import('./preview/HomeShowcase').then((m) => ({ default: m.HomeShowcase })),
);
const CoverageMatrix = lazy(() =>
  import('./preview/CoverageMatrix').then((m) => ({ default: m.CoverageMatrix })),
);
const FeatureGuide = lazy(() =>
  import('./preview/FeatureGuide').then((m) => ({ default: m.FeatureGuide })),
);
const GitGlossary = lazy(() =>
  import('./preview/GitGlossary').then((m) => ({ default: m.GitGlossary })),
);
const KeptworkVsAi = lazy(() =>
  import('./preview/KeptworkVsAi').then((m) => ({ default: m.KeptworkVsAi })),
);
const PlanCompare = lazy(() =>
  import('./preview/PlanCompare').then((m) => ({ default: m.PlanCompare })),
);
const QuickSearch = lazy(() =>
  import('./preview/QuickSearch').then((m) => ({ default: m.QuickSearch })),
);
const RepoPlayground = lazy(() =>
  import('./preview/RepoPlayground').then((m) => ({ default: m.RepoPlayground })),
);
const ReportPreview = lazy(() =>
  import('./preview/ReportPreview').then((m) => ({ default: m.ReportPreview })),
);
const LocalRepoPanel = lazy(() =>
  import('./preview/LocalRepoPanel').then((m) => ({ default: m.LocalRepoPanel })),
);
const TerminalWalkthrough = lazy(() =>
  import('./preview/TerminalWalkthrough').then((m) => ({ default: m.TerminalWalkthrough })),
);

const SESSION_KEY = 'keptwork.localSession';

function loadSession(): LocalSession | null {
  if (typeof window === 'undefined') return null;
  // Local `keptwork ui` bridge opens directly on 127.0.0.1 with a session CSRF token.
  if (
    (window.location.hostname === '127.0.0.1' || window.location.hostname === 'localhost') &&
    window.location.hash.includes('token=')
  ) {
    return { email: 'local-repo@127.0.0.1', signedInAt: new Date().toISOString() };
  }
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LocalSession>;
    if (typeof parsed.email === 'string' && parsed.email.length > 0) {
      return { email: parsed.email, signedInAt: parsed.signedInAt || '' };
    }
    return null;
  } catch {
    return null;
  }
}

const OVERVIEW_PAGES = PAGES.filter((p) => p.id !== 'home');

function PageIcon({ id, className }: { id: PageId; className?: string }) {
  switch (id) {
    case 'home':
      return <Home className={className} aria-hidden="true" />;
    case 'live':
      return <Laptop className={className} aria-hidden="true" />;
    case 'playground':
      return <FlaskConical className={className} aria-hidden="true" />;
    case 'vs-ai':
      return <Scale className={className} aria-hidden="true" />;
    case 'report':
      return <FileText className={className} aria-hidden="true" />;
    case 'glossary':
      return <BookOpen className={className} aria-hidden="true" />;
    case 'features':
      return <Layers className={className} aria-hidden="true" />;
    case 'walkthrough':
      return <Terminal className={className} aria-hidden="true" />;
    case 'plans':
      return <Code2 className={className} aria-hidden="true" />;
    case 'coverage':
      return <ShieldCheck className={className} aria-hidden="true" />;
  }
}

export default function App() {
  const [session, setSession] = useState<LocalSession | null>(() => loadSession());
  const [activePage, setActivePage] = useState<PageId>(() =>
    typeof window === 'undefined' ? 'home' : parsePageFromHash(window.location.hash),
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [scenarioId, setScenarioId] = useState<ScenarioId>('lost-commit');
  const [stepIndex, setStepIndex] = useState(0);
  const [showTechnical, setShowTechnical] = useState(false);

  const handleLogin = (nextSession: LocalSession) => {
    setSession(nextSession);
    try {
      window.localStorage.setItem(SESSION_KEY, JSON.stringify(nextSession));
    } catch {
      // Ignore storage quota issues in restricted preview environments.
    }
  };

  const handleSignOut = () => {
    setSession(null);
    setMobileMenuOpen(false);
    try {
      window.localStorage.removeItem(SESSION_KEY);
    } catch {
      // Ignore storage access issues.
    }
  };

  useEffect(() => {
    const handleHashChange = () => {
      setActivePage(parsePageFromHash(window.location.hash));
      setMobileMenuOpen(false);
      window.scrollTo({ top: 0, behavior: 'auto' });
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  useEffect(() => {
    const handleShortcut = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, []);

  // Delegated pointer-tracked golden spotlight across every .kw-card on all pages.
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let rafId = 0;
    let lastEvent: PointerEvent | null = null;
    const apply = () => {
      rafId = 0;
      const e = lastEvent;
      if (!e) return;
      const target = e.target;
      if (!(target instanceof Element)) return;
      const card = target.closest('.kw-card');
      if (!(card instanceof HTMLElement)) return;
      const rect = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${e.clientX - rect.left}px`);
      card.style.setProperty('--my', `${e.clientY - rect.top}px`);
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return;
      lastEvent = e;
      if (!rafId) rafId = window.requestAnimationFrame(apply);
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const navigate = (pageId: PageId) => {
    const meta = getPageMeta(pageId);
    setActivePage(pageId);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
    if (window.location.hash !== meta.hash) {
      window.location.hash = meta.hash;
    }
  };

  const pageMeta = getPageMeta(activePage);
  const currentIndex = PAGES.findIndex((p) => p.id === activePage);
  const prevPage = currentIndex > 0 ? PAGES[currentIndex - 1] : null;
  const nextPage =
    currentIndex >= 0 && currentIndex < PAGES.length - 1 ? PAGES[currentIndex + 1] : null;

  if (!session) {
    return <LoginGate onLogin={handleLogin} />;
  }

  return (
    <div className="kw-dark-scope min-h-screen flex flex-col bg-[#0e0904] text-[#f5f4f7] relative overflow-x-clip">
      <AmbientGoldBackdrop
        variant={activePage === 'home' ? 'full' : 'crown'}
        scrimClassName={
          activePage === 'home'
            ? 'bg-[radial-gradient(ellipse_70%_58%_at_50%_34%,rgba(14,9,4,0.52)_0%,rgba(14,9,4,0.68)_58%,rgba(14,9,4,0.86)_100%)] sm:bg-[radial-gradient(ellipse_62%_58%_at_50%_34%,rgba(14,9,4,0.38)_0%,rgba(14,9,4,0.6)_55%,rgba(14,9,4,0.84)_100%)]'
            : 'bg-[rgba(14,9,4,0.8)]'
        }
      />

      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-full focus:bg-[#e7bd64] focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-[#141008]"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-30 border-b border-[#fff0d7]/10 bg-[#0e0904]/75 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 sm:px-6 py-3.5">
          <div className="flex items-center gap-6 min-w-0">
            <a
              href="#/"
              translate="no"
              onClick={(e) => {
                e.preventDefault();
                navigate('home');
              }}
              className="inline-flex items-center gap-2.5 text-base font-medium tracking-tight text-[#f5f4f7] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e7bd64] rounded-md"
            >
              <svg viewBox="0 0 28 18" className="w-6 h-4 shrink-0" aria-hidden="true">
                <defs>
                  <linearGradient id="kwNavGold" x1="0" x2="1">
                    <stop offset="0" stopColor="#f4d898" />
                    <stop offset="1" stopColor="#c8913f" />
                  </linearGradient>
                </defs>
                <path
                  d="M3 17 9 1h3L6 17zM10 17 16 1h3l-6 16zM17 17 23 1h3l-6 16z"
                  fill="url(#kwNavGold)"
                />
              </svg>
              <span>Keptwork</span>
            </a>

            <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-1">
              {PAGES.slice(1, 6).map((page) => {
                const active = page.id === activePage;
                return (
                  <a
                    key={page.id}
                    href={page.hash}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate(page.id);
                    }}
                    aria-current={active ? 'page' : undefined}
                    className={`kw-press whitespace-nowrap shrink-0 rounded-full px-3 py-1.5 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e7bd64] ${
                      active
                        ? 'bg-[#e7bd64]/18 text-[#f7e6c4] border border-[#e7bd64]/35'
                        : 'text-[#f5f4f7]/70 hover:bg-[#fff0d7]/8 hover:text-[#f5f4f7] border border-transparent'
                    }`}
                  >
                    {page.navLabel}
                  </a>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Quick search"
              className="kw-press inline-flex items-center gap-2 rounded-full border border-[#fff0d7]/12 bg-[#fff0d7]/5 px-2.5 sm:px-3 py-1.5 text-xs text-[#f5f4f7]/70 hover:bg-[#fff0d7]/10 hover:text-[#f5f4f7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e7bd64]"
            >
              <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden md:inline whitespace-nowrap">Quick search…</span>
              <kbd className="hidden sm:inline-block rounded border border-[#fff0d7]/15 bg-[#0e0904]/60 px-1.5 py-0.5 font-mono text-[10px] text-[#f5f4f7]/55">
                ⌘&nbsp;K
              </kbd>
            </button>

            <button
              type="button"
              onClick={() => setShowTechnical((prev) => !prev)}
              aria-pressed={showTechnical}
              className={`kw-press inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-full border px-2.5 sm:px-3 py-1.5 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e7bd64] ${
                showTechnical
                  ? 'border-[#e7bd64]/50 bg-[#e7bd64]/16 text-[#f7e6c4]'
                  : 'border-[#fff0d7]/12 bg-[#fff0d7]/5 text-[#f5f4f7]/80 hover:bg-[#fff0d7]/10'
              }`}
            >
              <Code2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">
                {showTechnical ? 'Showing Git commands' : 'Show Git commands'}
              </span>
              <span className="sm:hidden">{showTechnical ? 'Git on' : 'Git off'}</span>
            </button>

            <button
              type="button"
              onClick={handleSignOut}
              title={`Sign out (${session.email})`}
              aria-label="Sign out"
              className="kw-press hidden sm:inline-flex items-center justify-center rounded-full border border-[#fff0d7]/12 bg-[#fff0d7]/5 p-1.5 text-[#f5f4f7]/70 hover:bg-[#fff0d7]/10 hover:text-[#f5f4f7] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e7bd64]"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-page-nav"
              aria-label={mobileMenuOpen ? 'Close page menu' : 'Open page menu'}
              className="kw-press lg:hidden inline-flex items-center justify-center rounded-full border border-[#fff0d7]/12 bg-[#fff0d7]/5 p-1.5 text-[#f5f4f7]/80 hover:bg-[#fff0d7]/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e7bd64]"
            >
              {mobileMenuOpen ? (
                <X className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Menu className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <nav
            id="mobile-page-nav"
            aria-label="Mobile navigation"
            className="kw-dialog-enter lg:hidden border-t border-[#fff0d7]/10 bg-[#151210]/95 backdrop-blur-md px-5 py-4 overscroll-contain max-h-[75vh] overflow-y-auto"
          >
            <div className="space-y-4">
              {NAV_GROUPS.map((group) => (
                <div key={group} className="space-y-1.5">
                  <p className="px-2 text-xs font-medium text-[#f5f4f7]/50">{group}</p>
                  <div className="grid grid-cols-2 gap-1">
                    {PAGES.filter((p) => p.group === group).map((page) => {
                      const active = page.id === activePage;
                      return (
                        <a
                          key={page.id}
                          href={page.hash}
                          onClick={(e) => {
                            e.preventDefault();
                            navigate(page.id);
                          }}
                          aria-current={active ? 'page' : undefined}
                          className={`kw-press flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e7bd64] ${
                            active
                              ? 'bg-[#e7bd64] text-[#141008]'
                              : 'text-[#f5f4f7]/75 hover:bg-[#fff0d7]/8'
                          }`}
                        >
                          <PageIcon id={page.id} className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">{page.navLabel}</span>
                        </a>
                      );
                    })}
                  </div>
                </div>
              ))}
              <div className="border-t border-[#fff0d7]/10 pt-3">
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="kw-press w-full inline-flex items-center justify-center gap-1.5 rounded-full border border-[#fff0d7]/15 px-3 py-2 text-xs font-medium text-[#f5f4f7]/80 hover:bg-[#fff0d7]/10"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sign out</span>
                </button>
              </div>
            </div>
          </nav>
        )}
      </header>

      <main id="main-content" className="relative z-10 flex-1 w-full">
        {activePage === 'home' ? (
          <div>
            <section className="relative">
              <div className="kw-hero-enter mx-auto max-w-7xl px-5 sm:px-6 pt-16 md:pt-24 pb-14 space-y-14">
                <div className="mx-auto max-w-3xl text-center space-y-5">
                  <h1 className="text-balance text-4xl font-semibold tracking-[-0.03em] text-[#f5f4f7] sm:text-5xl lg:text-[3.5rem] leading-[1.08]">
                    An undo button and safety preview for{' '}
                    <span className="kw-gold-shimmer">student coding projects</span>
                  </h1>
                  <p className="text-pretty mx-auto max-w-2xl text-base leading-relaxed text-[#f5f4f7]/74">
                    {pageMeta.description} No Git commands or AI calls run inside this browser page.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                    <button
                      type="button"
                      onClick={() => navigate('playground')}
                      className="kw-press kw-btn-sheen inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#f7e6c4] via-[#f2ce7e] to-[#e7bd64] px-6 py-2.5 text-sm font-semibold text-[#141008] hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e7bd64]"
                    >
                      Open Playground
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('vs-ai')}
                      className="kw-press inline-flex items-center rounded-full border border-[#e7bd64]/28 bg-[#151210]/72 backdrop-blur-sm px-6 py-2.5 text-sm font-medium text-[#f7e6c4] hover:border-[#e7bd64]/55 hover:bg-[#e7bd64]/12 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e7bd64]"
                    >
                      Why Not Just Ask AI?
                    </button>
                  </div>
                </div>

                <Suspense
                  fallback={
                    <div className="kw-tray">
                      <div className="kw-card p-6 text-center text-xs text-[#f5f4f7]/60">
                        Loading preview…
                      </div>
                    </div>
                  }
                >
                  <HomeShowcase onNavigate={navigate} />
                </Suspense>
              </div>
            </section>

            <div className="mx-auto max-w-7xl px-5 sm:px-6" aria-hidden="true">
              <div className="kw-beam-line" />
            </div>

            <section className="mx-auto max-w-7xl px-5 sm:px-6 pb-16 pt-12 space-y-6">
              <div className="max-w-xl space-y-1.5">
                <h2 className="text-2xl font-semibold tracking-tight text-[#f5f4f7]">
                  Browse every page
                </h2>
                <p className="text-sm text-[#f5f4f7]/65">
                  Each part of Keptwork lives on its own page so nothing feels crowded.
                </p>
              </div>

              <div className="kw-tray">
                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-4">
                  {OVERVIEW_PAGES.map((page, idx) => (
                    <a
                      key={page.id}
                      href={page.hash}
                      onClick={(e) => {
                        e.preventDefault();
                        navigate(page.id);
                      }}
                      style={{ animationDelay: `${idx * 45}ms` }}
                      className="kw-card kw-card-lift kw-stagger-item kw-press group p-5 flex flex-col justify-between gap-4 hover:border-[#e7bd64]/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e7bd64]"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#fff0d7]/8 text-[#e7bd64] border border-[#e7bd64]/15 group-hover:bg-[#e7bd64]/18 group-hover:shadow-[0_0_16px_rgba(231,189,100,0.22)] transition-shadow">
                            <PageIcon id={page.id} className="h-4 w-4" />
                          </span>
                          <span className="text-xs text-[#f5f4f7]/45">{page.group}</span>
                        </div>
                        <h3 className="text-sm font-semibold text-[#f5f4f7] group-hover:text-[#f7e6c4] transition-colors">
                          {page.navLabel}
                        </h3>
                        <p className="text-xs leading-relaxed text-[#f5f4f7]/65">{page.summary}</p>
                      </div>
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-[#e7bd64]">
                        Open
                        <ArrowRight
                          className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1"
                          aria-hidden="true"
                        />
                      </span>
                    </a>
                  ))}
                </div>
              </div>
            </section>
          </div>
        ) : (
          <div className="mx-auto max-w-7xl px-5 sm:px-6 py-10 md:py-14 grid grid-cols-1 gap-8 lg:grid-cols-[240px_minmax(0,1fr)] items-start">
            <aside
              aria-label="Workspace pages"
              className="hidden lg:block sticky top-20 kw-tray"
            >
              <div className="rounded-xl bg-[#151210]/85 border border-[#fff0d7]/10 p-3 space-y-5">
                {NAV_GROUPS.map((group) => (
                  <div key={group} className="space-y-1">
                    <p className="px-2.5 pb-1 text-xs font-medium text-[#f5f4f7]/45">{group}</p>
                    {PAGES.filter((p) => p.group === group).map((page) => {
                      const active = page.id === activePage;
                      return (
                        <a
                          key={page.id}
                          href={page.hash}
                          onClick={(e) => {
                            e.preventDefault();
                            navigate(page.id);
                          }}
                          aria-current={active ? 'page' : undefined}
                          className={`kw-press flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e7bd64] ${
                            active
                              ? 'bg-[#e7bd64]/18 text-[#f7e6c4] border border-[#e7bd64]/35'
                              : 'text-[#f5f4f7]/72 hover:bg-[#fff0d7]/8 hover:text-[#f5f4f7] border border-transparent'
                          }`}
                        >
                          <PageIcon
                            id={page.id}
                            className={`h-3.5 w-3.5 shrink-0 ${
                              active ? 'text-[#e7bd64]' : 'text-[#f5f4f7]/40'
                            }`}
                          />
                          <span className="truncate">{page.navLabel}</span>
                        </a>
                      );
                    })}
                  </div>
                ))}

                <div className="border-t border-[#fff0d7]/10 pt-3 px-1">
                  <button
                    type="button"
                    onClick={() => setSearchOpen(true)}
                    className="kw-press w-full flex items-center justify-between gap-2 rounded-lg border border-[#fff0d7]/12 bg-[#0e0904]/60 px-2.5 py-1.5 text-xs text-[#f5f4f7]/65 hover:bg-[#fff0d7]/8 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e7bd64]"
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Search className="h-3 w-3" aria-hidden="true" />
                      Jump to…
                    </span>
                    <kbd className="font-mono text-[10px] text-[#f5f4f7]/45">⌘&nbsp;K</kbd>
                  </button>
                </div>
              </div>
            </aside>

            <div key={activePage} className="kw-page-enter min-w-0 space-y-8">
              <div className="space-y-3 border-b border-zinc-200 pb-6">
                <a
                  href="#/"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('home');
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#c9bc9f] hover:text-[#e7bd64] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e7bd64] rounded"
                >
                  <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  Back to overview
                </a>
                <div className="max-w-3xl space-y-1.5">
                  <h1 className="text-balance text-2xl sm:text-3xl font-bold tracking-[-0.025em] text-[#fff6e6]">
                    {pageMeta.title}
                  </h1>
                  <p className="text-pretty text-sm sm:text-base leading-relaxed text-[#c9bc9f]">
                    {pageMeta.description}
                  </p>
                </div>
              </div>

              <Suspense
                fallback={
                  <div className="kw-tray">
                    <div className="kw-card p-8 text-center text-xs text-[#f5f4f7]/60">
                      Loading page…
                    </div>
                  </div>
                }
              >
                {activePage === 'live' && <LocalRepoPanel />}

                {activePage === 'playground' && <RepoPlayground showTechnical={showTechnical} />}

                {activePage === 'vs-ai' && <KeptworkVsAi />}

                {activePage === 'report' && <ReportPreview showTechnical={showTechnical} />}

                {activePage === 'glossary' && <GitGlossary showTechnical={showTechnical} />}

                {activePage === 'features' && <FeatureGuide showTechnical={showTechnical} />}

                {activePage === 'walkthrough' && (
                  <TerminalWalkthrough
                    scenarios={SCENARIOS}
                    activeScenarioId={scenarioId}
                    stepIndex={stepIndex}
                    onSelectScenario={(id) => {
                      setScenarioId(id);
                      setStepIndex(0);
                    }}
                    onChangeStep={setStepIndex}
                    onRestart={() => {
                      setScenarioId('lost-commit');
                      setStepIndex(0);
                    }}
                  />
                )}

                {activePage === 'plans' && <PlanCompare showTechnical={showTechnical} />}

                {activePage === 'coverage' && (
                  <div className="space-y-8">
                    <CoverageMatrix showTechnical={showTechnical} />

                    {showTechnical && (
                      <div className="kw-tray">
                        <div className="kw-card overflow-hidden">
                          <div className="border-b border-[#fff0d7]/10 px-6 py-4">
                            <h2 className="text-base font-semibold text-[#fff6e6]">
                              CLI commands (spec section 5)
                            </h2>
                          </div>
                          <dl className="divide-y divide-[#fff0d7]/10 sm:grid sm:grid-cols-2 sm:divide-y-0">
                            {CLI_COMMANDS.map((item, idx) => (
                              <div
                                key={item.command}
                                className={`px-6 py-3.5 flex flex-col gap-1 border-[#fff0d7]/10 ${idx >= 2 ? 'sm:border-t' : ''} ${idx % 2 === 1 ? 'sm:border-l' : ''}`}
                              >
                                <dt
                                  translate="no"
                                  className="font-mono text-xs font-medium text-[#e7bd64]"
                                >
                                  {item.command}
                                </dt>
                                <dd className="text-xs text-[#c9bc9f]">{item.description}</dd>
                              </div>
                            ))}
                          </dl>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      <div className="kw-tray">
                        <div className="kw-card h-full p-6 space-y-4">
                          <h2 className="text-base font-semibold text-[#fff6e6]">
                            Safety guarantees built in
                          </h2>
                          <ul className="space-y-2.5 text-sm leading-relaxed text-[#e6d7be]">
                            {SAFETY_RULES.map((rule) => (
                              <li key={rule} className="flex gap-2.5">
                                <span className="font-mono text-xs text-emerald-300 shrink-0 pt-0.5">
                                  OK
                                </span>
                                <span>{rule}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>

                      <div className="kw-tray">
                        <div className="kw-card h-full p-6 space-y-4">
                          <h2 className="text-base font-semibold text-[#fff6e6]">
                            Known limits &amp; pending items
                          </h2>
                          <ul className="space-y-2.5 text-sm leading-relaxed text-[#e6d7be]">
                            {KNOWN_LIMITS.map((limit) => (
                              <li key={limit} className="flex gap-2.5">
                                <span className="font-mono text-xs text-[#e7bd64] shrink-0 pt-0.5">
                                  NOTE
                                </span>
                                <span>{limit}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </Suspense>

              <nav
                aria-label="Page pagination"
                className="flex flex-wrap items-center justify-between gap-4 border-t border-[#fff0d7]/12 pt-6"
              >
                {prevPage ? (
                  <button
                    type="button"
                    onClick={() => navigate(prevPage.id)}
                    className="kw-press inline-flex items-center gap-2 rounded-xl border border-[#fff0d7]/14 bg-[#171109]/80 px-4 py-2.5 text-xs font-medium text-[#f1e5cd] hover:border-[#e7bd64]/40 hover:bg-[#22190c] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e7bd64]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Previous: {prevPage.navLabel}</span>
                  </button>
                ) : (
                  <span />
                )}

                {nextPage && (
                  <button
                    type="button"
                    onClick={() => navigate(nextPage.id)}
                    className="kw-press kw-btn-sheen inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#f7e6c4] via-[#f2ce7e] to-[#e7bd64] px-4 py-2.5 text-xs font-semibold text-[#141008] hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e7bd64]"
                  >
                    <span>Next: {nextPage.navLabel}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </nav>
            </div>
          </div>
        )}
      </main>

      <footer className="relative z-10 border-t border-[#fff0d7]/10 bg-[#0e0904]/75 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 sm:px-6 py-5 text-xs text-[#b8a582]">
          <span>
            <span translate="no">Keptwork</span> — MIT License
            {showTechnical && (
              <>
                {' '}— Run locally with{' '}
                <code translate="no" className="font-mono text-[#f7e6c4]">
                  node dist-cli/src/cli/main.js demo
                </code>
              </>
            )}
          </span>
          <span>Recorded preview only — AI use disclosed in docs/AI_USE.md</span>
        </div>
      </footer>

      {searchOpen && (
        <Suspense fallback={null}>
          <QuickSearch open={searchOpen} onClose={() => setSearchOpen(false)} onNavigate={navigate} />
        </Suspense>
      )}
    </div>
  );
}
