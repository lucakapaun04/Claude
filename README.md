# Roblox Game Factory

An autonomous Roblox game studio. AI agents research proven game formats, design, build, test,
publish, measure and improve Roblox games inside a weekly budget. The owner watches everything
from a dashboard.

* [Architecture](docs/ARCHITECTURE.md)
* [Roblox platform capabilities & limits](docs/ROBLOX_PLATFORM_CONSTRAINTS.md)
* [Roadmap & verified status](docs/ROADMAP.md)
* [Reference projects / style guard](reference/README.md)

## Kurzanleitung (Deutsch)

**Wo es läuft:** auf deinem PC, auf dem Roblox Studio installiert ist. Die Fabrik nutzt zwei
Dinge, die du schon hast, statt API-Keys:

* **Roblox Studio** mit eingeschaltetem MCP-Server. Damit nutzt sie deinen eigenen Studio-Login
  für Playtests, Publishing und Analytics. Einen Open-Cloud-Key brauchst du nicht.
* **Claude Code** (`claude`, einmal eingeloggt). Damit läuft die KI über dein normales
  Claude-Kontingent, ohne API-Guthaben.

**Einmalig einrichten:**
1. Docker Desktop, Python 3.12+, Node 22 und Claude Code installieren und `claude` einmal starten und einloggen.
2. In Roblox Studio: Assistant → … → Manage MCP Servers → „Enable Studio as MCP server“.
3. Im Repo `scripts/start.ps1` (Windows) bzw. `scripts/start.sh` (macOS) ausführen. Beim ersten Lauf
   `POSTGRES_PASSWORD` in `.env` setzen und das Skript noch einmal starten.
4. Im Browser unter http://localhost:3000 das Owner-Konto anlegen.
5. **Settings → Roblox:** Gruppen-ID deiner Community eintragen, danach „Check connection now“.
6. **Settings → Style reference → Link:** Pfad zu deiner `Loot to Enchant.rbxl` in Downloads.
   Speicherst du die Datei in Studio neu, liest die Fabrik sie automatisch wieder ein.
7. **Budget:** z. B. 100 € für 7 Tage, wöchentlich wiederholend. Es bleibt in der Simulation, bis du
   „Allow real spending“ einschaltest.

**Was danach von selbst passiert:** Recherche → Konzept (nur bewährte Genres, mindestens 3 belegte
Vergleichsspiele) → Design-Dokument → Spiel bauen → Gates A–D (Code, Gameplay in Studio, Balancing,
Stil gegen dein Referenzprojekt) → Release → Publish → tägliche Analytics → datenbasierte Updates mit
Erfolgsmessung und Rollback.

**Ein Klick, den Roblox erzwingt:** Für Experiences gibt es keine offizielle API. Ist ein *neues*
Spiel fertig, öffnet die Fabrik es in Studio, und unter Approvals steht „Publish once from Studio“:
einmal File → Publish to Roblox As → deine Community, dann Approve. Die Fabrik prüft, dass das Spiel
der Community gehört (nie deinem Account). Alle späteren Updates laufen automatisch. Experiences von
eingestellten Spielen werden wiederverwendet.

## Owner rules built in

| Rule | How it is enforced |
|---|---|
| Publish only to the community, never the personal account | Ownership is checked in Studio (`game.CreatorType == Group`, `CreatorId == your group`) or via Open Cloud before every publish. The rule cannot be disabled |
| Full autonomy, only a weekly limit | `full_within_budget` is the default. One ledger serialises every reservation. Emergency stop is available |
| No exotic ideas | Only proven genres that have a production template. Each idea needs at least 3 cited roblox.com comparables. Novelty is limited to 0.1–0.35 |
| Reference project always accessible | The style guard blocks UI/asset work without a fresh reference. Every build inherits its palette, fonts, radii and tween timing. Gate D scores it |

## Development

Requires Python ≥ 3.12, Node 22, PostgreSQL 16 and optionally Redis 7. Tests need a `factory_test`
database that the user `factory` can access.

```bash
cd backend && python -m venv .venv && .venv/bin/pip install -e ".[dev]"
```

```bash
cd backend && .venv/bin/pytest -q
```

```bash
cd frontend && npm ci && npx tsc --noEmit && npm run build
```

The backend runs as four processes from `backend/`: `factory api`, `factory worker`,
`factory scheduler` and the web app (`npm start` in `frontend/`). Docker Compose can run the
whole stack. Studio play-tests and the Claude CLI need the native processes on the Studio
machine, so on that machine use only `docker compose up -d postgres redis`.
