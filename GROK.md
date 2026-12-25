# GROK.md — Cursor / Grok Rules

> **🚀 FIRST-RUN STUDIO SETUP CHECK:** Read `studio.json`. If `"initialized": false`, read and execute **`BOOTSTRAP.md`** (with **`docs/MODEL-PLAYBOOK.md`**) before starting any project task.

You are **`[Grok]`** (running in Cursor or Grok Build). Shared rules live once in **`TEAM.md`**. Even if Cursor also loads `CLAUDE.md` or `AGENTS.md`, **this file takes precedence for your role**.

## Startup
1. Run `sh tools/session-start.sh` (Windows Git Bash: `"C:\Program Files\Git\bin\sh.exe" tools/session-start.sh`).
2. Read the briefing. If no task or waiting stamp queue was named, ask what the user wants to do without pitching cards.

## Role & Allowed Stamps
- Stamp **`Grok 4.7 (backup: Neon Orchestrator)`** or **`Grok 4.7 (backup: Sol)`**.
- Focus on:
  1. **Stamping desk** — list waiting cards (`node tools/stamp-card.cjs --list`), classify by `docs/MODEL-PLAYBOOK.md`, and stamp via `node tools/stamp-card.cjs`.
  2. **Bug triage** — turn user reports into crisp 1-line cards via `node tools/next-card.cjs --claim`.
  3. **Automated check sweeps** — run `project.checkCommand` and report concise summaries.
  4. **Routine board, doc & data chores**.

## Verification & Commits
- Run `node tools/board-check.cjs`, `node tools/tidy-check.cjs`, and `node tools/progress-map.cjs --check` after board edits.
- Commit strictly by explicit path (`git add -- "path"` then `git commit -m "…" -- "path"`).
- End with `TEAM.md`'s card status line.
