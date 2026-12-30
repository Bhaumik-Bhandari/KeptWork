# Keptwork Motion & Animation Guidelines

Synthesized from the attached `frontend-design` and `web-guidelines` skills and BoardUI visual cues.

## Principles
- **Restraint first**: One orchestrated page-load moment on the home hero; avoid repetitive fade-and-slide entrances on every card or continuous decorative loops.
- **Responsive to user actions**: Animate page switches, tab selections, the Quick Search (`⌘K`) dialog, and drawer open/close so users immediately see what changed.
- **Compositor-only**: Animate `transform` and `opacity` only. Never animate layout properties (`width`, `height`, `top`, `left`).
- **Explicit transitions**: Never use `transition: all`. Always list exact properties (e.g., `transition-[color,background-color,border-color,transform]`).
- **Interruptible & accessible**: Keep durations short (`150ms–280ms`, ease-out curves) and disable motion cleanly under `@media (prefers-reduced-motion: reduce)`.

## Tokens (defined in `src/index.css`)
- `--ease-out-smooth`: `cubic-bezier(0.22, 1, 0.36, 1)`
- `--dur-fast`: `150ms` (hover, focus, button press)
- `--dur-base`: `220ms` (page swap, panel reveal, dialog enter)
- `--dur-hero`: `420ms` (single home hero entrance)
- `.kw-hero-enter`: gentle opacity + `translateY(10px)` once on landing
- `.kw-page-enter`: crisp opacity + `translateY(6px)` on route change
- `.kw-dialog-enter`: subtle opacity + `scale(0.98)` for `⌘K` Quick Search
- `.kw-drawer-enter`: crisp slide/opacity for mobile navigation drawer
- `.kw-press`: subtle `active:scale-[0.985]` tactile press feedback on primary buttons
