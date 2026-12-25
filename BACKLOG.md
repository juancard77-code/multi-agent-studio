# Backlog — Queued Cards

*Cards waiting to move to `MAIN-BOARD.md`. Run `node tools/manage-agents.cjs --enable "<Agent>"` to add sections for additional agents.*

## 🛠️ Antigravity

## 📖 Legend

- `[Agent]` — Owning agent tag (`studio.json` defines enabled agents).
- `⚙️ Primary (backup: Fallback)` — Model stamp assigned via `node tools/stamp-card.cjs`.
- `🏷️ needs model: <Agent>` — Waiting to be stamped.
- `🔒 <Agent>, <Date>` — Claimed in `MAIN-BOARD.md` `## 🚧 In Progress`.
- `🗣️` — Requires user approval/decision before executing.
- `⛔ after: #XXX` — Blocked on an earlier card.
- `👀 watch: <area>` — Key file or invariant to check before editing.

%% kanban:settings
```json
{"kanban-plugin":"board"}
```
%%
