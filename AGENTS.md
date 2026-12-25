# AGENTS.md — Codex Workspace Rules

> **🚀 FIRST-RUN STUDIO SETUP CHECK:** Read `studio.json`. If `"initialized": false`, read and execute **`BOOTSTRAP.md`** (with **`docs/MODEL-PLAYBOOK.md`**) before starting any project task.

Shared multi-agent rules live once in **`TEAM.md`**. This file governs Codex sessions (`[Codex]` tag).

## Startup & Sync
1. Run `sh tools/session-start.sh` (Windows without `sh`: `"C:\Program Files\Git\bin\sh.exe" tools/session-start.sh`).
2. If no card or task was named, ask what the user wants to do without pitching cards from the board.
3. On Windows PowerShell 5.1, use `;` (never `&&` or `||`) and check `$LASTEXITCODE`.

## Model Seats & Subagent Discipline
- **`Astra`** (Tier-1 Heavyweight; backups: `Sol`, `Opus`): systems/state/numerical invariants, multi-file root-cause bug traces, migrations, complex geometry, and independent technical audits.
- **`Sol`** (Tier-2 Workhorse; backups: `Astra`, `Neon Orchestrator`): clean single-subsystem implementation, CLI tools, data scripts, and automated tests.
- **Helper discipline:** Default **solo** for direct file reads, `query.cjs`, and short checks. Delegate only bounded multi-step legwork to **`Terra`** (never stamped standalone), reuse the same helper session for follow-ups, and always specify the model explicitly.

## Verification & Commits
- Read `studio.json`'s `project.truthDoc` and use `node tools/query.cjs` before reading large files.
- Run `project.checkCommand`, `node tools/board-check.cjs`, `node tools/tidy-check.cjs`, and `node tools/progress-map.cjs --check` before committing.
- Stage and commit strictly by explicit path (`git add -- "path"` then `git commit -m "…" -- "path"`).
- Log exact model used in `docs/MODEL-LOG.md` when closing a card and end with `TEAM.md`'s card status line.
