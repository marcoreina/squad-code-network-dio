# 📘 SQUAD/CODE - Complete Guide

Interactive single-page web interface for organizing and commanding a squad of software-development agents.
Visual direction: dark monochrome tactical city, floating HUD panels, crisp labels, cyan active selection,
diamond agent markers, and purple handoff routes.

> Prerequisites, installation, startup commands, and first test run are in [README.md](../README.md). This guide documents every feature in detail.

## 🚦 How execution works

**Complete project documentation before running.** No sprint, feature, or individual spawn runs — even in demo
mode — while any saved project field is empty. Required fields: project name, briefing, squad, product vision,
in-scope and out-of-scope lists, glossary, architecture overview, and at least one ADR with both title and content.
The Sprints & Features section displays an **Execution blocked** banner listing missing fields, and run buttons,
the spacebar, and commander chat direct you to fill them.

**The commander plans, you approve, the squad collaborates.** Starting a sprint or feature opens the **Squad**
isometric office view and docks the **Operation chat** in place of the left roster (which returns when you close
the chat):

1. **Planning.** The squad commander reads the briefing, pending features, and squad roster to assemble the
   execution plan: each feature's specialist route (who runs and in what order) and a short brief per agent. In
   live mode, this runs as a tool-free `claude -p` call streaming live into the chat. If the commander does not
   return a valid plan, the app falls back to deterministic scope routing with a notice.
2. **Approval.** The plan appears as a card with **Execute plan** and **Cancel**. Nothing is written to features
   and nothing executes until you approve. Cancelling leaves every feature unchanged.
3. **Autonomous server-side execution & parallel pipeline.** In live mode, the bridge's `runner/` executes the
   approved plan autonomously on the server — runs keep progressing even if you reload or close every browser tab,
   and live state re-hydrates via `#squad-runner` and `/api/runner/events` SSE across open tabs. Ready features execute
   concurrently up to **Concurrent runs** (`1..8`), with **at most one active feature baton per agent** at a time
   (when two features need the same specialist next, the second waits cleanly for that specialist). Each agent
   announces its step, streams commentary and tool-use chips (files read/edited, commands run), and hands off via a
   **baton card** to the next specialist. The final specialist hands the baton to you with a **Review** button. When
   the round completes, the commander summarizes what reached review and what remains pending.
4. **Colleague calls.** During a step, an agent can call another squad member via Claude Code's `Agent` tool
   (subagents): a purple call card shows the request, the colleague's response streams into the thread, and the
   result closes the card. The called specialist uses its own instructions, guidelines, model, and effort inside
   the step's working directory.

The operation chat spans the full left edge above the top bar (moving tabs and status to the right while the map
recenters in the remaining area). Drag its right edge to resize (arrow keys also work; double-click resets), and
the width persists in the workspace. The crew strip at the top shows every active specialist holding a baton, who is
answering a call, who is queued, and who already delivered. Minimizing the chat during a run collapses it to a bottom
bar with the latest message and unread badge while office popups keep showing live activity above each active agent.
After a run, the chat stays open with the summary until closed and can be reopened via **Operation chat** or by
clicking the **War Room**. Individual spawns skip commander planning but still run through the server runner and
operation chat.

With the bridge connected and **Live Claude Code** mode enabled, each route step spawns a `claude -p` process:

- **Isolated per-feature `git worktree`:** each running feature executes inside its own worktree at
  `projects/.worktrees/<folder>/<slug>` on branch `squad/<slug>`, auto-checkpointed with a git commit at the end of
  every step so progress survives handoffs, rework, and restarts without touching `projects/<folder>/` before review.
  (Commander planning, agent chats, feature co-writing, and Agent Teams kickoffs run directly in `projects/<folder>/`.)
- **System prompt:** the agent's instructions plus its guidelines guide, passed via `--append-system-prompt-file`.
- **Prompt (via stdin):** project briefing, feature details, acceptance criteria, approved dependency deliverables,
  handoff context, rework notes (if any), previous route deliverables, commander's brief, and the list of
  colleagues available to call.
