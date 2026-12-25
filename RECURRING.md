# Recurring Studio Cadence

*Optional registry for repeating checks, deep reads, or audits. Add matching entries to `studio.json`'s `recurringLocks` array to hard-lock their `[Agent]` and `⚙️` stamp via `tools/stamp-card.cjs` and `tools/board-check.cjs`.*

## How it works
- Idle repeating checks live here instead of bloating `BACKLOG.md`.
- To claim a due run, add a 1-line `🔒` card with the same `#NNN` to `MAIN-BOARD.md` `## 🚧 In Progress`.
- When closing it, move the card to `Recently Completed`, reserve the next `#NNN` with `node tools/next-card.cjs --claim`, and update the table below in the same commit.

## Active Studio Cadence

| Series | Cadence | Pinned `[Agent]` & Stamp | Last Run | Next Due Card | Runbook |
|---|---|---|---|---|---|
