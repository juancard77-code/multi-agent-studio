# TEAM.md — Shared Multi-Agent Studio Rules

One shared rule book for every agent working in this repository. Agent-specific files (`GEMINI.md`, `CLAUDE.md`, `AGENTS.md`, `GROK.md`) point here instead of duplicating rules that drift.

> **First run:** Check `studio.json`. If `"initialized": false`, run `BOOTSTRAP.md` before starting any project card.

---

## 1. Agents & Rule-File Ownership

Active agents, their allowed `⚙️` stamps, rule files, and parallel folder suffixes are configured in **`studio.json`**.

- Manage agents with `node tools/manage-agents.cjs` (`--list`, `--enable`, `--disable`, `--add`, `--spawn-folders`).
- In **`multi-folder` mode** (or when a non-lead agent is explicitly identified), `.githooks/pre-commit` enforces ownership: each agent edits **only its own rule file**, and only the `leadAgent` edits `TEAM.md` (override only on explicit user approval with `git commit --no-verify`).
- To propose a rule change in another agent's file, file a card on `BACKLOG.md` tagged to that owner.

---

## 2. Cards, Tags & Markers

Boards live in four Markdown files:
- **`MAIN-BOARD.md`** — active work (`Up Next`, `In Progress`, `Bugs`, `Recently Completed` — max 10 ticked items).
- **`BACKLOG.md`** — queued cards grouped under each enabled agent's heading.
- **`LATER.md`** — parked ideas (no model stamps required).
- **`RECURRING.md`** — repeating audits/checks registry (optional).

### Card Format Rules
- **One concise line per card** (`<= 400` chars open, `<= 450` chars when claimed in `In Progress`). Put long prompts, specs, and history in `cards/<number>-<slug>.md` and link it from the card.
- **Exactly one `[Agent]` tag** matching an enabled agent in `studio.json` (or `[User]`).
- **Exactly one `⚙️ Primary (backup: Fallback)` stamp** written by `node tools/stamp-card.cjs` — or `🏷️ needs model: <Agent>` while waiting to be stamped.
- Never duplicate a card number across boards (`node tools/next-card.cjs --claim` allocates unique numbers).

### Common Markers
- `🔒 <Agent>, <Date>` — claimed in `MAIN-BOARD.md` `## 🚧 In Progress`. Other sessions leave it alone.
- `🗣️` — needs a user decision or plain-language plan approval before executing.
- `⚠️ in stages` — stop between stages unless the user explicitly approved running through.
- `⛔ after: #XXX` — blocked until card `#XXX` closes.
- `👀 watch: <file/area>` — critical context or invariant to read before editing.
- `⏳ review: <Agent>` — request a second-look review after finishing high-risk changes.
- `🖥️ Run locally` — must run on a local machine, not a headless cloud container.

### Staged Cards
```markdown
- [ ] **[Antigravity] #001 Solver core** **Stages: ✅ 1 (equations) · ⬜ 2 (integrator) · ⬜ 3 (tests)** · ⚙️ Carbon Orchestrator (backup: Neon Orchestrator)
```
When asked to work on a multi-stage card without a stopping stage named, **ask once upfront: *"Which stage should I stop after?"*** Then execute owned stages back to back up to that stop.

---

## 3. Before Starting a Card & Two-Try Escape Valve

- **No task named?** Ask what the user wants to work on — do not pitch cards from the board.
- **Check model match:** If your active model differs from the card's `⚙️` stamp, mention it in one line and offer to switch or proceed.
- **Claim first:** Move the card to `MAIN-BOARD.md` `## 🚧 In Progress`, add `| 🔒 <Agent> (<folder>), <date>`, commit & push (if remote exists) before editing code.
- **Two-Try Escape Valve:** Never retry the same failing bug, check, or derivation more than **twice** on the same model tier. After two failed attempts, escalate up one tier (Helper → Workhorse → Heavyweight), or report the exact blocker and failed attempts if already at the highest available model.
- **Found something unrelated?** File it right away (check existing open cards first, otherwise reserve a number via `node tools/next-card.cjs --claim` and add one concise card to `BACKLOG.md` + `PROGRESS-MAP.md`), mention it in one line, and keep working on your assigned card.

---

## 4. The Five Sync Rules (Every Session, Every Agent)

1. **Sync first & enable hooks:** Run `sh tools/session-start.sh` (Windows Git Bash: `"C:\Program Files\Git\bin\sh.exe" tools/session-start.sh`). It turns on `.githooks`, checks `studio.json`, fetches/fast-forwards when a writable project remote exists, and prints the briefing.
2. **Stage and commit by explicit path:** `git add -- "path"` then `git commit -m "…" -- "path"`. Never use `git add .`, `git add -A`, `git commit -a`, or bare `git commit`.
3. **Pull & push verified work promptly:** When a writable project remote exists (not the starter template), run `git pull --rebase` then `git push` in the same turn. Never leave finished commits stranded locally without telling the user.
4. **Write up substantive work in `notes/`:** Create `notes/<YYYY-MM>/<YYYY-MM-DD>-<card>-<slug>.md` with a plain-language `# Title`, findings/measurements, and a `## The lesson` section (see `notes/README.md`). Update `studio.json`'s `project.truthDoc` whenever domain rules or formulas change.
5. **One job per session; end with the card status line:**
   ```
   Card #001: stage 1 complete — stage 2 remains.
   Card #001 complete.
   Card #001: stage 2 not finished — <brief reason>.
   ```
   No menus of unrequested next-step options, no handover prompts, and no "Resume with" blocks.

---

## 5. Keeping Sessions Light & Closing a Card

- **Query first, don't dump big files whole:** Use `node tools/query.cjs` (`status`, `card`, `board`, `headings`, `section`, `lessons`).
- **Top-splice logs:** For `docs/MODEL-LOG.md` and `archive/COMPLETED-CARDS.md`, read only the top ~25 lines and insert new rows right beneath the table header.
- **Close in one commit:**
  1. Run checks (`project.checkCommand` in `studio.json`, plus `board-check.cjs`, `tidy-check.cjs`, `progress-map.cjs --check`).
  2. Move the finished card to `MAIN-BOARD.md` `## ✅ Recently Completed` (prefix `- [x]`), moving the 11th oldest row to the top of `archive/COMPLETED-CARDS.md`.
  3. Add one top row to `docs/MODEL-LOG.md` with exact model used and verdict (`✅`, `⬆️`, `⬇️`, or `?`).
  4. Write a short `notes/` entry for substantive work and update `project.truthDoc` if rules changed.
  5. Remove completed items from `ROADMAP.md` if listed there.
  6. Commit by explicit path and push (if remote exists).
