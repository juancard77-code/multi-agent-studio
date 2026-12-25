# Multi-Agent Card Studio

A **zero-dependency, plain Markdown + Git** workflow template for running AI coding and research projects with **one agent or a team of agents** — Antigravity, Claude Code, Codex, Cursor/Grok, or any custom tool.

No Python orchestration libraries, no external databases, no npm installs. Git and Markdown are the shared brain; tiny Node/shell guardrails enforce the habits agents forget.

---

## Why This Exists

Multi-agent desktop workflows usually break down in four predictable ways:
1. Agents lose track of what is done, claimed, or blocked across sessions.
2. Expensive frontier models get burned on boilerplate — or cheap models get handed subtle math bugs.
3. One agent rewrites another agent's rules or sweeps up someone else's half-finished files.
4. Huge docs blow up context windows on every turn.

This template solves all four with:
- **1-line Markdown cards + ordered lanes** (`MAIN-BOARD.md`, `BACKLOG.md`, `PROGRESS-MAP.md`, `LATER.md`, `RECURRING.md`).
- **Model stamping & empirical learning** (`⚙️ Primary (backup: Fallback)` stamps + `docs/MODEL-LOG.md`).
- **Hard Git & CLI guardrails** (`.githooks/pre-commit`, `tools/board-check.cjs`, `tools/tidy-check.cjs`, `tools/next-card.cjs`, `tools/stamp-card.cjs`).
- **40-line paginated lookup tool** (`tools/query.cjs`) so agents read only what they need.

---

## Quick Start (Brand-New Project)

1. **Create your project repo:** Click **Use this template** on GitHub (or clone this repo).
   ```bash
   git clone https://github.com/<you>/<your-project>.git
   cd <your-project>
   ```
   *(If you cloned `multi-agent-studio` directly to try it locally, `tools/session-start.sh` detects that `origin` still points to the template and safely stays in local-only mode until you run `git remote set-url origin <your-repo-url>`.)*
2. **Open ANY AI coding agent** in the folder:
   - **Antigravity** (reads `GEMINI.md`)
   - **Claude Code** (reads `CLAUDE.md`, runs `session-start.sh` automatically)
   - **Codex** (reads `AGENTS.md`)
   - **Cursor / Grok** (reads `GROK.md` & `.cursor/rules/studio.mdc`)
3. **Paste your project goal or initial prompts** and say:
   > *"Set up this studio using `BOOTSTRAP.md`."*
4. Your agent will:
   - Deliver a **2-part Model & Agent Assessment** (how to execute immediately with your current subscription + honest advice on whether adding another agent would help specific stages).
   - Configure `studio.json`, write your domain source-of-truth doc (`PROJECT-RULES.md`), enable `.githooks`, and convert your prompts into stamped, lane-ordered cards (`#001`..`#00N`).

## Quick Start (Existing Project Folder)

Clone `multi-agent-studio` somewhere, then install into your existing repo **without overwriting your `README.md` or source code**:

```bash
node /path/to/multi-agent-studio/tools/install-into.cjs /path/to/your-existing-project
```

Your existing `README.md` is kept untouched (the studio guide is written as `STUDIO-README.md`), `.gitignore` / `.gitattributes` entries are merged cleanly, and `core.hooksPath .githooks` is turned on automatically if `.git` exists.

---

## Card Lifecycle

```mermaid
flowchart LR
  A["Prompt / Idea"] --> B["next-card.cjs --claim (#001)"]
  B --> C["BACKLOG.md / MAIN-BOARD.md"]
  C --> D["stamp-card.cjs (⚙️ Model)"]
  D --> E["Claim 🔒 in In Progress"]
  E --> F["Verify + notes/ + MODEL-LOG.md"]
  F --> G["Recently Completed (max 10)"]
```

---

## Adding Agents Later (Anytime)

Start with **one** subscription in `single-folder` mode. Add another agent whenever you want:

```bash
node tools/manage-agents.cjs --list
node tools/manage-agents.cjs --enable "Codex"
node tools/manage-agents.cjs --add "MyAgent" --rule-file "MYAGENT.md" --stamp "Model X" --backup "Model Y"
```

When running 2+ agents side by side, switch to isolated sibling checkouts (`docs/PARALLEL-FOLDERS.md`):

```bash
node tools/manage-agents.cjs --spawn-folders
```

---

## CLI Cheat Sheet

| Command | What it does |
|---|---|
| `sh tools/session-start.sh` | Startup sync, hook activation, briefing & warnings |
| `node tools/query.cjs status` | Project config, enabled agents & stamps |
| `node tools/query.cjs card 1` | Inspect card `#001` + linked `cards/` spec |
| `node tools/query.cjs section team "sync"` | Read one heading section without dumping the whole file |
| `node tools/next-card.cjs --claim "Title" --by "Antigravity"` | Reserve the next unique `#NNN` card number |
| `node tools/stamp-card.cjs 1 "Carbon Orchestrator (backup: Neon Orchestrator)"` | Stamp a waiting card |
| `node tools/board-check.cjs` | Validate tags, duplicates, length limits, claims & roadmap |
| `node tools/tidy-check.cjs` | Check footer leaks, completed-card cap & `CLAUDE.md` size |
| `node tools/progress-map.cjs --check` | Ensure every open card belongs to a lane |
| `node tools/serve-board.cjs` | Launch visual Kanban & lane viewer on `http://127.0.0.1:4173` |
| `node tools/self-test.cjs` | Run full end-to-end template & bootstrap verification |

---

## Visual Board Viewer

Open the live browser Kanban board (zero dependencies):

```bash
node tools/serve-board.cjs
```

Or open `tools/board-viewer.html` directly and drag-and-drop your `.md` + `studio.json` files onto the window.

## Requirements

- **Node.js** 18+ (plain standard library, zero `npm install`)
- **Git** (with POSIX `sh` — built into macOS/Linux and Git for Windows)

## License

[MIT](LICENSE)
