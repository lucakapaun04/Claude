# Architecture

Roblox Game Factory is an autonomous studio: specialised AI agents research, build, test, publish,
advertise and operate Roblox games under an owner-defined budget and policy. This document
describes the target architecture and marks what exists today (Phase 1).

## 1. System overview

```
                ┌─────────────────────────── Owner (browser) ────────────────────────────┐
                │  Next.js dashboard: overview · portfolio · development · budget ·       │
                │  analytics · AI activity · approvals · settings      (SSE live updates)  │
                └──────────────────────────────┬──────────────────────────────────────────┘
                                               │ same-origin /api (cookie session + CSRF header)
┌──────────────────────────────────────────────▼──────────────────────────────────────────────┐
│ FastAPI  (auth · settings · secrets · budget · approvals · references · tasks · activity)   │
└───────┬───────────────────────────────┬───────────────────────────────┬─────────────────────┘
        │                               │                               │
        ▼                               ▼                               ▼
┌──────────────┐   enqueue tick  ┌──────────────────────┐   pub/sub ┌─────────┐
│  Scheduler   │ ──────────────► │ PostgreSQL           │ ◄───────► │  Redis  │
└──────────────┘                 │ • tasks / workflows  │           └────▲────┘
                                 │ • budget ledger      │                │ live events
┌──────────────────────────┐     │ • approvals, audit   │                │
│ Workers (N processes)     │◄───►│ • activity feed      │────────────────┘
│  claim (SKIP LOCKED) →    │     │ • secrets (encrypted)│
│  agent handler →          │     │ • portfolio, memory  │
│  complete / wait / fail   │     └──────────────────────┘
└───────┬──────────────────┘
        │ tool calls, each permission-checked per agent
        ├──► LLM provider interface ──► Anthropic (Claude)        [swappable]
        ├──► Roblox Open Cloud client (community-ownership checked)
        ├──► Style guard / reference profile (Loot to Enchant, Snipe for Pets, …)
        ├──► Claude Code CLI (owner's subscription) for research, design, sandboxed coding
        ├──► Game workspaces (one git + Rojo repo per game, .rbxlx builder)
        └──► Roblox Studio built-in MCP: play-tests, ownership checks, open_cloud_invoke
             (publish, analytics) with the owner's own login — no API key
```

## 2. Key decisions

| Decision | Choice | Why |
|---|---|---|
| Backend language | Python 3.13 + FastAPI | Mature async stack, first-class Anthropic SDK, simple ops on one machine |
| Workflow engine | Postgres-backed durable queue (not Temporal yet) | The ledger, approvals and tasks must change atomically in one DB; one fewer cluster to run 24/7 on a home server. `queue/engine.py` is small and swappable |
| Delivery semantics | At-least-once + leases + fencing + idempotency keys | Survives crashes and restarts without double effects; handlers must be idempotent |
| Live updates | Server-sent events fed by Redis pub/sub | Works across API/worker processes; DB remains source of truth |
| Money | Integer minor units, append-only ledger, derived balances | No float errors, full audit, no "balance drift" |
| Secrets | Fernet encryption with a master key outside the DB; plaintext only in outbound HTTP clients | DB dumps and logs never contain usable credentials |
| Frontend | Next.js 16 / React 19 / Tailwind 4, same-origin API proxy | `SameSite=Strict` session cookie, no CORS credentials needed |

## 3. Agents

| Agent | Phase | Responsibility | Status |
|---|---|---|---|
| Orchestrator (CEO) | 1 | Control loop, recovery, budget periods, readiness, daily summary, portfolio planning | **operational** |
| Roblox integration | 1 | Key introspection, community-ownership verification of experience slots | **operational** (mock-tested; needs real key) |
| Style reference curator | 1 | Extracts the style profile from the reference project | **operational** |
| Market research & ideas | 2 | Proven-genre research with web search, comparable evidence, scoring, GDDs, revisions | **operational** |
| Game development | 2 | Template-based Luau project + sandboxed agentic customization, build | **operational** |
| Environment & assets | 2 | Procedural map from config; custom dressing via the dev agent | partial (no mesh/thumbnail generation) |
| QA | 2 | Gates A–D (B/C in Studio) | **operational** |
| Publishing | 3 | First publish in Studio (verified), automatic updates | **operational** (unverified live) |
| Analytics | 4 | Analytics Query API → time series → issues → revisions → evaluation/rollback | **operational** (unverified live) |
| Advertising | 5 | Ledger-funded daily budgets, simulation | partial |
| Live events | 6 | Config-driven server-authoritative events in the template | partial |

The dashboard shows an agent as *operational* only when a task handler for it is registered.

### Agent contract

```python
@registry.register("kind.name", agent="agent_name", description="…", safe_during_stop=False)
async def handler(ctx: TaskContext) -> dict | None:
    async with ctx.sessionmaker() as session:
        await ctx.require(session, "action.name")   # default-deny permission matrix
        ...                                          # do idempotent work
        await ctx.log(session, ActivityKind.DECISION, "…", reasoning="…")
        await session.commit()
        return {"result": …}
```

