# 🗺️ SQUAD/CODE - Development Network

![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A522-339933?logo=nodedotjs&logoColor=white)
![Claude Code](https://img.shields.io/badge/Claude%20Code-CLI-D97757?logo=anthropic&logoColor=white)
![Dependencies](https://img.shields.io/badge/dependencies-better--sqlite3-0aa)
![Platforms](https://img.shields.io/badge/Windows%20%7C%20macOS%20%7C%20Linux-supported-555)

Single-page web interface to assemble and command a **squad of software-development agents**: one commander,
two scouts (ADR and PRD), and specialist operators (backend, frontend, QA, DevOps, and more). The commander
plans each sprint, you approve the plan, and agents execute features for real using headless **Claude Code**
(`claude -p`), collaborating in an operation chat while you follow them across the 3D city and isometric office.

Everything runs locally on your machine: a self-contained single-page app served by a local Node.js bridge
backed by a local SQLite database. The interface defaults to English (`en`) for new workspaces and supports
switching between **English** and **Portuguese (pt-BR)** in **Settings > Workspace**.

---

## 📑 Contents

- [How it works](#-how-it-works)
- [Prerequisites](#-prerequisites)
- [Installation](#-installation)
- [How to run](#️-how-to-run)
- [First test run](#-first-test-run)
- [Configuration](#️-configuration)
- [Development, build, and tests](#️-development-build-and-tests)
- [Project structure](#-project-structure)
- [Troubleshooting](#-troubleshooting)
- [Security and costs](#-security-and-costs)
- [Full documentation](#-full-documentation)

---

## 🧩 How it works

```text
 Browser (index.html)  ──HTTP + SSE──▶  server.js + runner/ + providers/ (127.0.0.1:4317)  ──stdin──▶  claude -p
   3D map, HUD, chats,                    autonomous sprint/feature runner, SQLite store,               parallel feature steps in
   and human reviews                      and live SSE sync across reloads / tabs                       projects/.worktrees/<folder>/<slug>
                                                                                                        (merged into projects/<folder>/ on approval)
```

The app has three modes:

| Mode | Purpose | Requires |
|---|---|---|
| **Live** (`npm start`) | Agents execute real features with Claude Code | Node.js + authenticated Claude Code |
| **Development** (`npm run dev`) | Edit `src/` and `catalog/` with automatic rebuild and bridge reload | Node.js (+ Claude Code for live execution) |
| **Demo** (open `index.html`) | Explore the UI with a deterministic local simulation at zero cost | A web browser only |

---

## ✅ Prerequisites

### Required for live execution

| Tool | Version | Purpose | Download |
|---|---|---|---|
| **Git** | any recent version | Clone the repository and isolate project folders | [git-scm.com/downloads](https://git-scm.com/downloads) |
| **Node.js** | 22 or newer (latest LTS recommended) | Run the `server.js` bridge and npm scripts | [nodejs.org/en/download](https://nodejs.org/en/download) |
| **Claude Code** (CLI) | current version | Execute agents (`claude -p`) | [Official installation guide](https://code.claude.com/docs/en/setup) |
| **Claude account** | Pro, Max, Team, Enterprise, or Console (API) | Authenticate Claude Code (the free claude.ai plan does not include Claude Code) | [claude.ai](https://claude.ai) · [console.anthropic.com](https://console.anthropic.com) |
| **Modern browser** with WebGL | Current Chrome, Edge, or Firefox | Open the UI (3D map uses WebGL with a 2D fallback) | [Chrome](https://www.google.com/chrome/) · [Edge](https://www.microsoft.com/edge) · [Firefox](https://www.mozilla.org/firefox/) |

> **Windows:** [Git for Windows](https://git-scm.com/downloads/win) is recommended so Claude Code can use Bash.
> Without it, Claude Code falls back to PowerShell.

Official Claude Code requirements: macOS 13+, Windows 10 1809+ (or Server 2019+), Ubuntu 20.04+, Debian 10+, or
Alpine 3.19+; 4 GB RAM; internet connection.

### Optional (for contributors modifying source or assets)

| Tool | Purpose | Download |
|---|---|---|
| **Python 3.9+** | `python build.py`: full build (regenerates avatars and optional standalone copy) | [python.org/downloads](https://www.python.org/downloads/) |
| **Pillow** | Convert `assets/*.png`, `*.jpg`, `*.jpeg` into the avatar gallery (`pip install pillow`) | [pypi.org/project/pillow](https://pypi.org/project/pillow/) |
| **Playwright for Python** + Chromium | UI integration tests (`tests/ui_test.py`) | [playwright.dev/python](https://playwright.dev/python/docs/intro) |

The project has a single runtime npm dependency — `better-sqlite3` (local SQLite database) — plus `esbuild` as
a devDependency for bundling `src/app/`, both installed via `npm install`.

---

## 📦 Installation

### 1. Clone the repository

```sh
git clone https://github.com/marcoreina/squad-code-network-dio.git
cd squad-code-network-dio
```

### 2. Verify Node.js and install dependencies

```sh
node --version   # must be v22 or newer
npm install      # installs better-sqlite3 (prebuilt binaries for Windows, macOS, and Linux) and esbuild
```

### 3. Install Claude Code

Run the native installer for your platform (recommended by Anthropic):

**Windows (PowerShell)**

```powershell
irm https://claude.ai/install.ps1 | iex
```

**Windows (CMD)**

```bat
curl -fsSL https://claude.ai/install.cmd -o install.cmd && install.cmd && del install.cmd
```

**macOS, Linux, or WSL**

```sh
curl -fsSL https://claude.ai/install.sh | bash
```

<details>
<summary>Alternative install methods (Homebrew, WinGet, npm)</summary>

```sh
brew install --cask claude-code              # macOS (Homebrew)
winget install Anthropic.ClaudeCode          # Windows (WinGet)
npm install -g @anthropic-ai/claude-code     # npm (requires Node.js 22+; do not use sudo)
```

Homebrew and WinGet installs do not auto-update (`brew upgrade claude-code` / `winget upgrade Anthropic.ClaudeCode`).
See [code.claude.com/docs/en/setup](https://code.claude.com/docs/en/setup) for more options.

</details>

Next, **open a new terminal** (so `PATH` refreshes) and verify:

```sh
claude --version   # e.g., 2.1.x (Claude Code)
claude doctor      # optional installation diagnostics
```

### 4. Authenticate Claude Code

Run `claude` once and complete the browser sign-in flow, then exit with `/exit`:

```sh
claude
```

If `ANTHROPIC_API_KEY` is set, Claude Code prompts you to approve the key instead of opening a browser.
SQUAD/CODE reuses that local authentication; it never stores or asks for credentials.

---

## ▶️ How to run

### Live mode (with Claude Code)

From the project folder:

```sh
npm start
```

The terminal logs:

```text
SQUAD/CODE bridge active at http://127.0.0.1:4317
Projects folder: .../squad-code-network/projects
Database: .../squad-code-network/data/squad.db
Claude Code 2.1.x (.../claude)
```

On a fresh clone with no database yet, the bridge does not create anything automatically and tells you to open
`http://127.0.0.1:4317` to initialize one. If Claude Code is missing from `PATH`, the startup log warns you immediately.

Open **[http://127.0.0.1:4317](http://127.0.0.1:4317)** in your browser. The top-right indicator shows the Claude
Code status (for example `CLAUDE CODE / V2.1.x / ACCEPTEDITS`); click it to open **Settings > Claude Code** and
use **Test connection** to confirm the bridge can invoke `claude`.

Press `Ctrl+C` in the terminal to stop the bridge. Stopping the bridge also terminates any active runs.

> ⚠️ Always open the URL served by the bridge. Opening `index.html` directly via `file://` runs in demo mode.

### First start: initializing the database

A fresh clone has no `data/squad.db`, and the bridge never creates one behind your back. Opening the page shows
the **No database found** dialog (which cannot be dismissed until you choose how to start). It displays the target
database path and Claude Code detection status (with a **Test again** button after installing or signing in):

- **Start from scratch:** enter the name of your first operation. Creates the default agents, default squad, and
  one empty operation, then opens the operation page so you can write the briefing.
- **Load sample:** loads the complete **Atlas Commerce** sample operation ready to explore and simulate.
- **Import backup:** loads a `.json` backup exported from **Settings > Workspace** (e.g., from another machine).
- **Recover this browser's copy:** shown when this browser already has a cached workspace (e.g., after deleting
  `data/`). Picking another option saves that browser copy as a snapshot in the new database.

Nothing is written to disk until you choose. If another tab is open on the same setup screen, the first tab to
confirm creates the database and the other reloads into it.

### Development mode

```sh
npm run dev                  # or: npm run dev -- --port 5000
```

Builds `index.html` from `src/` and `catalog/` via `esbuild` (no Python needed), starts the bridge, rebuilds on
`src/` or `catalog/` changes, and restarts the bridge on `server.js`, `db.js`, `providers/`, or `runner/` changes.
Reload the browser after each change.

### Demo mode (without Claude Code)

Double-click `index.html` (or drag it into your browser). The status shows `CLAUDE CODE / DISCONNECTED`, a demo
mode banner appears at the top, and the entire flow (commander planning, chat messages, inter-agent calls, and
deliverables) runs as a deterministic local simulation with no execution and no API cost.

---

## 🧭 First test run

Choosing **Load sample** on first start loads **Atlas Commerce** (complete squad, filled documentation, and
features organized into sprints). Like every operation, it begins with **F00 Project setup** in Sprint 01
(already completed in the sample): downstream features remain blocked until setup is approved.

1. The interface opens on **Dashboard**. Open **Atlas Commerce**.
2. Click **Run current sprint** (or press `Space`). The app switches to the **Squad** isometric office view and
   docks the **Operation chat** on the left. The commander builds the execution plan: which specialists handle
   each feature, in what order, and with what brief.
3. Review the plan and click **Execute plan**. Nothing runs before your approval; **Cancel** leaves every feature
   untouched.
4. Follow progress in the chat or the 3D office: in live mode, the bridge's autonomous runner executes ready
   features in parallel up to the configured concurrency (`1..8`, with at most one active feature baton per agent
   at a time), keeping running even if you reload or close the browser tab and syncing live across open tabs. Each
   agent announces its step, displays tool activity as chips (files read/edited, commands run), and hands the baton
   to the next specialist. Drag the right edge of the docked chat to resize it (double-click resets to default), or
   minimize it to watch agents walk and work simultaneously across the office.
5. Deliverables stop in **Human review**. Open the feature to approve it (which merges its isolated `squad/<slug>`
   worktree branch into the main project repository and unlocks dependent features) or request changes (with notes,
   a target resume step, and optional `--resume` inside the preserved worktree).

In live mode, each feature step spawns `claude -p` inside its isolated git worktree under `projects/.worktrees/`
and bills your Claude account. To try the flow with zero cost, switch **Agent execution** to **Local simulation
(demo)** in **Settings > Claude Code**.

Useful shortcuts: `G` opens Squad Studio, `A` creates an agent, `F` opens features, `C` opens the Claude Code
console, `T` follows the selected agent on the map. See the [full guide](docs/GUIDE.md#-controls) for all shortcuts.

---

## ⚙️ Configuration

### Bridge CLI and environment options

| Option | Default | Description |
|---|---|---|
| `--port <n>` or `SQUAD_PORT` | `4317` | Bridge port |
| `SQUAD_CLAUDE_BIN` | `claude` | Claude Code executable (name on `PATH` or full path) |
| `SQUAD_PROJECTS_DIR` | `./projects` | Root folder for per-operation working directories |
| `SQUAD_DATA_DIR` | `./data` | Folder for the SQLite database (`squad.db`) |

Examples:

```sh
npm start -- --port 5000                          # any OS
SQUAD_PORT=5000 npm start                         # macOS / Linux / Git Bash
```

```powershell
$env:SQUAD_CLAUDE_BIN = "C:\path\to\claude.exe"; npm start   # Windows PowerShell
```

### In-app settings

Open **Settings** (gear button in the top bar or click the Claude Code status indicator):

- **Workspace tab:** interface language (`en` / `pt-BR`), motion & animations, high-quality city graphics, planet
  mode, step interval, JSON export/import, workspace reset, and **Saved snapshots**.
- **Claude Code tab:** execution mode (live or demo), Claude binary path, permission mode (default `acceptEdits`),
  global model & effort overrides, max budget per step (`--max-budget-usd`), step timeout (default 900 s), bridge
  concurrency (`1..8`, default 2), extra `allowedTools` rules, `--add-dir`, tool restriction toggle, and live
  terminal command preview.
- **settings.json tab:** reads, validates, and writes real Claude Code `settings.json` files (user, project, or
  local scope), creating a `.bak` backup before every write.

### Where agents work

Every operation owns a main git repository under `projects/<folder>/` (for example `projects/op-001-atlas-commerce/`),
created and initialized with `git init` on the first run when Git is available:

- **Main operation folder (`projects/<folder>/`):** holds **approved** deliverables, and serves as the working
  directory for Commander planning, agent chats, feature co-writing, Agent Teams kickoffs, and direct `/api/runs`
  calls.
- **Isolated per-feature worktrees (`projects/.worktrees/<folder>/<slug>`):** when the autonomous runner executes a
  feature, it checks out branch `squad/<slug>` in a dedicated `git worktree` so parallel features never overwrite
  each other's files. Changes are auto-committed at the end of every step (surviving handoffs, rework, and bridge
  restarts) and stay isolated from `projects/<folder>/` until you click **Approve delivery**, which runs
  `git merge --no-ff` into the main branch and removes the worktree and `squad/<slug>` branch. If parallel features
  edited conflicting lines, the merge aborts cleanly without touching `projects/<folder>/` and keeps the worktree
  intact; when you **Request changes**, the runner merges the base branch into the worktree before the rework step
  (leaving standard Git conflict markers for text conflicts so the agent can edit them using file tools alone, without
  requiring `Bash` or `git` commands) and refuses to auto-commit or approve files with full or partial conflict
  markers, or binary and modify/delete conflicts that carry no markers (requiring explicit `git` resolution).

`projects/` is git-ignored by SQUAD/CODE and is preserved even if you delete the operation in the UI.
`GIT_CEILING_DIRECTORIES` keeps agent git commands inside `projects/`, ensuring `git status`, commits, and
`.claude/settings.json` apply to the operation rather than this SQUAD/CODE checkout.

With the default `acceptEdits` permission mode, edits outside the active working directory require approval, which
headless mode automatically denies. Exceptions are **Additional directories** (`--add-dir`) and
`bypassPermissions`. Generated temp settings also enable `permissions.blockReadsOutsideWorkingDirectories` and
`claudeMdExcludes`, so file tools do not read outside the step's own worktree (or main project folder) and agents
never inherit SQUAD/CODE's own `CLAUDE.md`. Note that shell commands (`Bash`), when granted to an agent, are not
sandboxed by Claude Code on Windows.

### Workspace data

When served by the bridge, all state lives in a local SQLite database at `data/squad.db` next to `server.js`
(git-ignored; override with `SQUAD_DATA_DIR`):

- **Workspace:** agents, squads, operations, ADRs, sprints, features, deliverables, logs, and handoffs — one table
  per entity (queryable with any SQLite client, e.g. `select name, role from agents`).
- **Operation rooms:** per-operation chat messages (newest 800 kept, streamed live over `/api/runner/events`).
- **Chats:** feature co-writing, agent chat, and Agent Teams history.
- **Run history:** every `claude -p` invocation and its streamed events (with monotonic sequence numbers for
  lossless SSE resume), replayable in **Console > History** even after a bridge restart.

SQLite is the source of truth: clearing browser storage, switching browsers, or switching between `localhost:4317`
and `127.0.0.1:4317` preserves your data. The browser keeps a working cache in `localStorage`.

**Saved snapshots** (**Settings > Workspace**): SQLite automatically captures a snapshot before the first write of
each bridge start, before importing or restoring a backup, and when another tab overwrites the workspace (newest 30
kept, each restorable with one click; autonomous server runner progress updates do not flood or evict your saved
versions). If the bridge goes offline, changes stay in the browser (`SAVED IN BROWSER ONLY` in the footer) and sync
on the next load.

When opened directly as a file (`index.html`, demo mode), state lives only in browser `localStorage`. Use **Export
workspace** / **Import backup** in Settings to back up and restore JSON snapshots.

---

## 🛠️ Development, build, and tests

> `index.html` is a build artifact: always edit files under `src/` or `catalog/` and rebuild with `npm run build`, `npm run dev`, or `python build.py`.

| Command | What it does |
|---|---|
| `npm run dev` | Build `index.html`, start the bridge, rebuild on `src/` and `catalog/` changes, restart on `server.js`/`db.js`/`providers/`/`runner/` changes |
| `npm run build` | Bundle `src/app/main.js` with `esbuild` and regenerate `index.html` (`node scripts/build.mjs [--copy]`) |
| `npm start` | Start the bridge only (`node server.js`) |
| `python build.py` | Full build: regenerates `src/avatars.js` (requires Pillow) then runs `scripts/build.mjs` (`python3` on macOS/Linux) |
| `python build.py --copy` | Same as above, plus copies the output to `../squad-code-network.html` |
| `npm test` | Run unit + bridge test suites (`node --test tests/app.test.mjs tests/bridge.test.mjs`) using a fake Claude CLI (zero API cost) |
| `npm run test:unit` | Fast unit tests against the `esbuild` app bundle (`tests/app.test.mjs`) |
| `node --test --test-name-pattern "<name>" tests/bridge.test.mjs` | Run a single bridge test |
| `node scripts/vendor-three.mjs [version]` | Regenerate `src/vendor/three.min.js` (installs `three` + `esbuild` in a temp folder) |

Optional browser UI tests:

```sh
python -m pip install playwright
python -m playwright install chromium
python tests/ui_test.py
```

Set `CHROMIUM_EXECUTABLE` to use a specific Chromium binary and `SQUAD_PREVIEW_DIR` to change the screenshot folder
(default `previews/`).

---

## 📁 Project structure

```text
squad-code-network/
├── index.html          # Self-contained built app (generated — do not edit)
├── server.js           # Local HTTP/SSE bridge: serves the app, runner API, and claude -p runs
├── runner/             # Autonomous server-side runner, prompt builder, and git worktree manager
├── providers/          # Provider adapters (Claude Code) and shared process helpers
├── db.js               # SQLite store (workspace, snapshots, rooms, chats, run history)
├── catalog/            # Bilingual Markdown templates for agent presets, roles, and souls
├── package.json        # npm scripts, better-sqlite3 runtime dep, esbuild devDep
├── build.py            # Full build wrapper (avatars + index.html)
├── src/                # Frontend source code
│   ├── shell.html      # Base HTML shell with data-i18n attributes
│   ├── styles.css      # Design tokens, components, and responsive layouts
│   ├── app/            # Modular ES application code (bundled by esbuild)
│   │   ├── main.js     # Entry point, delegated events, compatibility globals
│   │   ├── i18n.js     # i18n engine (en/pt-BR) + locales/
│   │   ├── state.js    # Workspace normalization, disk sync, state mutations
│   │   ├── views.js    # HUD, attention triage queue, modals, Dashboard, and Projects views
│   │   ├── runner.js   # Server/demo runner controls, review/rework modals, operation chat
│   │   ├── chat.js     # Feature co-writing, Agent Teams, and agent chat
│   │   ├── bridge.js   # Bridge fetch, SSE streaming, silence watchdog, console, command preview
│   │   ├── squads.js   # Squad Studio command tree and slot picker
│   │   ├── catalog.js  # Roles, scopes, and compiled agent presets
│   │   └── ...         # conventions-ui.js, dom.js, export.js, grid.js, icons.js, models.js
│   ├── city.js         # 3D hexagonal city and isometric office (Three.js)
│   ├── conventions.js  # Agent guidelines catalog (base templates + subsets)
│   ├── souls.js        # Generic soul helpers + compiled catalog souls
│   ├── portraits.js    # Embedded role portraits
│   ├── avatars.js      # Avatar gallery generated from assets/*.{png,jpg,jpeg}
│   └── vendor/         # Embedded three.min.js
├── scripts/            # Build script, catalog compiler, dev runner, avatar & Three.js builders
├── assets/             # Source avatar images
├── tests/              # Unit, bridge (fake Claude), and Playwright UI tests
├── docs/GUIDE.md       # Complete feature guide
├── docs/TASKS.md       # Shared task board and workflow protocol
└── projects/           # Per-operation git repos & .worktrees/ (created at runtime, git-ignored)
```

---

## 🩺 Troubleshooting

| Symptom | Likely cause and fix |
|---|---|
| Status `CLAUDE CODE / DISCONNECTED` | Opened via `file://` or bridge is not running. Run `npm start` and open `http://127.0.0.1:4317`. |
| `claude` binary not found on `PATH` | Claude Code is not installed or your terminal predates installation. Open a new terminal and check `claude --version`, or set `SQUAD_CLAUDE_BIN` / the executable field in Settings. |
| Invalid bridge token error | The bridge restarted and generated a fresh token. Reload the page (`F5`). |
| Port `4317` already in use | Another SQUAD/CODE instance (or service) is listening on 4317. Stop it or run `npm start -- --port 4318`. The second bridge exits without touching the database. |
| **No database found** dialog | First run in this folder (or `data/squad.db` was moved/deleted). Pick a startup option, or point `SQUAD_DATA_DIR` to your existing database folder and restart. |
| `index.html` not found | Build artifact has not been generated yet. Run `npm run build` (or `npm run dev` / `python build.py`). |
| Execution blocked when starting a run | Required project documentation fields are still empty. Fill every field listed in the **Execution blocked** notice (briefing, vision, scope, glossary, architecture, and at least one complete ADR). |
| Permission denials in Console | Headless mode cannot prompt interactively. Adjust the permission mode or add explicit `allowedTools` rules in Settings. |
| Authentication errors during steps | Run `claude` in a terminal to sign in again and confirm your plan includes Claude Code. |
| 3D map missing or slow | Browser lacks WebGL or hardware acceleration is off; enable hardware acceleration or disable high-quality city graphics in Settings (the map falls back to 2D without WebGL). |
| Agents, squads, or projects missing | Open via the bridge (`npm start`) so SQLite (`data/squad.db`) is loaded. If the footer says `SAVED IN BROWSER ONLY`, reload once the bridge is running. Earlier snapshots live in **Settings > Workspace > Saved snapshots**. In `file://` demo mode, data is browser-only. |
| `npm warn allow-scripts better-sqlite3` during `npm install` | Safe to ignore when prebuilt binaries match your OS/Node version. |
| Missing dependency (`better-sqlite3`) on startup | Run `npm install`. If loading fails after upgrading Node or copying the folder across machines, remove `node_modules` and run `npm install` again. |

---

## 🔒 Security and costs

- The bridge binds **only to `127.0.0.1`**. Every `/api` request requires a per-start random token and local
  `Host`/`Origin` headers.
- Options passed to Claude Code are strictly whitelisted, and prompts are piped via stdin with no shell
  interpolation.
- `bypassPermissions` disables all Claude Code safety checks: use it only inside isolated environments.
- **Live runs bill your Claude account.** Use max budget per step, timeouts, and demo mode to control spend. The
  Console (`C`) shows the cost of each step.

---

## 📚 Full documentation

See the [**Complete Guide**](docs/GUIDE.md) for in-depth documentation:

- [How execution works](docs/GUIDE.md#-how-execution-works): commander planning, operation chat, baton handoffs, and subagent calls
- [Claude Code settings](docs/GUIDE.md#️-claude-code-settings)
- [Agent Studio](docs/GUIDE.md#-agent-studio), [Agent guidelines](docs/GUIDE.md#-agent-guidelines-conventions-and-best-practices), and [Squad Studio](docs/GUIDE.md#-squads-and-squad-studio)
- [Projects, features, documentation, and Claude Code export](docs/GUIDE.md#-projects-and-features)
- [Squad map: hexagonal city and 3D office](docs/GUIDE.md#️-squad-screen-hexagonal-city)
- [Controls and shortcuts](docs/GUIDE.md#-controls)

Useful Claude Code links: [setup](https://code.claude.com/docs/en/setup) ·
[quickstart](https://code.claude.com/docs/en/quickstart) ·
[troubleshooting](https://code.claude.com/docs/en/troubleshoot-install)
