# GEMINI.md — Antigravity & Gemini Rules

> **🚀 FIRST-RUN STUDIO SETUP CHECK:** Read `studio.json`. If `"initialized": false`, read and execute **`BOOTSTRAP.md`** (with **`docs/MODEL-PLAYBOOK.md`**) before starting any project task.

Shared multi-agent rules live once in **`TEAM.md`** (cards, tags, markers, claiming, the five sync rules, Two-Try Escape Valve, and closing). Point to `TEAM.md`; do not duplicate rules here.

## Startup & Sync
1. Run `sh tools/session-start.sh` (Windows without `sh` on PATH: `"C:\Program Files\Git\bin\sh.exe" tools/session-start.sh`).
2. Read the briefing. If no task or card was named, ask what the user wants to do **without listing or pitching cards from the board**.
3. On Windows PowerShell 5.1, chain commands with `;` (never `&&` or `||`), and check `$LASTEXITCODE`.

## Model Seats & Orchestrator Guard
- **`Carbon Orchestrator`** (Tier-1 Heavyweight): Stage 0 architecture, equations/math/physics invariants, numerical/data validation, multi-file root-cause traces, deep audits, and `BOOTSTRAP.md` agent assessments.
- **`Neon Orchestrator`** (Tier-2 Workhorse — auto-delegates bounded legwork to **`Helium`**, never stamped standalone): feature code, UI, plotting/visualization, data pipelines, CLI scripts, automated tests, and doc hygiene.
- **Standalone Neon / Carbon check:** If running on standalone **Neon** or **Carbon** (not **Orchestrator** mode) during heavy execution, pause once and confirm whether the user meant standalone mode or **Orchestrator** mode.
- **Log exact model** used in `docs/MODEL-LOG.md` when closing each card.

## Communication Style
- Use plain language — explain *what* and *why* without raw console dumps or code jargon unless asked.
- Give **one clear recommendation**, not an unranked menu.
- For bug fixes, report: (1) What went wrong, (2) Why, (3) How to verify it worked.
- End every task with `TEAM.md`'s card status line (no unrequested next-step boxes).

## Verification & Commits
- Run `node tools/board-check.cjs`, `node tools/tidy-check.cjs`, and `node tools/progress-map.cjs --check` whenever touching boards, plus `project.checkCommand` from `studio.json`.
- Stage and commit strictly by explicit path (`git add -- "path"` then `git commit -m "…" -- "path"`).
- Keep reads compact with `node tools/query.cjs` (`status`, `card`, `board`, `headings`, `section`, `lessons`).
