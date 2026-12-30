# Design Log

Key architectural and safety decisions for Keptwork.

## 2026-12-29 — Initial Build

1. **No runtime AI / no server / no React in report:** Keptwork runs locally with Node.js 22+ and system Git 2.32+. Ranking (`src/find/rank.ts`) uses explicit, testable fixed rules rather than AI. HTML reports (`src/ui/report.ts`) are single self-contained files with inline CSS and a strict CSP (`default-src 'none'; style-src 'unsafe-inline';`).
2. **TypeScript 5.9.3 + ESLint flat config:** Pinned TypeScript to `5.9.3` (from the starter template's `7.1.2`) so `typescript-eslint` works cleanly across Windows, macOS, and Linux. Added custom ESLint rules banning `exec`/`execSync` imports and `shell: true`.
3. **Zero shell execution & hook isolation:** Every Git call routes through `src/core/git.ts`, strips inherited `GIT_*` environment variables, forces `--no-optional-locks`, points `core.hooksPath` at a real empty directory, and sets `core.fsmonitor=false` and `merge.autostash=false`.
4. **Sandbox isolation:** `src/core/sandbox.ts` copies `.git` except `config` and `hooks/` (preserving `logs/` reflog), writes a minimal `[core]` config carrying over only the 6 filesystem/line-ending keys, and cleans up on exit and on next startup.
5. **Ignored-file collision check on both apply and undo:** Because raw Git testing noted that `git reset --keep` can overwrite ignored files, `src/apply/apply.ts` checks `git diff --name-only --diff-filter=A` against untracked files on disk before `restore` apply AND before `restore` undo.
6. **Safety Net secret filtering:** `src/cli/save.ts` uses a temporary `GIT_INDEX_FILE` so the real `.git/index` stays byte-identical, and excludes `.env*`, `*.pem`, and `*.key` files when building snapshot commits under `refs/keptwork/snap/`.
7. **Companion recorded preview retained:** The interactive recorded CLI preview (`index.html`, `vite.config.ts`, `src/App.tsx`, `src/main.tsx`, `src/index.css`, `src/preview/`) is intentionally kept alongside the standalone CLI source and `site/index.html` replay page so judges and teammates can inspect the workflow directly without running Git in the browser.
