# BOOTSTRAP.md — First-Run Studio Setup & Agent Assessment

Run this wizard whenever `studio.json` has `"initialized": false`. Any agent can run it first — **Antigravity (Carbon Orchestrator)**, **Claude Code (Opus/Fable)**, **Codex (Astra/Sol)**, or **Cursor/Grok**.

Read `docs/MODEL-PLAYBOOK.md` first so your model routing and agent recommendations are grounded.

---

## Phase 1 — Understand the Project & Available Subscriptions

1. Read what the user already gave you: project goal, domain, tech stack (if any), and any pasted prompts or specs.
2. Check which AI agent subscription(s) they are starting with (e.g., *"only Antigravity"*, *"Claude Code + Codex"*).
   - **Ask at most ONE brief message** only if something critical is genuinely missing (for example, if they opened the repo with no project description at all).
   - If the user already pasted their prompts/goals and named their starting agent, **skip extra questions and go straight to Phase 2 and Phase 3**.
3. **Default to Single-Folder Mode (`"workflow.mode": "single-folder"`)** when the user starts with 1 subscription. Switch to `multi-folder` only when they run 2+ agents side by side (`docs/PARALLEL-FOLDERS.md`).

---

## Phase 2 — Deliver the 2-Part Model & Agent Execution Assessment

Present a clear, plain-language assessment grounded in `docs/MODEL-PLAYBOOK.md`:

### Part 1: Immediate Execution Plan (Using What You Have Today)
- Break every user prompt/goal into ordered cards (`#001`, `#002`, ...) and stages.
- For each card/stage, assign an exact `⚙️ Primary (backup: Fallback)` stamp from the models the user **already owns**:
  - *Example (Antigravity only):*
    - **Carbon Orchestrator** — Stage 0 architecture, equations/math/physics invariants, numerical validation, convergence/conservation checks, and deep cross-file audits.
    - **Neon Orchestrator** (auto-delegating bounded legwork to **Helium**) — UI, interactive plots/visualizations, data pipelines, CLI scripts, boilerplate, and automated regression tests.
  - *Example (Claude Code only):* **Fable** / **Opus** for architecture, theory, and coupled logic; **Opus** (delegating bounded edits to **Sonnet**/**Haiku**) for implementation and tests.
  - *Example (Codex only):* **Astra** for invariants, multi-file math/simulation bugs, and complex geometry; **Sol** (delegating bounded work to **Terra**) for clean subsystems, tools, and tests.

### Part 2: External Agent Value Assessment (Honest Trade-Offs)
- Score whether adding another agent (`Codex`, `Main Claude`, or `Grok`) would meaningfully improve specific stages of *this* project — or whether the current subscription already covers them cleanly:
  - Be specific about **which exact stages** would benefit and why (e.g., independent cross-model blind verification of critical math/physics equations, specialized systems/Rust migrations, or fast test sweeps).
  - Be equally honest about **what does NOT justify paying for another subscription**.
- **End with ONE clear recommendation** (not a menu of equally weighted options), and remind the user they can add or remove any agent later with:
  ```bash
  node tools/manage-agents.cjs --enable "Codex"
  ```

---

## Phase 3 — Initialize the Studio Mechanically

Carry out these steps cleanly in order:

1. **Update `studio.json`:**
   - Set `"initialized": true`.
   - Fill `project.name`, `project.slug` (lowercase kebab-case), `project.summary`, `project.truthDoc` (keep `PROJECT-RULES.md` or rename to a domain name like `PHYSICS-RULES.md`), and `project.checkCommand`.
   - Set `workflow.mode` (`"single-folder"` or `"multi-folder"`) and `workflow.leadAgent` (the agent running this setup).
   - Enable only the agent(s) the user actually has right now (`"enabled": true` / `false`).
   - Run:
     ```bash
     node tools/manage-agents.cjs --sync-boards
     ```
2. **Write the Domain Source-of-Truth Document (`project.truthDoc`):**
   - Record core goals, units/conventions, equations/invariants, key assumptions, and how correctness is verified.
   - Keep it factual and concise — update it whenever a rule changes.
3. **Populate `WHERE-TO-CHANGE-THINGS.md`:**
   - Map planned/existing folders and modules so future sessions find code fast without scanning the whole repo.
4. **Replace Starter Card `#000` with Real Stamped Cards:**
   - Remove the starter `#000` card from `MAIN-BOARD.md` and `PROGRESS-MAP.md`.
   - Reserve each real card number with:
     ```bash
     node tools/next-card.cjs --claim "Short card title" --by "<LeadAgent>"
     ```
   - Write crisp 1-line cards (`<= 400 chars`) on `MAIN-BOARD.md` (`## 🎯 Up Next (Top Priorities)`) or `BACKLOG.md` (under the owning agent's section).
   - Put exact `⚙️ Primary (backup: Fallback)` stamps on each card (or `🏷️ needs model: <LeadAgent>` if deferring stamping).
   - If a prompt has rich detail or acceptance criteria, save the full prompt verbatim in `cards/<num>-<slug>.md` and link it from the 1-line card!
   - Place every open card in an ordered lane inside `PROGRESS-MAP.md` (mark `One at a time: yes` for sequential dependency chains).
5. **Verify & Commit:**
   - Run:
     ```bash
     node tools/board-check.cjs
     node tools/tidy-check.cjs
     node tools/progress-map.cjs --check
     ```
   - Fix any reported issues until all three exit `0`.
   - Stage and commit initialization by explicit path:
     ```bash
     git add -- studio.json MAIN-BOARD.md BACKLOG.md PROGRESS-MAP.md PROJECT-RULES.md WHERE-TO-CHANGE-THINGS.md tools/card-ledger.json
     git commit -m "Initialize studio for <Project Name>" -- studio.json MAIN-BOARD.md BACKLOG.md PROGRESS-MAP.md PROJECT-RULES.md WHERE-TO-CHANGE-THINGS.md tools/card-ledger.json
     ```
     (Include any `cards/*.md` files or rule files you created/updated in both commands.)
   - If a writable project `origin` remote exists (not the starter template), run `git pull --rebase` and `git push`.
6. **Finish cleanly:** Show a short summary of the initialized lanes, cards, and assessment, then ask which card the user wants to execute first (and do not start building it until they say so).