- **Colleagues:** other squad members are written to a temp file passed via `--agents` with
  `--forward-subagent-text`, running synchronously (`CLAUDE_CODE_DISABLE_BACKGROUND_TASKS=1`).
- **Model & effort:** the agent's configured model and effort, or global overrides from Settings (`inherit` uses
  Claude Code's default).
- **Tools:** tools selected in Agent Studio are passed via `--tools` (optional restriction) and `--allowedTools`,
  combined with any extra rules from Settings (e.g. `Bash(npm test)`).
- **Permissions:** global permission mode (default `acceptEdits`). Headless mode runs with
  `--permission-prompts none`, so actions requiring interactive approval are denied and logged in the Console.

Each agent's deliverable becomes handoff context for the next step. The final step sends the feature to **Human
review**; clicking **Approve delivery** merges `squad/<slug>` into `projects/<folder>/` (`git merge --no-ff`),
removes the worktree and branch, marks the feature done, and unlocks downstream dependent features. If parallel
features edited conflicting lines, the merge aborts cleanly without altering `projects/<folder>/`, preserves the
worktree, and displays a merge-conflict banner in **Review** that pre-fills **Request changes**. Before the rework
step runs, the runner merges the base branch into the feature worktree (leaving standard `<<<<<<<` / `=======` /
`>>>>>>>` conflict markers on text conflicts so even default file-only agents without `Bash` can resolve them), refuses
to auto-commit or approve files with full or partial conflict markers or marker-less binary / modify-delete conflicts
(which require explicit `git` resolution), and finalizes the merge commit once resolved.
**Pause** lets in-flight steps finish cleanly before holding new dispatches; **Stop** terminates active process trees
(`taskkill /T` on Windows, `SIGTERM` → `SIGKILL` on POSIX).
Step failures are isolated per feature (returning only the failing feature to **Ready** while healthy parallel
features continue).

**Honest run states & attention triage.** Every active run tracks live telemetry (`working`, `waiting`, `done`,
`error`, `disconnected`, and `unknown` after 30 s of stream silence — flagging silent processes visually without
ever auto-killing them). Direct runs surviving a browser reload can be **Re-attached** via lossless SSE sequence
resume (`?after=<seq>`) or **Cancelled**. On **Dashboard** (and the left HUD badge), an **Attention queue** ranks
items needing human action (`ALL` / `RUNS` / `PLANS` / `REVIEWS`): plans awaiting approval, failed/disconnected
runs, silent (`unknown`) runs, and features in human review.

The **Console** (`C`, or click the transmission strip during a live run) attaches tabs automatically for active
steps, streaming the spawned command, session ID, tools used, agent output, permission denials, and USD cost, plus
replayable **History** from SQLite.

### Bridge security

- Listens on `127.0.0.1` only. Every `/api` call requires a random per-start token injected into the HTML plus
  local `Host`/`Origin` headers.
- All Claude CLI options are whitelisted (permission modes, effort, tool names, directories). Prompts go through
  stdin with no shell interpolation.
- `bypassPermissions` is available for isolated environments only, as it disables all Claude Code permission checks.

## ⚙️ Claude Code settings

Open **Settings** (top-bar gear icon or status pill):

- **Workspace tab:** interface language (`English` / `Português (Brasil)` — English by default), motion & transmissions, high-quality
  city graphics, planet mode, step interval, JSON export/import, workspace reset, and **Saved snapshots**.
- **Claude Code tab:** execution mode (live/demo), Claude executable path, read-only projects root, permission
  mode, global model and effort overrides, max budget per step (`--max-budget-usd`), step timeout, concurrent runs (`1..8`),
  extra `allowedTools`, `--add-dir`, tool restriction toggle, and live terminal command preview. **Test connection**
  checks `claude --version` via the bridge.
- **settings.json tab:** loads, validates, and writes real Claude Code configuration files at
  `~/.claude/settings.json` (user), `projects/<folder>/.claude/settings.json` (project), or
  `projects/<folder>/.claude/settings.local.json` (local), creating a `.bak` backup before every write.

