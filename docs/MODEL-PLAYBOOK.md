# Model & Multi-Agent Playbook

A practical, domain-agnostic guide to matching **task difficulty and risk** to the right model seat — distilled from 1,700+ tracked cards logged empirically in `docs/MODEL-LOG.md`.

---

## 1. The 3-Seat Studio Architecture

Instead of treating every task equally (either wasting frontier quota on boilerplate or sending subtle math bugs to a lightweight model), separate work into three seats:

| Seat | What It Owns | Examples Across Subscriptions |
|---|---|---|
| **Tier-1 Heavyweight** (Architect & Verifier) | Equations & invariants, coupled multi-file bugs, Stage 0 scoping, numerical/domain validation, deep audits, migrations, high-risk reviews | Antigravity: **`Carbon Orchestrator`** · Claude Code: **`Fable`** · Codex: **`Astra`** |
| **Tier-2 Senior Workhorse** (Builder) | Bounded subsystems with clear specs, UI/components, plotting & interactive viewers, data loaders, CLI tools, regression tests, documentation | Antigravity: **`Neon Orchestrator`** · Claude Code: **`Opus`** · Codex: **`Sol`** |
| **Tier-3 Desk & Helpers** (Never Stamped Alone) | Triage, stamping queues, routine test sweeps, and bounded in-session legwork delegated by an orchestrator | Desk: **`Grok 4.7`** · In-session helpers: **`Helium`**, **`Terra`**, **`Sonnet`**, **`Haiku`** |

> **Core rule:** Stamp cards with **`Primary (backup: Fallback)`** using Tier-1 or Tier-2 orchestrators (or `Grok 4.7` for desk/sweep cards). Never stamp lightweight in-session helpers standalone on a board card.

---

## 2. Task-Nature Routing Matrix

Match the **nature of the work** — never a keyword in the title ("physics" in a CSS tooltip is still a UI edit).

### A. Mathematics, Physics, Astrophysics & Scientific Computing
| Work Type | Recommended Seat | Single-Agent (Antigravity) | Multi-Agent Best Fit |
|---|---|---|---|
| Deriving equations, coordinate transforms, units/dimensional checks, conservation laws | Tier-1 Heavyweight | `Carbon Orchestrator (backup: Neon Orchestrator)` | `Carbon Orchestrator` or `Astra` (cross-model second check!) |
| Numerical integrators, ODE/PDE solvers, stability & convergence verification | Tier-1 Heavyweight | `Carbon Orchestrator (backup: Neon Orchestrator)` | `Astra (backup: Opus)` or `Carbon Orchestrator (backup: Opus)` |
| Multi-file scientific/simulation invariant bugs (silent drift, NaNs, bad boundaries) | Tier-1 Heavyweight | `Carbon Orchestrator (backup: Neon Orchestrator)` | `Astra (backup: Opus)` |
| Data ingestion, FITS/CSV/JSON parsers, batch scripts, unit tests, plots & charts | Tier-2 Workhorse | `Neon Orchestrator (backup: Carbon Orchestrator)` | `Neon Orchestrator (backup: Sol)` or `Sol` |
| Interactive web/notebook explorers, dashboards, visual explanations | Tier-2 Workhorse | `Neon Orchestrator (backup: Carbon Orchestrator)` | `Neon Orchestrator (backup: Sol)` |
| Literature framing, methodology design, paper/report structure & trade-offs | Tier-1 Heavyweight | `Carbon Orchestrator (backup: Neon Orchestrator)` | `Carbon Orchestrator` or `Opus` |

### B. Web, Mobile & Desktop Software
| Work Type | Recommended Seat | Single-Agent (Antigravity) | Multi-Agent Best Fit |
|---|---|---|---|
| System architecture, auth/data schemas, state-machine invariants | Tier-1 Heavyweight | `Carbon Orchestrator` | `Opus` / `Astra` / `Carbon Orchestrator` |
| Feature UI, API endpoints, styling, forms, build tooling, test suites | Tier-2 Workhorse | `Neon Orchestrator` | `Neon Orchestrator` or `Sol` |
| Unknown-cause multi-file bug traces or race conditions | Tier-1 Heavyweight | `Carbon Orchestrator` | `Astra (backup: Opus)` |

### C. Simulations, Games, 3D Graphics & Systems / Rust
| Work Type | Recommended Seat | Single-Agent (Antigravity) | Multi-Agent Best Fit |
|---|---|---|---|
| Coupled economy / strategic AI / emergent balance rules | Tier-1 Heavyweight | `Carbon Orchestrator` | `Fable (backup: Opus)` |
| 3D geometry, raycasts, compound curves, shaders, cross-engine ports | Tier-1 Heavyweight | `Carbon Orchestrator` | `Astra (backup: Sol)` |
| Standard 3D/scene overlays, UI HUDs, asset wiring, performance harnesses | Tier-2 Workhorse | `Neon Orchestrator` | `Neon Orchestrator (backup: Sol)` |

### D. Audits, Deep Reads & Security
| Work Type | Recommended Seat | Single-Agent (Antigravity) | Multi-Agent Best Fit |
|---|---|---|---|
| Whole-codebase deep reads, statistical sweeps, large-context synthesis | Tier-1 Heavyweight | `Carbon Orchestrator` | `Carbon Orchestrator (backup: Opus)` |
| Defensive security & untrusted-input hardening | Tier-1 Heavyweight | `Carbon Orchestrator` | Dedicated security seat / `Opus` |
| Routine board/doc trimming, test suite sweeps, bug triage | Tier-2 / Desk | `Neon Orchestrator` | `Grok 4.7` or `Neon Orchestrator` |

---

## 3. Single-Agent vs. Multi-Agent Scaling

- **Starting with 1 subscription (Recommended default):**
  Stay in **`single-folder` mode**. You already get both Heavyweight and Workhorse seats inside one app (e.g., Antigravity's `Carbon Orchestrator` + `Neon Orchestrator`). Focus on crisp 1-line cards, automated verification checks, and logging every finished card in `docs/MODEL-LOG.md`.
- **When adding a 2nd agent actually pays off:**
  1. **Cross-model blind verification:** A second model family (`Astra` checking `Carbon`'s numerical derivations, or `Opus` reviewing `Astra`'s architecture) catches blind spots a single model family shares with itself.
  2. **Parallel throughput:** Switch to **`multi-folder` mode** (`node tools/manage-agents.cjs --spawn-folders`) so two agents work on independent lanes simultaneously without overwriting each other's uncommitted files.
  3. **Quota resilience:** When one provider hits a weekly/hourly limit, your backup stamp keeps work moving cleanly.

---

## 4. How the Playbook Learns (`docs/MODEL-LOG.md`)

Every finished card appends one row at the **top** of `docs/MODEL-LOG.md`:
- `✅` — The stamped model solved the card cleanly without escalating.
- `⬆️` — Too light: escalated after hitting the **Two-Try Escape Valve** (2 failed attempts on the same bug/check/math gate).
- `⬇️` — More than needed: a cheaper workhorse clearly would have handled it.
- `?` — A different (non-backup) model ran; do not treat as proof of the stamp.

After ~15–20 completed cards, review the log and tighten your stamps so Heavyweight quota goes strictly to the work that earns it.
