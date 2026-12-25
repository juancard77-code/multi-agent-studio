# Single-Folder vs. Parallel Multi-Folder Mode

## Single-Folder Mode (Default)
Best when starting with **1 subscription** (e.g., Antigravity only, Claude Code only, or Codex only).
- Everything lives in one repo directory.
- You still get Heavyweight + Workhorse tier separation via `⚙️` stamps and `docs/MODEL-LOG.md`.
- `.githooks/pre-commit` enforces board tidiness automatically.

## Parallel Multi-Folder Mode
Switch when running **2+ AI coding agents simultaneously** so each agent works in its own Git checkout without colliding on uncommitted files or rule files:

```bash
# 1. Enable the second agent
node tools/manage-agents.cjs --enable "Codex"

# 2. Switch to multi-folder mode and create sibling clones
node tools/manage-agents.cjs --spawn-folders
```

For a project with `"slug": "orbital-sim"`, this creates sibling checkouts next to your primary folder:
- `orbital-sim/` — primary folder (e.g., `Main Claude` or lead checkout)
- `orbital-sim-antigravity/` — Antigravity
- `orbital-sim-codex/` — Codex
- `orbital-sim-grok/` — Cursor / Grok

Each clone has `git config core.hooksPath .githooks` enabled automatically, and `tools/pre-commit-check.cjs` prevents any agent from editing another agent's owned rule files.

> **Tip:** Set `git remote add origin <your-repo-url>` before running `--spawn-folders` if you want sibling folders to sync via GitHub instead of cloning locally.
