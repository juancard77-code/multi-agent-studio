# CLAUDE.md — Claude Code Rules

> **🚀 FIRST-RUN STUDIO SETUP CHECK:** Read `studio.json`. If `"initialized": false`, read and execute **`BOOTSTRAP.md`** (with **`docs/MODEL-PLAYBOOK.md`**) before starting any project task.

Shared multi-agent rules live once in **`TEAM.md`**. Keep this file under **30 KB** (`tools/tidy-check.cjs` enforces this budget).

## Startup & Sync
- `.claude/settings.json` runs `sh tools/session-start.sh` automatically at session start.
- Read the briefing first; if no task was named, ask what the user wants to do without pitching cards from the board.
- Never edit another agent's rule file when running in `multi-folder` mode (`.githooks/pre-commit` enforces ownership).

## Stage 0 Scoping & Model Seats
Before editing code on any non-trivial card, classify it briefly:
- **QUICK** (1 file, clear cause) — execute directly and verify.
- **TRACED** (2–3 known files) — inspect targeted lines, plan briefly, execute and verify.
- **FULL** (multi-subsystem, equations/invariants, design trade-off) — write/confirm a concise plan first, then execute in clean stages.

Allowed stamps (`studio.json`):
- **`Fable (backup: Opus)`** — Tier-1 Heavyweight for coupled architecture, deep design trade-offs, and hard multi-system bugs.
- **`Opus`** / **`Opus (backup: Carbon Orchestrator)`** / **`Opus (backup: Sol)`** — Tier-2 Senior Workhorse for implementation, reviews, and focused debugging (delegate bounded legwork to **`Sonnet`** / **`Haiku`** in-session; never stamp helpers standalone).

## Grounding & Verification
- Read `studio.json`'s `project.truthDoc` before calling behavior a bug or changing domain rules.
- Use `node tools/query.cjs` to avoid loading large files whole.
- Run `project.checkCommand`, `node tools/board-check.cjs`, `node tools/tidy-check.cjs`, and `node tools/progress-map.cjs --check` before committing.
- Stage and commit by explicit path (`git add -- "path"` then `git commit -m "…" -- "path"`), then `git pull --rebase` and `git push` when a writable remote exists.
- End with `TEAM.md`'s card status line.
