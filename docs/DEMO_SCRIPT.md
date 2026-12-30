# Demo Video Script & Submission Checklist

Aligned with **section 12** of the Keptwork build specification (2–3 minutes total).
**Film only features that actually work.** Fill in real trial numbers after conducting `docs/TRIALS.md`.

## Shot list (2:55 total)

| Time | Shot | What to show / say |
|---|---|---|
| **0:00–0:10** | Opening | Say **"College/University division"** first, team name, and the problem: students losing Git work before a deadline and not knowing what a fix will destroy. |
| **0:10–0:40** | Staged file rescue (F6) | Run `keptwork` on a throwaway staged-file repo, pick option `3. Files`, search a keyword (even deep in the file), and save the blob into a brand-new folder. Remind viewers: files never staged or committed cannot be recovered, and filenames are not kept. |
| **0:40–1:40** | Lost commit flow (F1–F4, F7, F8) | Run `keptwork demo` (or `keptwork` on a throwaway repo): safety check passes → pick commit → show rehearsal results (kept, changed, lost, teammate impact as of last fetch, static HTML report) → type branch name to confirm → show backup ref, `keptwork undo`, and copyable group message. |
| **1:40–2:00** | State-change refusal | Rehearse a plan, modify a file in the throwaway repo, run `keptwork apply <plan-id>`, and show it refuses with exit code `3` instead of overwriting newer work. |
| **2:00–2:40** | How it works & evidence | Show the architecture briefly: argument-array Git wrapper (no shell), isolated temp sandbox without original config/hooks, deterministic ranking (no runtime AI), automated Vitest suite (65/65 passing on Linux), real CI status, real student trial results, and AI use log (`docs/AI_USE.md`). |
| **2:40–2:55** | Limits & related work | State honest limits (never-staged files, lost filenames, refused repo layouts, last-fetch staleness) and credit related tools (`git-rehearse`, `git rescue`, `git-recover-index`, `git-undo`, `git-rescue-cli`). |

## Final submission checklist (section 12)
- [ ] Public GitHub repo with regular commits from all team members
- [ ] Windows, macOS, and Linux CI workflow green (`.github/workflows/ci.yml`)
- [ ] Fresh-clone `npm install && npm run build:cli && npm test` verified
- [ ] `README.md` covers purpose, install, what works, limits, and credits
- [ ] `docs/AI_USE.md` disclosed accurately (including idea selection and planning)
- [ ] Every member registered on Discord and Devpost with division and country
- [ ] Each member can explain their own modules to judges
- [ ] Student trials completed and recorded honestly in `docs/TRIALS.md`
- [ ] Workshop forms submitted
- [ ] Demo video (2–3 min) uploaded and verified opening in a private window
