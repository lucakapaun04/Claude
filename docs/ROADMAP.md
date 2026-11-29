# Roadmap and status

Status words: **done** = implemented and covered by automated tests or a browser walkthrough;
**partial** = code exists but has not been verified against the real Roblox platform;
**planned** = designed only.

## Phase 1 — Working foundation (this milestone)

| Item | Status | Evidence |
|---|---|---|
| Repository structure, Docker Compose, Dockerfiles, CI | done | `docker compose config` valid. Images not built here (no Docker daemon) |
| Database schema + migrations (all phases' tables) | done | Alembic `0001`; `alembic check` clean |
| Owner authentication (setup, login, logout, sessions, CSRF) | done | `tests/test_api.py`, browser walkthrough |
| Durable task queue (leases, fencing, retries, deps, idempotency, waiting) | done | `tests/test_queue.py` (incl. 8 concurrent claimers) |
| Orchestrator loop, scheduler, worker, recovery, daily summary | done | `tests/test_orchestrator.py`; ran live against Postgres + Redis |
| Agent execution logs / activity feed / audit log, SSE live updates | done | API tests; live feed in the browser |
| Budget configuration + central ledger + emergency stop | done | `tests/test_ledger.py` (concurrency, idempotency, overrun, weekly rollover) |
| Roblox configuration (community, encrypted key, experience slots, verification task) | partial | Mock-transport tests only; first real call needs the owner's key |
| Style reference import, guard, conformance scoring | done | `tests/test_style.py` with synthetic fixtures. The owner's real projects have not been imported yet |
| `export_style.luau` | partial | Not executed in Studio from this environment |
| AI provider configuration (Claude, swappable interface) | partial | Settings and storage are tested. The live call was not run (no key) |
| Admin dashboard (all sections) | done | Built with `next build`; Playwright walkthrough in light, dark and mobile |

## Phase 2 — Autonomous development MVP (next)

1. Market research agent: proven-genre shortlist → evidence collection (comparable experiences,
   their mechanics, public stats) wrapped as untrusted input → concept scoring under
   `ConceptPolicy` → GDD generation (all 14 required sections) → stored in `game_concepts` /
   `design_documents` with sources.
2. Workspace manager: one git repo per game, Rojo project template derived from the active
   reference's style profile (palette/fonts/radii/tweens as a shared `Theme` module).
3. Game development agent: Claude tool-use loop restricted to the game workspace (read/write/
   search files, run gates), server-authoritative architecture, DataStore session locking.
4. QA agent: Gate A (luau-analyze, selene, stylua), Gate B (Luau Execution on the testing slot),
   Gate C (Studio MCP playtest script), Gate D (performance + style conformance).
5. One genre template end-to-end (e.g. simulator / loot-and-upgrade), producing a playable place
   file that passes all gates locally.

## Phase 3 — Roblox integration
Publishing workflow (artifact → ownership re-check → upload → operation poll → verify version →
record release), rollback, release approval rules, metadata/icon updates, server restarts.

## Phase 4 — Analytics
Analytics Query API connector, daily time series, problem detection with minimum samples and
confidence thresholds, ranked hypotheses → optimisation tasks, post-release evaluation.

## Phase 5 — Advertising
Ads API client, creative generation + validation, campaign creation via ledger reservation
(idempotent on `creation_idempotency_key`), spend polling → `record_observed_spend`, pause rules,
reallocation within limits. Simulation mode until the owner enables real spend.

## Phase 6 — Updates & live events
Bug-fix and content-update workflows, server-authoritative event scheduling, activation/rollback
plans, impact comparison.

## Phase 7 — Portfolio autonomy
Multi-game prioritisation, cross-game learning from `knowledge_entries` with evidence levels,
resource allocation, long-running operation hardening.
