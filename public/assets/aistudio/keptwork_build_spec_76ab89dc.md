# Keptwork: complete build specification

Version 3, 30 December 2026. This is the single source of truth. It replaces the earlier plan files.
**Nothing is built yet.** Anyone (human or AI agent) starting work must read sections 1–4 first.

---

## 1. Project

**Keptwork** is a command-line tool that helps student teams find lost Git work, see what each fix keeps and destroys, and apply one safely.

**Pitch:** "Find what you lost, see who a fix affects, then apply it safely."

**User:** a student in a group coding project who has just lost work, possibly the night before a deadline, and knows only basic Git.

### Hackathon facts

Sources: [rules](https://www.cosmohacks.com/rules.html), [rubric](https://www.cosmohacks.com/judging.html), [Devpost](https://cosmohacks.devpost.com/)

| Item | Value |
|---|---|
| Event | Cosmo Hacks 2026, College+ division |
| Theme | Tech for Student & Community Life |
| Build window | 19 Dec 2026 10:00 AM CST to 18 Jan 2027 4:00 PM CST |
| Deadline in IST | **19 January 2027, 3:30 AM**. Team target: submit 17 January |
| Scoring | Creativity, Functionality, Technical, Impact and theme fit, Presentation: 20 each |
| Tie-breaks | Impact, then Functionality, then Technical |
| Bonus | 3 points per workshop (up to 21 per earlier notes) |
| Required | Public GitHub repo with history, 2–3 min video (say division first), AI use disclosed, team can explain code |

---

## 2. Rules for any agent or teammate

### Do
1. Work only on your own files (section 8). Change a shared type only with owner A's agreement.
2. Test only on throwaway repos made by `test/fixtures`.
3. Write the test with the feature. A task without a passing test is not done.
4. Commit small changes often, with clear messages.
5. Record AI help in `docs/AI_USE.md` (tool, what it did, who checked it).
6. Explain every merged change to its human owner; they must be able to explain it to judges.
7. Report what failed or was not tested. Never write "done" or "safe" without a test.

### Do not
1. Do not add an LLM, AI API, server, account, database or telemetry.
2. Do not run the tool or experiments on a real repository, including this project's own.
3. Do not run Git through a shell string. Pass an argument array.
4. Do not use `reset --hard`, `clean`, `push`, `gc`, `prune`, `stash pop/drop` or any `--force` in product code. `reset --hard` is allowed only in fixtures.
5. Do not write to the user's repository outside `apply`, `undo` and `save`.
6. Do not copy the original repo's config or hooks into a sandbox.
7. Do not copy code from other projects.
8. Do not claim "never damages your repo", "recovers everything" or "first of its kind".
9. Do not add features outside section 5.
10. Do not push to GitHub or merge to `main` without the human owner's approval.

---

## 3. Scope

| Level | ID | Feature |
|---|---|---|
| Core | F1 | Safety check with a reason for each refusal |
| Core | F2 | Find lost commits and deleted branches |
| Core | F3 | Rehearse fixes on isolated copies: kept, changed, lost |
| Core | F4 | Apply with state check and backup; undo |
| Core | F5 | HTML report and `demo` command |
| Wow | F6 | Staged File Rescue |
| Wow | F7 | Who Is Affected |
| Wow | F8 | Group message |
| Stretch | F9 | Restore current branch after a reset |
| Stretch | F10 | Move commits off the wrong branch |
| Stretch | F11 | Safety Net: `keptwork save` |
| Stretch | F12 | Guess First in practice mode |

Start a stretch item only when all Core and Wow tests pass on Windows, macOS and Linux.

**Not in scope:** merge, rebase or stash recovery, fixing conflicts, force-push recovery from the server, GUI app, editor plugin.

### About "AI/ML"
The product contains **no AI or ML at run time**. Person D owns the closest thing to it: the search, ranking and pattern-detection logic, written as fixed, testable rules. Do not describe it as AI.

---

## 4. Workflow

```mermaid
flowchart TD
    A[keptwork] --> B{F1: safe to copy?}
    B -- No --> C[Explain and stop]
    B -- Yes --> D[What did you lose?]
    D -->|Commits or branch| E[F2: search history]
    D -->|Files| F[F6: search staged contents]
    D -->|Not sure| G[Timeline: pick when it was fine]
    G --> E
    F --> H[Preview, pick, save to new folder]
    E --> I[F3: rehearse each fix on a copy]
    I --> J[Report: kept, changed, lost, affected]
    J --> K{Apply?}
    K -- No --> L[Exit]
    K -- Yes --> M{State unchanged?}
    M -- No --> I
    M -- Yes --> N[Confirm, backup, apply, verify]
    N --> O[Undo option and group message]
```

### Screens, in order
1. **Check:** "Checking your project. Nothing will be changed."
2. **Question:** "What did you lose?" 1 Commits · 2 A branch · 3 Files · 4 Not sure
3. **Pick:** a numbered list with message, time, author and changed files.
4. **Compare:** recommended fix first; others under "Compare".
5. **Confirm:** show exactly what will change; user types the branch name.
6. **Done:** what was verified, how to undo, group message.

---

## 5. Commands

| Command | Behaviour |
|---|---|
| `keptwork` | Guided flow. Writes only temporary files |
| `keptwork apply <plan-id>` | Applies a rehearsed plan after checks |
| `keptwork undo` | Reverses the last apply if nothing changed since |
| `keptwork demo` | Builds a broken repo in a temp folder and runs the flow |
| `keptwork practice` | Same, user-driven (F12 adds guessing) |
| `keptwork save` | F11 |

Exit codes: `0` success, `1` error, `2` refused (unsupported), `3` state changed, rehearse again.

---

## 6. Git rules (the safety core)

Require **Git 2.32 or newer** and **Node 22 or newer**.

### 6.1 Running Git
All calls go through `src/core/git.ts`:
- arguments as an array, no shell;
- remove every inherited `GIT_*` variable;
- add `--no-optional-locks -c core.hooksPath=<empty dir> -c core.fsmonitor=false -c merge.autostash=false`;
- in sandboxes, also set `GIT_CONFIG_NOSYSTEM=1` and `GIT_CONFIG_GLOBAL=<empty file>`;
- time limit on every call.

### 6.2 Safety check (F1): refuse when
Linked worktree; `core.worktree` set; bare repo; submodules; Git LFS or any `filter=` attribute; object alternates; shallow clone; SHA-256 repo; merge, rebase, cherry-pick or bisect in progress; symlinks leaving the folder; over the size limit (start with 500 MB of files to copy, then measure and adjust).

### 6.3 Sandbox
- New owner-only temp folder, one copy **per plan**.
- Copy `.git` **except** `config` and `hooks/`; copy tracked files and non-ignored untracked files. Keep `logs/` (the reflog).
- Write a new minimal config. Carry over only the effective values of `core.autocrlf`, `eol`, `filemode`, `ignorecase`, `symlinks`, `precomposeunicode`, read from the original before isolating.
- Delete on exit and clean leftovers on next start.

### 6.4 State fingerprint
Hash of: current branch and HEAD ID; all refs except `refs/keptwork/`; `git ls-files -s`; content of modified tracked and non-ignored untracked files. Stored with each plan; recomputed before apply and undo.

### 6.5 Plans

| Plan | Apply | Undo |
|---|---|---|
| New branch at lost commit (F2) | `git update-ref refs/heads/NAME SHA <40 zeros>` | `git update-ref -d refs/heads/NAME SHA` (refuse if checked out) |
| Restore after reset (F9) | confirm current branch, then `git merge --ff-only --no-overwrite-ignore SHA` | confirm branch and tip, **ignored-file check**, then `git reset --keep OLD` |
| Wrong branch (F10) | `git switch -c NEW`; only if it succeeds, `git update-ref refs/heads/OLD BASE TIP` | `git update-ref refs/heads/OLD TIP BASE`, `git switch OLD`, `git update-ref -d refs/heads/NEW TIP` |

- Validate names with `git check-ref-format --branch`.
- Before any apply, write `refs/keptwork/backup/<id>` and a journal file in `.git/keptwork/`.
- If history diverged, offer only "new branch".
- If `git branch -r --contains` shows the commit was pushed, F10 creates the new branch only and does not move the old one.
- **Ignored-file check:** list files that the target commit would add (`git diff --name-only --diff-filter=A CURRENT TARGET`). If any exists on disk untracked, refuse and name it.

The quick fix `git reset --hard` may be shown with its losses. It can never be applied.

### 6.6 Finding work
- Commits: HEAD reflog first, then `git fsck --unreachable --no-reflogs`. Run in the sandbox.
- Staged files (F6): `git fsck --unreachable` (**without** `--no-reflogs`), keep blobs, read with `git cat-file -p`. Names are not recovered by this method. Save only into a new folder. Binary: show size only.

### 6.7 Who Is Affected (F7)
For each branch a plan moves: `git rev-list NEWTIP..OLDTIP`, grouped by author. Mark commits still reachable from another ref. Show the last fetch time when known. Say "none found as of last fetch", never "nobody is affected".

### 6.8 Safety Net (F11)
Temporary index (`GIT_INDEX_FILE`) → `git add -A` → `write-tree` → `commit-tree` → `refs/keptwork/snap/<time>`. The real index must stay byte-identical. Skip ignored files, `.env*`, `*.pem`, `*.key`; list what was saved. Restore into a new folder. Never push these refs.

### 6.9 Tested so far
Tried as raw Git commands on Linux, Git 2.43:

| Behaviour | Result |
|---|---|
| `merge --ff-only` overwrites an ignored file | Yes, unless `--no-overwrite-ignore` |
| `reset --keep` overwrites an ignored file | **Yes. Hence the ignored-file check** |
| `reset --keep` with staged and unstaged edits | Edits kept, staging lost. Tell the user |
| `update-ref` with old value refuses a moved ref | Yes |
| Wrong-branch apply and undo sequence | Worked |
| Running the second wrong-branch line after the first fails | Commit left on no branch. Never do this |
| `git status` rewrites the index | Yes; `--no-optional-locks` prevents it |
| Staged, uncommitted file found after `reset --hard` | Yes, without its name |
| Snapshot with temporary index | Index unchanged |

**Not tested:** Windows, macOS, sandbox copying, fingerprint, the ignored-file check itself. The tool does not exist yet.

---

## 7. Stack and layout

TypeScript, Node, system Git, a prompt library, Vitest, GitHub Actions (Windows, macOS, Linux). Report is one static HTML file with inline CSS, no React. MIT licence. Package name `keptwork` had no npm package on 29 December; check again.

```
keptwork/
  src/
    core/       types.ts git.ts gate.ts sandbox.ts fingerprint.ts   (A, foundation)
    apply/      apply.ts undo.ts journal.ts                          (A)
    rehearse/   plans.ts checks.ts affected.ts                       (B)
    cli/        main.ts flow.ts demo.ts practice.ts message.ts save.ts (C)
    find/       commits.ts rank.ts timeline.ts blobs.ts              (D)
    ui/         theme.ts text.ts report.ts                           (D)
  site/         replay page                                          (D, data from C)
  test/         fixtures/ (A) and one folder per module owner
  docs/         DESIGN_LOG.md AI_USE.md TRIALS.md
```

---

## A. FOUNDATION (separate from the feature work)

**Owner: A. Dates: 30 December to 1 January. Everyone else depends on this.**
This is the groundwork only. A's feature tasks are listed separately in section 8.

| ID | Task | Done when |
|---|---|---|
| A-F1 | Repo, TypeScript, lint, test runner, licence, README skeleton | `npm test` passes on a clean clone |
| A-F2 | CI on three systems | A green run on all three |
| A-F3 | `types.ts` (below) | B, C, D have reviewed it |
| A-F4 | `git.ts` wrapper per 6.1 | Test shows a planted hook and fsmonitor do not run |
| A-F5 | Fixtures: lost commit, deleted branch, staged file, wrong branch, teammate commits, ignored file, hostile config | Each is built by one function |
| A-F6 | Stubs for every module returning fake data | `keptwork` runs end to end with fake data |
| A-F7 | `gate.ts` per 6.2 | One test per refusal; original repo unchanged |
| A-F8 | `sandbox.ts` and `fingerprint.ts` per 6.3–6.4 | Copy keeps reflog; any edit changes the fingerprint |

A-F1 to A-F6 are due **31 December** so others can start. Until then B, C and D write tests and designs.

### Shared types
```ts
type Commit = { sha: string; author: string; time: number; subject: string; files: string[]; pushed: boolean };
type Candidate = { commit: Commit; source: 'reflog' | 'unreachable'; branchHint?: string; reason: string };
type PlanKind = 'new-branch' | 'restore' | 'wrong-branch';
type Plan = { id: string; kind: PlanKind; target: string; branch: string; base?: string; recommended: boolean; fingerprint: string };
type Result = { plan: Plan; goalMet: boolean; kept: string[]; changed: string[]; lost: string[];
                affected: { author: string; commits: Commit[] }[]; warnings: string[] };
type RescuedFile = { sha: string; size: number; binary: boolean; preview: string; guess: string };
```

### Module contracts

| Function | Owner | Used by |
|---|---|---|
| `checkRepo(path): {ok, reasons[]}` | A | C |
| `makeSandbox(path)`, `fingerprint(path)` | A | B, D |
| `findCandidates(sandbox): Candidate[]` | D | C |
| `findStagedFiles(sandbox): RescuedFile[]` | D | C |
| `buildPlans(candidate): Plan[]`, `rehearse(plan): Result` | B | C |
| `applyPlan(plan)`, `undoLast()` | A | C |
| `renderReport(results): html` | D | C |
| `groupMessage(result): string` | C | — |

---

## 8. Work by person

Role fit: A, B, C are full stack; D is AI/ML and UI. If your product designer is not D, swap labels so UI sits with the person best at it, or pair them with D.

### A: safety and apply (after foundation)
| ID | Task | Due | Done when |
|---|---|---|---|
| A1 | `apply.ts` for new-branch | 4 Jan | Name clash refused; changed state exits 3 |
| A2 | `journal.ts`, backup refs, `undo.ts` | 8 Jan | Apply then undo restores the same refs; interrupted apply is reported |
| A3 | Hostile-repo and ignored-file tests | 11 Jan | All pass on three systems |
| A4 | Apply/undo for F9, F10 (stretch) | 14 Jan | Every row of 6.5 tested |

### B: rehearsal engine
| ID | Task | Due | Done when |
|---|---|---|---|
| B1 | Plan and rehearse new-branch | 4 Jan | Result correct on lost-commit fixture |
| B2 | Checks: reachability, file hashes, `git fsck`, goal met | 7 Jan | A broken plan is reported as failed |
| B3 | Deleted-branch plan; kept/changed/lost wording data | 8 Jan | Correct on fixture |
| B4 | `affected.ts` (F7) | 11 Jan | Correct authors on teammate fixture; stale warning shown |
| B5 | Restore and wrong-branch plans (stretch) | 14 Jan | Pushed case does not move old branch |

### C: CLI and user flow
| ID | Task | Due | Done when |
|---|---|---|---|
| C1 | Prompt flow from section 4, using stubs | 3 Jan | All screens reachable |
| C2 | Wire real modules for lost commit | 4 Jan | **Milestone: one real recovery end to end** |
| C3 | `demo` and `practice` | 10 Jan | One command from a clean machine |
| C4 | `message.ts` (F8) | 11 Jan | Message matches the actual result |
| C5 | Packaging for `npx`; README install steps | 14 Jan | Fresh install works on three systems |
| C6 | `save` (F11) and Guess First (F12), stretch | 14 Jan | 6.8 tests pass |

### D: finding logic ("AI/ML" role) and UI
| ID | Task | Due | Done when |
|---|---|---|---|
| D1 | `commits.ts`: reflog and unreachable search | 3 Jan | Finds the fixture commits |
| D2 | `rank.ts`: order candidates by fixed rules (reset or deletion events first, then recency), with a `reason` | 5 Jan | Right commit ranked first on all fixtures; rules documented |
| D3 | `timeline.ts`: reflog in plain words | 8 Jan | No Git jargon on the main line |
| D4 | `blobs.ts` (F6): previews, keyword search, type guess | 10 Jan | Staged file found and saved to a new folder |
| D5 | UI: `theme.ts`, `text.ts` terminal design | 8 Jan | Readable without colour; control characters stripped |
| D6 | UI: `report.ts` HTML report | 11 Jan | All repo text escaped; hostile names tested; readable on a phone |
| D7 | UI: replay page, labelled "recorded" | 14 Jan | Opens in a private window |

### Shared

| Task | Lead | Dates |
|---|---|---|
| Student trials (6–8 people, consent, sample repos, no names published) | D, with C | 12–14 Jan |
| README, related work, limits | B | 13–16 Jan |
| Video | D, everyone appears or narrates | 15–16 Jan |
| Workshops and forms | Everyone | All month |
| Submission | A | 17 Jan |

---

## 9. Schedule and checkpoints

| Date (IST) | Must be true | If not |
|---|---|---|
| 31 Dec | Skeleton and stubs merged | A gets help from B |
| 4 Jan | One real lost-commit recovery, end to end | **Switch to QueryBreaker** |
| 8 Jan | Deleted branch and undo work | Drop all stretch items |
| 11 Jan | F6, F7, F8 work | Drop F8, then F7 |
| 14 Jan | Three systems green; trials done | Cut whatever fails |
| 16 Jan | Feature freeze, README, video done | Fixes only |
| 17 Jan | Submitted; all links checked in a private window | — |

**Git workflow:** one branch per task (`a/gate`, `d/rank`), pull request into `main`, one other person reviews, tests green before merge.

---

## 10. Testing and definition of done

A task is done only when: tests pass on three systems; the original fixture repo is unchanged unless the task is apply, undo or save; errors show a plain message; the owner can explain the code.

Before release, run every row of 6.9 as an automated test, plus: hostile commit messages and file names, an interrupted apply, a state change between rehearsal and apply, and Windows line endings.

---

## 11. Flaws and limits

| Flaw | What we do |
|---|---|
| Files never staged or saved cannot be recovered | Say so on screen and in the video |
| Rescued files lose names | Previews and search |
| Git can delete old unreachable work | Say "found" or "not found"; promise nothing |
| Many repo types refused | Explain each refusal |
| Small gap between state check and apply | Expected old values, backups; ask to close other Git apps |
| Undo of a restore can unstage edits | Warn before undo |
| Teammate data only as fresh as last fetch | Label it |
| A copy is not a security sandbox | For your own repos only |
| Needs Node and Git | State it; provide replay page |
| Similar tools exist | Credit them; claim the combination |
| Demand unproven | Report trial results, including failures |

**Related work:** [git-rehearse](https://github.com/maximalcode/git-rehearse) (rehearse, apply, undo), [git rescue](https://github.com/shravya-venkiteela/git-rescue), [git-recover-index](https://github.com/pendashteh/git-recover-index), [git-undo](https://github.com/Anish0099/git-undo), [git-rescue-cli](https://pypi.org/project/git-rescue-cli/).

**Estimated score if Core and Wow work:** about 80/100 before bonus. This is a role-played estimate, not a promise of winning.

---

## 12. Video and submission

| Time | Shot |
|---|---|
| 0:00–0:10 | "College/University division", team, problem |
| 0:10–0:40 | A file that was never committed is lost, then returns |
| 0:40–1:40 | Lost commit: compare fixes, who is affected, apply, undo |
| 1:40–2:00 | Change a file; apply refuses |
| 2:00–2:40 | How it works, tests, trial results, AI use |
| 2:40–2:55 | Limits and related work |

Film only features that work.

- [ ] Public repo with regular commits from all four
- [ ] README: purpose, install, what works, limits, credits
- [ ] AI use disclosed, including idea selection and this plan
- [ ] Every member on Discord and Devpost with division and country
- [ ] Each member can explain their modules
- [ ] Workshop forms sent
- [ ] Video 2–3 minutes and opens in a private window

---

## 13. How to hand this to an agent

> "Read `keptwork_build_spec.md`. You are working for person **[A/B/C/D]**. Do only task **[ID]**. Follow sections 2 and 6. Touch only that person's files. Write the tests, run them, and report what passed, what failed and what you did not test. Do not push or merge."
