# Roblox Game Factory

An autonomous Roblox game development and live-operations platform. Specialised AI agents research,
build, test, publish, advertise and improve Roblox games. The owner sets the goals, the weekly
budget and the permissions, and watches everything from a dashboard.

> **Status: Phase 1 (foundation) is complete.** The orchestrator, durable task queue, budget
> ledger, security, Roblox configuration, style-reference guard and the full dashboard run. The
> agents that build and publish games come in Phases 2–7; see [docs/ROADMAP.md](docs/ROADMAP.md).
> The dashboard marks an agent as operational only when it actually works.

* [Architecture](docs/ARCHITECTURE.md)
* [Roblox platform capabilities & limits](docs/ROBLOX_PLATFORM_CONSTRAINTS.md)
* [Roadmap & verified status](docs/ROADMAP.md)
* [Reference projects / style guard](reference/README.md)

## Owner rules built in

* **Everything is published to your Community (group), never your personal account.** This rule is
  enforced in code and cannot be switched off.
* **Full autonomy, bounded by a weekly budget**, with a hard ledger, an emergency stop, and
  simulation mode until you enable real spending.
* **No exotic ideas.** Only proven genres, each backed by at least three verifiable successful
  comparable games.
* **A reference project must be available** (Loot to Enchant / Snipe for Pets / Snipe for Animals).
  Without a fresh reference snapshot, UI and asset work is blocked. Every UI is scored against it.

## Run with Docker

```bash
cp .env.example .env
```

Fill in `POSTGRES_PASSWORD`, `FACTORY_JWT_SECRET` and `FACTORY_MASTER_KEY`. To generate the master key:

```bash
docker compose run --rm migrate factory gen-master-key
```

```bash
docker compose up -d --build
```

Open <http://localhost:3000>. The first visit creates the owner account.

## Run locally (development)

Requires Python ≥ 3.12, Node 22, PostgreSQL 16 and Redis 7.

```bash
cd backend && python -m venv .venv && .venv/bin/pip install -e ".[dev]"
```

```bash
cd backend && .venv/bin/factory migrate
```

Start each of these in its own terminal from `backend/`. Settings are read from `backend/.env`;
see `.env.example`.

```bash
.venv/bin/factory api
```

```bash
.venv/bin/factory worker
```

```bash
.venv/bin/factory scheduler
```

```bash
cd frontend && npm install && npm run dev
```

## Tests

Tests need a PostgreSQL database `factory_test` that the user `factory` can access.

```bash
cd backend && .venv/bin/pytest -q
```

```bash
cd frontend && npx tsc --noEmit && npm run build
```

## First-time setup checklist (Dashboard → Settings)

1. **Roblox:** enter your community's group ID. Store an Open Cloud key created on a dedicated
   account that is a member of the community. Register the empty experiences you created inside
   the community as experience slots.
2. **Style reference:** upload Loot to Enchant / Snipe for Pets as `.rbxlx`, or the JSON from
   `reference/export_style.luau`.
3. **AI provider:** store an Anthropic API key and click *Test connection*.
4. **Budget:** authorise e.g. €100 over 7 days, repeating weekly. It stays in simulation until you
   turn on *Allow real spending*.

The Overview page shows a readiness checklist with everything that is still missing.