**One folder per project + isolated feature worktrees.** Each operation owns `projects/<folder>/` next to `server.js`
(while active feature branches check out into `projects/.worktrees/<folder>/<slug>`). The folder slug is derived from
the operation's code and name on creation (e.g. `op-001-atlas-commerce`) and stays stable across renames. The bridge
creates the folder on the first run, initializes it as an isolated git repository (`git init` when Git is available),
sets `GIT_CEILING_DIRECTORIES` to `projects/`, blocks reads outside working directories, and passes
`claudeMdExcludes` so agents never read SQUAD/CODE's own `CLAUDE.md`. Deleting an operation in the UI keeps its
folder on disk. Use `SQUAD_PROJECTS_DIR` to change the projects root.

## 👥 Agent Studio

Create, edit, duplicate, and delete agents. Configure codename, specialty, custom specialty title, responsibility,
**model** (timeless Claude Code aliases like `fable`, `opus`, `sonnet`, `haiku`, `best`, `opusplan`, `opus[1m]`,
`sonnet[1m]`, pinned IDs, or `inherit`), **effort level** (`low`, `medium`, `high`, `xhigh`, `max`, or model
default; Haiku omits effort unless reported as supported by the live account), instructions, tools, handoff
preference, production stage, appearance, office desk, SOUL, and greeting variations.

Every agent uses an uppercase **codename** unique within the workspace (letters, numbers, spaces, or hyphens).
Each built-in specialty provides a default codename, instructions, icon, and portrait:

| Group | Specialty | Default codename |
|---|---|---|
| Leadership | Commander / Tech Lead | VANGUARD |
| Leadership | Project / Scrum Manager | COMPASS |
| Product & Design | Product Owner | ECHO |
| Product & Design | UX/UI Designer | PRISM |
| Engineering | Architect | PROPHET |
| Engineering | Backend Engineer | FORGE |
| Engineering | Frontend Engineer | PIXEL |
| Engineering | Mobile Engineer | JACK |
| Engineering | QA / Reviewer | SENTINEL |
| Platform & Security | DevOps / SRE | DEPLOYER |
| Platform & Security | Security (AppSec) | MOTHER WOLF |
| Platform & Security | Data Engineering | DATABIRD |
| Documentation | Technical Documentation | SCRIBE |
| Other | Custom Specialist | NOVA |

In the **Identity** tab, **Appearance on squad board** has two cards (**Photo** and **Icon**) opening curated
galleries (embedded portraits + `assets/*.{png,jpg,jpeg}` avatars, or 50 icons), each with an **AUTO** option.
Template agents automatically resolve their identity portrait via the `avatar:` front matter in `catalog/` and
offer a **Restore default** button in the studio footer (restoring template defaults while keeping production
stage, desk, links, and squad assignments). Duplicates are independent custom agents.

The optional **Specialty title** overrides the category label in the UI and prompts (required for Custom
Specialists). **SOUL** defines each agent's conversational tone and up to 8 **opening greetings** (one chosen at
random per chat) while keeping tone rules human and concise. You can also export an individual agent definition as
`.md` with frontmatter, SOUL, instructions, and guidelines.

## 📐 Agent guidelines (conventions and best practices)

The **Guidelines** tab in Agent Studio stores each agent's Markdown conventions guide (naming,
formatting, directory structure, architectural patterns, testing, and delivery rules):

- Follows the agent's detected family (Node.js, React, PostgreSQL, Supabase, Firebase, Kubernetes, ADR, PRD, etc.).
- **Base template:** dropdown with 4+ built-in templates per family (e.g. 7 ADR formats for ADR scouts, stack
  variants for Node.js/Supabase/Firebase) plus your own saved library templates, with **Undo** support.
- **Subsets:** modular rule blocks appended to the base guide. **Add subset** opens a searchable picker across 11
  themed groups (Coding Style, Code Quality, Architecture, Testing, Git & Delivery, Security, Frontend & UX,
  Backend & APIs, Data, Operations, Communication) with stack suggestions first.
- **Coding style** lives in guidelines (`style-<lang>` subsets), never hardcoded inside system prompts, and exports
  to `docs/standards/coding-style.md`.
