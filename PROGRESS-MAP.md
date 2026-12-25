# Progress Map — Ordered Work Lanes

*Defines the lanes, their order, and what can run in parallel. Live status is computed from the boards via `node tools/progress-map.cjs` (`--brief` for startup, `--check` to verify every open card has a lane).*

## The lanes

### 🏗️ Setup & Core Architecture
- **Runs on:** Lead agent (Heavyweight seat for architecture/invariants, Workhorse seat for scaffolding).
- **One at a time:** yes
- **Order:** #000

### 🧩 Features & Implementation
- **Runs on:** Workhorse builder seat (escalate hard bugs to Heavyweight).
- **One at a time:** no
- **Cards:** (none yet)

### 🔍 Verification, Audits & Polish
- **Runs on:** Heavyweight for deep audits and numerical validation; Workhorse/Desk for automated check sweeps.
- **One at a time:** no
- **Cards:** (none yet)
