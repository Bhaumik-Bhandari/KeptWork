# Keptwork

> Find what you lost, see who a fix affects, then apply it safely.

Keptwork is a command-line tool that helps student teams find lost Git work, see what each fix keeps and destroys, and apply one safely.

## Requirements

- **Node.js** 22 or newer
- **Git** 2.32 or newer

## Install & Run

```bash
npm install
npm run build:cli
node dist-cli/src/cli/main.js demo
```

Or link locally:

```bash
npm link
keptwork --help
```

## Commands

| Command | Behaviour |
|---|---|
| `keptwork` | Guided 6-screen flow. Writes only temporary files until you confirm apply |
| `keptwork apply <plan-id>` | Applies a rehearsed plan after state fingerprint and safety checks |
| `keptwork undo` | Reverses the last apply if nothing changed since |
| `keptwork demo` | Builds a broken repo in a temp folder and runs check, find, rehearse, report, apply, and undo |
| `keptwork practice` | Throwaway practice repo with Guess First (F12) |
| `keptwork save` | Safety-net snapshot under `refs/keptwork/snap/*` without changing `.git/index` |

Exit codes: `0` success, `1` error, `2` refused (unsupported or invalid), `3` state changed (rehearse again).

## Development & Tests

```bash
npm run typecheck
npm run lint
npm test
npm run build:cli
```

All tests run on throwaway temporary repositories created by `test/fixtures/index.ts` — never on this repository.

## Project layout

```text
src/
  core/       types.ts git.ts gate.ts sandbox.ts fingerprint.ts   (A, foundation)
  apply/      apply.ts undo.ts journal.ts                          (A)
  rehearse/   plans.ts checks.ts affected.ts                       (B)
  cli/        main.ts flow.ts demo.ts practice.ts message.ts save.ts (C)
  find/       commits.ts rank.ts timeline.ts blobs.ts              (D)
  ui/         theme.ts text.ts report.ts                           (D)
site/         index.html (recorded demo replay)                    (D)
test/         fixtures/ and unit/integration tests per module owner
docs/         DESIGN_LOG.md AI_USE.md TRIALS.md DEMO_SCRIPT.md
```

## Safety rules

- Never runs Git through a shell string (enforced by ESLint rules in `eslint.config.js`).
- Strips inherited `GIT_*` variables and disables hooks, `fsmonitor`, and `merge.autostash`.
- Never copies original `.git/config` or `.git/hooks/` into sandboxes.
- Never executes `git reset --hard`, `clean`, `push`, `gc`, `prune`, `stash pop/drop`, or `--force` in product code.
- Writes backup refs (`refs/keptwork/backup/*`) and a journal under `.git/keptwork/` before any apply.
- Uses a temporary index for `keptwork save` and skips `.env*`, `*.pem`, and `*.key`.
- Contains **no AI, LLM, server, account, database, or telemetry** at runtime.

## Known limits

- Files that were never staged or saved cannot be recovered.
- Rescued staged files do not keep their original filenames.
- Git can delete old unreachable objects; Keptwork reports what is found or not found.
- Unsupported repo types (worktrees, `core.worktree`, bare repos, submodules, LFS/`filter=`, alternates, shallow clones, SHA-256 repos, operations in progress, escaping symlinks, repos over 500 MB) are refused with a reason.
- A sandbox copy is not a security boundary; use Keptwork only on your own repositories.
- Teammate impact data is only as fresh as your last `git fetch`.
- Undo of a `restore` uses `git reset --keep`, which keeps file edits but unstages staged changes.
- Automated tests have been run on Linux in this environment only; Windows and macOS CI (`.github/workflows/ci.yml`) and student trials have not been executed yet.

## Related work

- [git-rehearse](https://github.com/maximalcode/git-rehearse)
- [git rescue](https://github.com/shravya-venkiteela/git-rescue)
- [git-recover-index](https://github.com/pendashteh/git-recover-index)
- [git-undo](https://github.com/Anish0099/git-undo)
- [git-rescue-cli](https://pypi.org/project/git-rescue-cli/)

## AI use

AI assistance used during development is logged in [`docs/AI_USE.md`](docs/AI_USE.md).

## Licence

[MIT](LICENSE)