- **My library:** save custom base templates or subsets inside the workspace backup for reuse across agents.
- Every live run appends the compiled guide (base + subsets) to `--append-system-prompt-file`, and `.md`/project
  exports include it.

## 👥 Squads and Squad Studio

Every **squad** has a name and a fixed command chain:

| Slot | Count | Role |
|---|---|---|
| **Commander** | 1 | Reads briefing and features, builds plans, and delegates (`commander` role). |
| **Scouts** | 2 | 1 **ADR** scout (`architect` role) and 1 **PRD** scout (`po` role). |
| **Operators** | 1 or more | Specialists across backend, frontend, database, DevOps, QA, mobile, security, data, design, and docs. |

**Squad Studio** (reachable from Dashboard squad cards, the left HUD **Squad Studio** button, or key `G`) displays
the squad as a three-tier command tree (`01 Command`, `02 Intelligence`, `03 Operators`). Clicking a slot opens a
horizontal strip picker (`←` / `→` to navigate, `Enter` to select, `Backspace` to go back, `Esc` to close) with
built-in presets per role and sub-specialty (generalist first), plus **Custom** to recruit a new agent directly
into that slot.

A squad can only be saved once complete (name, commander, ADR, PRD, and at least one operator). Every operation
references one complete squad; editing a squad updates all operations using it, and squads in use (or agents
holding commander/ADR/PRD seats) cannot be deleted until reassigned.

## 📁 Projects and features

Each operation has a briefing, documentation, squad, sprints, and features (with scope, priority, acceptance
criteria, tasks, dependencies, and status). Circular dependencies are rejected.

**New operation** opens a two-step modal wizard: enter the **project name**, then either **Select existing squad**
or **Create new squad** (which opens Squad Studio tagged for the pending operation and creates both together on
save). Every new operation starts with its dedicated `projects/<code>-<name>` folder and Sprint 01 containing
**F00 Project setup** (which all other features depend on until approved).

On the **Projects** page, the left rail switches operations while the main area provides:

- **Briefing & Project Documentation:** collapsible sections for **Product vision**, **Scope (in / out)**,
  **Glossary**, and **Architecture + ADRs** (with automatic `ADR-001`, `ADR-002` renumbering).
- **Agent Teams kickoff:** online meetup modal (live bridge required) where the **Commander**, **PRD scout**, and
  **ADR scout** co-write project documentation together in a group chat with CRT camera tiles, `@` mentions,
  guest specialist invites (up to 3 at once), live document screen-sharing, undoable edits, and a resizable chat
  split.
- **Sprints & Features:** collapsible sprint accordions (with drag-and-drop between sprints) or a **Kanban board**
  (**To Do**, **Ready**, **Running**, **Human Review**, **Done**), search, **Distribute features**, and sprint or
  single-feature execution.
- **Feature Editor & Co-writing:** modal editor with Markdown preview/edit blocks for Scope, Acceptance criteria,
  and Tasks alongside an iMessage-style co-writing chat with the squad's PRD scout (streaming live field updates
  with undo).
- **Delivery Review & Rework:** clicking a running, review, or done feature opens the review panel where you can
  **Approve delivery** or **Request changes** (with operator notes, target resume step, context toggle, and
  optional Claude `--resume` session reuse).

### Export for Claude Code

Clicking **Export** in an operation header downloads `<code>-<name>.zip` containing:

```text
CLAUDE.md
docs/
├── project/        briefing.md · product-vision.md · scope.md · glossary.md
├── architecture/   overview.md · adr/ADR-NNN-<title>.md · diagrams/
├── standards/      coding-style.md · api-guidelines.md · database-guidelines.md · git-conventions.md · security-guidelines.md
└── features/       NNN-<feature>/spec.md · acceptance-criteria.md · tasks.md
.claude/
├── agents/         one subagent definition per squad member
├── commands/       plan-operation.md · run-sprint.md · run-feature.md
└── settings.json
```

Simulated-only progress always exports as `backlog` so demo runs are never mistaken for real deliverables.

## 🗺️ Squad screen: hexagonal city and 3D office

Opening **Squad** (`Q`/`E`, nav tab, or Dashboard) with multiple operations prompts which operation's squad to
inspect (unless a run is active).

