import { useState, type FormEvent } from 'react';
import { ArrowRight, Eye, EyeOff, Lock, RotateCcw, ShieldCheck, Terminal } from 'lucide-react';
import { AmbientGoldBackdrop } from './AmbientGoldBackdrop';

export type LocalSession = {
  email: string;
  signedInAt: string;
};

type Props = {
  onLogin: (session: LocalSession) => void;
};

export function LoginGate({ onLogin }: Props) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Enter a valid email address to continue.');
      return;
    }
    if (password.trim().length < 4) {
      setError('Enter a password with at least 4 characters.');
      return;
    }
    setError('');
    onLogin({ email: trimmedEmail, signedInAt: new Date().toISOString() });
  };

  return (
    <div className="min-h-screen w-full bg-[#0e0904] text-[#f5f4f7] flex flex-col justify-between relative overflow-hidden">
      <AmbientGoldBackdrop
        variant="crown"
        scrimClassName="bg-[radial-gradient(ellipse_60%_62%_at_50%_46%,rgba(14,9,4,0.42)_0%,rgba(14,9,4,0.72)_58%,rgba(14,9,4,0.9)_100%)]"
      />

      <header className="relative z-10 flex items-center justify-between px-6 sm:px-10 py-6">
        <div
          translate="no"
          className="inline-flex items-center gap-2.5 text-sm font-medium tracking-tight text-[#f5f4f7]"
        >
          <svg viewBox="0 0 28 18" className="w-6 h-4 shrink-0" aria-hidden="true">
            <defs>
              <linearGradient id="kwLoginGold" x1="0" x2="1">
                <stop offset="0" stopColor="#f7e6c4" />
                <stop offset="1" stopColor="#c8913f" />
              </linearGradient>
            </defs>
            <path
              d="M3 17 9 1h3L6 17zM10 17 16 1h3l-6 16zM17 17 23 1h3l-6 16z"
              fill="url(#kwLoginGold)"
            />
          </svg>
          <span>Keptwork</span>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs text-[#f5f4f7]/55">
          <span className="kw-pulse-dot h-1.5 w-1.5 rounded-full bg-[#e7bd64]" aria-hidden="true" />
          Local preview access
        </span>
      </header>

      <main className="relative z-10 flex-1 flex items-center justify-center px-5 py-8">
        <div className="w-full max-w-md space-y-5 kw-hero-enter">
          <div className="text-center space-y-2.5 px-2">
            <h1 className="text-balance text-3xl sm:text-4xl font-semibold tracking-[-0.03em] leading-[1.1] text-[#f5f4f7]">
              Recover your work{' '}
              <span className="kw-gold-shimmer">without guessing</span>
            </h1>
            <p className="text-xs sm:text-sm leading-relaxed text-[#f5f4f7]/65">
              Sign in locally to open Keptwork&rsquo;s interactive playground, live repo bridge, diff previews, and rescue guides.
            </p>
          </div>

          <div className="kw-tray">
            <div className="kw-card p-6 sm:p-7 space-y-5">
              <div className="flex items-center justify-between gap-2 border-b border-[#fff0d7]/10 pb-3.5">
                <div className="inline-flex items-center gap-2 text-xs font-medium text-[#f7e6c4]">
                  <Lock className="h-3.5 w-3.5 text-[#e7bd64]" aria-hidden="true" />
                  <span>Browser sign-in</span>
                </div>
                <span className="text-[11px] text-[#f5f4f7]/45">Offline mode</span>
              </div>

              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
                <div className="space-y-1.5">
                  <label htmlFor="login-email" className="block text-xs font-medium text-[#f5f4f7]/82">
                    Email
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    spellCheck={false}
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (error) setError('');
                    }}
                    placeholder="student@school.edu"
                    className="w-full rounded-xl border border-[#fff0d7]/14 bg-[#0e0904]/80 px-3.5 py-2.5 text-sm text-[#f5f4f7] placeholder:text-[#f5f4f7]/35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e7bd64]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="login-password" className="block text-xs font-medium text-[#f5f4f7]/82">
                    Password
                  </label>
                  <div className="relative">
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => {
                        setPassword(e.target.value);
                        if (error) setError('');
                      }}
                      placeholder="Enter password"
                      className="w-full rounded-xl border border-[#fff0d7]/14 bg-[#0e0904]/80 pl-3.5 pr-10 py-2.5 text-sm text-[#f5f4f7] placeholder:text-[#f5f4f7]/35 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e7bd64]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-[#f5f4f7]/50 hover:text-[#f7e6c4] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e7bd64]"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" aria-hidden="true" />
                      ) : (
                        <Eye className="h-4 w-4" aria-hidden="true" />
                      )}
                    </button>
                  </div>
                </div>

                {error && (
                  <p role="alert" className="rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  className="kw-press kw-btn-sheen w-full inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#f7e6c4] via-[#f2ce7e] to-[#e7bd64] px-5 py-2.5 text-sm font-semibold text-[#141008] hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e7bd64]"
                >
                  <span>Sign in</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </form>

              <div className="border-t border-[#fff0d7]/10 pt-4 space-y-3">
                <button
                  type="button"
                  onClick={() =>
                    onLogin({ email: 'guest@local.preview', signedInAt: new Date().toISOString() })
                  }
                  className="kw-press w-full rounded-full border border-[#e7bd64]/28 bg-[#fff0d7]/5 px-4 py-2 text-xs font-medium text-[#f7e6c4] hover:border-[#e7bd64]/55 hover:bg-[#e7bd64]/12 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#e7bd64]"
                >
                  Continue as guest preview
                </button>
                <p className="text-[11px] leading-relaxed text-[#f5f4f7]/45 text-center">
                  Saved in this browser only — no external account server or database is connected.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center text-[11px] text-[#f5f4f7]/60">
            <div className="rounded-lg border border-[#fff0d7]/8 bg-[#151210]/60 px-2 py-2 flex flex-col items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
              <span>Sandbox tested</span>
            </div>
            <div className="rounded-lg border border-[#fff0d7]/8 bg-[#151210]/60 px-2 py-2 flex flex-col items-center gap-1">
              <RotateCcw className="h-3.5 w-3.5 text-[#e7bd64]" aria-hidden="true" />
              <span>1-step undo</span>
            </div>
            <div className="rounded-lg border border-[#fff0d7]/8 bg-[#151210]/60 px-2 py-2 flex flex-col items-center gap-1">
              <Terminal className="h-3.5 w-3.5 text-[#f7e6c4]" aria-hidden="true" />
              <span>Zero cloud AI</span>
            </div>
          </div>
        </div>
      </main>

      <footer className="relative z-10 px-6 sm:px-10 py-5 text-center text-[11px] text-[#f5f4f7]/42">
        <span translate="no">Keptwork</span> — Offline Git recovery &amp; safety preview
      </footer>
    </div>
  );
}