Outcomes: return → `succeeded`; `PreconditionNotMet` → `waiting` (attempt not counted, retried
later); `NeedsApproval` → `awaiting_approval`; `PermanentError`/`PermissionDenied`/
`OwnershipViolation` → `failed` immediately; any other exception → retried with exponential backoff
until `max_attempts`.

## 4. Durable execution

* **Claim**: `UPDATE … WHERE id = (SELECT … FOR UPDATE SKIP LOCKED LIMIT 1)` ordered by priority;
  a task is claimable only when every dependency has succeeded.
* **Lease + heartbeat**: a worker extends its lease every `lease/3` seconds. Crashed workers' tasks
  are returned to the queue by the orchestrator's maintenance step.
* **Fencing**: completion requires `lease_owner = me AND status = running`, so a stale worker can
  never overwrite a newer attempt.
* **Idempotency keys** deduplicate enqueues (e.g. one orchestrator tick per time bucket, one Roblox
  verification per 6 h, one daily summary per day).
* **Emergency stop**: workers only claim task kinds flagged `safe_during_stop`.

## 5. Budget ledger

Every spending action must first `reserve()` funds. Reservation takes a row lock on the active
budget period (serialising all agents), re-checks idempotency under the lock, then checks:
emergency stop → real-spend switch → total limit → per-game limit → daily limit.

Exposure per reservation is `max(held, observed)`, where *held* = reserved − released and
*observed* = latest cumulative spend reported by Roblox. This enforces projected and observed
limits together; when delayed reporting makes observed spend exceed a hold, `record_observed_spend`
returns `overrun=True` and the advertising agent must pause the campaign. Periods can recur weekly
(the owner's "Wochenlimit"). Proven by tests, including 25 concurrent reservations against a
€100 budget (exactly 10 × €10 succeed).

## 6. Owner rules encoded as hard constraints

| Owner rule | Enforcement |
|---|---|
| Always publish to my **Community**, never my own account | `RobloxSettings.require_group_ownership` cannot be disabled; `upload_place_version` re-checks `Universe.group == groups/<id>` immediately before each upload; slots owned by users are marked rejected |
| Full permissions, only bounded by a weekly limit | `AutonomySettings.mode = full_within_budget` default; recurring weekly budget periods; ledger is the only path to spend |
| Ideas must not be exotic; proven, researched formats | `ConceptPolicy`: genre must be in `PROVEN_GENRES`, ≥ 3 verifiable successful comparables, novelty between 0.1 and 0.35 (Phase 2 research agent consumes this) |
| A reference project (Loot to Enchant / Snipe for Pets / Snipe for Animals) must always be open/accessible | Style guard blocks UI/animation/asset tasks unless exactly one fresh, unchanged reference snapshot is active; Gate D scores every UI against its profile |

## 7. Quality gates (Phase 2)

| Gate | Checks | Tooling |
|---|---|---|
| A — code | Luau syntax/types (`luau-analyze` strict), Selene lint, module graph, forbidden patterns (client-trusted economy, unvalidated remotes) | Rojo project + CLI tools in a sandboxed workspace |
| B — functional | ModuleScript unit tests; DataStore save/load against a *test* experience; remote validation | Open Cloud Luau Execution (headless, no physics) |
| C — gameplay | Simulated player completes the core loop; no softlocks; required content exists | Built-in Studio MCP: `start_stop_play`, `character_navigation`, `get_console_output`, `screen_capture` |
| D — production | Performance budget, asset licensing/moderation, metadata, **style conformance ≥ 0.8** vs. reference | Style profile + Studio stats |

## 8. Security

* Owner auth: argon2id passwords, server-side revocable sessions (JWT `jti`), `HttpOnly`,
  `SameSite=Strict`, CSRF header required on every state-changing request; first-run setup locked
  once an owner exists.
* Least privilege: default-deny agent permission matrix; containers run as an unprivileged user;
  agents have no shell on the host.
* Secrets: encrypted at rest; never returned by the API (fingerprint + last 4 only); registered with
  the redactor so they are scrubbed from logs, activity, audit and LLM prompts.
* Prompt injection: external content is wrapped as untrusted data (`wrap_untrusted`); agents cannot
  escalate because every side effect is gated by permissions, ledger, gates and ownership checks
  in code, not by model instructions.
* Audit log for settings, credentials, permissions, budgets, approvals and logins.

## 9. Data model (summary)

`users`, `auth_sessions`, `system_settings`, `secrets`, `agent_permissions`, `tasks`,
`task_dependencies`, `workflows`, `approvals`, `activity_events`, `audit_log`, `budget_periods`,
`ledger_entries`, `roblox_integrations`, `experience_slots`, `reference_projects`, `games`,
`game_concepts`, `design_documents`, `releases`, `test_runs`, `campaigns`, `metric_points`,
`knowledge_entries`, `llm_usage`. See `backend/factory/db/models.py` and the Alembic migration.
