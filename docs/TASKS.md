# TASKS.md — shared board (Claude + Gemini)

Single source of truth for progress. Read it before starting, update it when done.
Status: `todo` · `doing` · `review` · `done` · `blocked`. Owner: `claude` | `gemini` | `-`.

## Protocol (mandatory for both agents)
1. Before starting: `git pull` / read this file. Only take a `todo` task; mark it `doing` + your name + date and commit **only this file** (this reserves the task).
2. One task per branch: `claude/<id>` or `gemini/<id>`. Never both agents on the same files at once; the "Files" column shows overlaps.
3. When finished: run `npm run build` and `npm test`, mark `review`, note the commit/branch and what was NOT verified.
4. The agent who is not the owner reviews and marks `done` (or sends it back with a note).
5. `index.html` is a build artifact: never edit it; the build regenerates it. On a conflict, regenerate, do not merge.
6. Decisions and pitfalls discovered go in the "Notes" section, not in chat.

## Tasks
| ID | Tier | Task | Files | Status | Owner | Notes |
|----|------|------|-------|--------|-------|-------|
| T1-1 | 1 | Export toast (3 commands) and `CLAUDE_MODELS` without nonexistent IDs | src/app/*.js | done | gemini | Verified on `main`: `exportProject` computes the command count dynamically (3 commands) and `CLAUDE_MODELS` uses timeless aliases + live `/api/claude/models` lookup (covered by `tests/app.test.mjs` and `tests/ui_test.py`). |
| T1-2 | 1 | `approveFeature`: no "demonstracao"/`simulated:true` for real deliverables | src/app/*.js | review | gemini | branch `gemini/T1-2` — Added shared `hasRealDeliverable(f)` helper (checks latest route pass) used by `reviewHTML` and `approveFeature`, added optional `simulated` parameter to `log()`, updated `CLAUDE.md` globals list, and added unit (`tests/app.test.mjs`) and UI (`tests/ui_test.py`) assertions. Verified `npm run build`, `npm test` (30/30), and `python tests/ui_test.py` (55/55). |
| T1-3 | 1 | `/api/claude/settings`: require `project`/`cwd` for project/local scopes | server.js | review | gemini | branch `gemini/T1-3` — Removed implicit `process.cwd()` fallback in `settingsPath` and required `path.isAbsolute(cwd)` so `project` and `local` scopes require explicit `project` or absolute `cwd` (returning HTTP 400 otherwise); updated `CLAUDE.md` and added GET/PUT + relative `cwd` + blank `project` with valid `cwd` assertions in `tests/bridge.test.mjs`. Verified `npm run build` and `npm test` (30/30); not verified: `tests/ui_test.py`. |
| T1-4 | 1 | `applyDocWrite`: check `docOwner(f,c)===chatFamily(meta.agent)` | src/app/*.js | review | gemini | branch `gemini/T1-4` — Extracted `docWriteChanges(c, def, data, meta)` in `src/app/chat.js`, enforced `docOwner(f, c) === chatFamily(meta.agent)` for fields and `{ owner: 'adr' }` during group meetups, deduplicated the `guest` check in `applyDocWrite`, posted chat system feedback when non-owner writes are dropped, exposed `applyDocWrite` in `src/app/main.js` and `CLAUDE.md`, and added unit (`tests/app.test.mjs`) and Playwright (`tests/ui_test.py`) tests. Verified `npm run build`, `npm test` (32/32), and `python tests/ui_test.py` (57/57). |
| T1-5 | 1 | `APP_MEMORY_EXCLUDES` near the drive root; `</script>` in the bundle; `*.jpg` in avatars; line endings | server.js, build.py, scripts/dev.mjs, scripts/build-avatars.py | review | gemini | branch `gemini/T1-5` — Guarded `memoryExcludesFor(ROOT)` in `server.js` against drive-root/shallow `tail` globs (strips drive prefix, requires >=2 segments) and exported it for unit testing in `tests/bridge.test.mjs`; normalized `index.html` to LF in `scripts/build.mjs` (which also escapes `</script`), added `.jpg`/`.jpeg` support, duplicate-stem guard, and `newline='\n'` in `scripts/build-avatars.py`, updated `build.py` and `CLAUDE.md`, set `* text=auto eol=lf` in `.gitattributes`, and added bundle LF/`</script` test in `tests/app.test.mjs`. Verified `py_compile`, `npm run build`, and `npm test` (34/34); not verified: `tests/ui_test.py` and `build_avatars()` image processing. |
| T2-1 | 2 | `killTree`: `child.kill()` fallback on Windows, SIGTERM→SIGKILL on POSIX; cancel test without waiting 60s | server.js, tests/bridge.test.mjs | review | gemini | branch `gemini/T2-1` — Added `child.kill()` fallback when Windows `taskkill` errors/times out and `SIGTERM`→`SIGKILL` (2s, targeting the whole `-pid` group even if leader exits) escalation on POSIX in `killTree`, updated `shutdown()` to wait for active children up to 2500ms, asserted `<10s` cancellation in `tests/bridge.test.mjs`, and added tests for `taskkill`-failure fallback, POSIX group escalation, and sleeping-child termination. Verified `npm run build` and `npm test` (35/35, ~24s); not verified: `tests/ui_test.py` and real-process POSIX `SIGKILL` on Windows. |
| T2-2 | 2 | Windows `.cmd`: escape `%` in `cmdQuote`/`spawnBin` | server.js | doing | gemini | 2026-12-14 — Started on branch `gemini/T2-2` |
| T2-3 | 2 | "Solicitar ajustes": ask for notes, keep context, resume from a step, `--resume` | src/app/*.js | todo | - | |
| T2-4 | 2 | Repair `tests/ui_test.py`; remove `uploadAgentImage`, `#kanbanRoot` | tests/ui_test.py | review | gemini | branch `gemini/T3-1` — Repaired selectors for current UI (`network` nav, curated portrait gallery, `.ops-doc`, `.fe-deps`, `room-approve`, `#opsFeatureList`, mobile `.node-bubble.edit`) + added Squad Studio, export toast, and live model tests (52/52 passed). |
| T2-5 | 2 | Explicit demo mode banner when running without bridge or in simulation | src/shell.html, src/styles.css, src/app/*.js | todo | - | Always show clear "DEMO MODE — SIMULATED DATA" (or localized) banner so simulation is unmistakable |
| T3-1 | 3 | Modularize `app.js` with esbuild | src/**, scripts/* | review | gemini | branch `gemini/T3-1` — Split `src/app.js` into 14 ES modules under `src/app/`, added `scripts/build.mjs` (IIFE with `'use strict'` inside the wrapper + `</script` escape), updated `scripts/dev.mjs`, `build.py` (with error handling), `package.json`, `CLAUDE.md`, `docs/TASKS.md`, `tests/app.test.mjs`, and `server.js` (on-demand `/api/claude/models` + inflight dedup + error TTL + `claudePath` validation). Verified `npm run build` and `npm test` (26/26). |
| T3-2 | 3 | i18n phase 1: `settings.lang`, `t()`, shell/city/app strings | src/** | todo | - | After T3-1 |
| T3-3 | 3 | i18n phase 2: prompts, exports, bridge errors | src/app/*.js, server.js, tests | todo | - | After T3-2 |
| T3-4 | 3 | i18n phase 3: catalogs + DB migration | src/*.js | todo | - | After T3-3 |
| T3-5 | 3 | Honest run states & stream silence detection (`unknown`/`stale` vs `error`) | server.js, src/app/*.js, src/city.js | todo | - | Distinguish `working`, `waiting`, `done`, `error`, `disconnected`, and `unknown` (stream silence never becomes error) |
| T3-6 | 3 | Attention-first triage queue and filter in Painel and HUD | src/app/*.js, src/styles.css | todo | - | Prioritize plans awaiting approval, features in human review, and failed/silent runs |
| T3-7 | 3 | Camera `pan` and `follow` agent mode in 3D city/office | src/city.js, src/app/*.js, src/styles.css | todo | - | Add free pan and a Follow toggle on selected agents to track them across office rooms |
| T4-1 | 4 | Agent templates in `catalog/*.md` | catalog/, src/* | todo | - | |
| T4-2 | 4 | Runner in `server.js` + parallelism with `git worktree` | server.js, db.js, src/app/*.js | todo | - | |
| T4-3 | 4 | `ProviderAdapter` (Gemini CLI, Codex, OpenAI/Ollama) | server.js | todo | - | |

## Notes
- 2026-12-10: the working tree has uncommitted changes (server.js, src/app.js, tests) from an earlier session. Whoever takes T1/T2 should check `git diff` before redoing work.
- 2026-12-11: write all repository content (code comments, docs, task board notes, commit messages, PR descriptions, and test names) in English only.