- **Hexagonal 3D City (Three.js, offline WebGL with 2D fallback):** dark monochrome procedural island where agents
  occupy glowing electric-blue plazas (commander at the center), linked by animated transmission pulses. Clicking a
  free hex clears its buildings to inspect the slot; double-clicking recruits a new agent on that hex. High-quality
  graphics (PCF shadows, half-res GTAO, subtle bloom) can be toggled in Settings and automatically scale down on
  slow frames.
- **Planet mode (`P` or planet button):** bends the flat city into an interactive 3D planet with a starfield,
  cyan atmosphere halo, and south-pole beacon.
- **Agent actions & Move mode:** clicking an agent opens quick-action bubbles (**Chat**, **Move**, **Edit**);
  double-clicking opens **Agent Chat** directly (role-tailored menu + free bridge conversation). In **Move** mode,
  hovering highlights free hexes/desks with localized tooltips, and clicking relocates the agent.
- **Isometric 3D Office (`V` or view-cube button):** switches via a 1.2 s cinematic transmorph between the city
  and an 8-room office (**Command Room**, **Recon Room**, **Meeting Room**, **Open Space A/B/C**, **Lab**, and the
  **War Room** at the end of the corridor). Agents occupy per-squad desks (24 workstations + 6 meeting seats), show
  live monitor LEDs, desk lamps, popups, baton-pass errands, and ambient office life (clearly marked `DEMO`) when
  idle. Clicking the **War Room** opens the operation chat.

Three.js is vendored in `src/vendor/three.min.js` (MIT license) and can be updated via
`node scripts/vendor-three.mjs [version]`.

## 🎮 Controls

| Control | Action |
|---|---|
| Drag background or Arrow keys (`Shift` = faster) | Pan the map |
| Right-click + drag | Orbit camera |
| `[` / `]` or rotate buttons | Rotate camera 45° (city and office) |
| `T` or follow button | Follow selected agent continuously (manual pan or `0` exits) |
| Double-click empty hex / desk | Recruit a new agent at that spot |
| `V` or view button | Toggle hexagonal city / isometric office |
| `P` or planet button | Fold / unfold city planet mode |
| Mouse wheel or `+` / `-` | Zoom |
| `0` | Center map and reset zoom |
| Click marker, desk card, or roster item | Select agent and show Chat / Move / Edit bubbles |
| Move bubble + click free hex / desk | Relocate agent (`Esc` cancels) |
| Double-click agent | Open agent chat |
| `Shift` + drag agent | Move agent to another free hex / desk |
| `A` | New agent |
| `B` | Project briefing |
| `F` | Features view |
| `G` | Squad Studio |
| `L` | Transmission logs |
| `Q` / `E` | Switch between Dashboard, Projects, Squad, and Handoffs |
| SQUAD/CODE logo | Return to Dashboard |
| `C` | Claude Code console |
| `H` | Hide or restore HUD panels |
| `Space` | Start, approve plan, pause, or resume run |
| `Esc` | Close active modal / cancel move / exit focus mode |
| `?` | Keyboard shortcuts help |

## 💾 Local data and backup

With the bridge running, state is persisted in `data/squad.db` (`better-sqlite3`, override folder via
`SQUAD_DATA_DIR`), keeping normalized workspace tables, operation rooms, chats, run history, and the 30 newest
automatic snapshots (**Settings > Workspace > Saved snapshots**). Multi-tab conflicts are resolved safely by
backing up overwritten state as a snapshot.

In `file://` demo mode, state is stored in `localStorage` (`squad-code.network.v2`) and can be backed up or
restored via JSON export/import in Settings.

## 🛠️ Source layout and validation

See [README.md](../README.md#-project-structure) for the full directory tree and build/test commands, and
[CLAUDE.md](../CLAUDE.md) for architecture notes and invariants.

- **Unit & bridge tests:** `npm test` (`tests/app.test.mjs` + `tests/bridge.test.mjs`, using `tests/fake-claude.mjs`
  with zero API cost).
- **UI integration tests:** `python tests/ui_test.py` (Playwright + Chromium).
