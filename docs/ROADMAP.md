# Status and roadmap

**done** means implemented and covered by automated tests (58 backend tests against real PostgreSQL)
or a browser walkthrough. **unverified live** means implemented and tested against fakes, but never
run against real Roblox Studio, the real Roblox APIs or the real Claude CLI from this build
environment. Those were not reachable here.

| Area | Status | Evidence / limits |
|---|---|---|
| Foundation: schema, migrations, auth, durable queue, orchestrator, scheduler, worker, activity/audit, SSE | done | `test_queue`, `test_api`, `test_orchestrator`; ran live with Postgres + Redis |
| Budget ledger: weekly recurrence, limits, idempotency, overrun detection, emergency stop | done | `test_ledger` (25 concurrent reservations) |
| Dashboard (all sections, light/dark/mobile) | done | `next build`, Playwright walkthrough |
| Style reference: `.rbxl` binary, `.rbxlx`, exporter JSON, linked files with auto re-import, guard, conformance | done | `test_rbxl_binary` cross-validated on rbx-test-files, `test_style`, `test_api`. Your Loot to Enchant file has not been read yet |
| AI via Claude Code CLI (subscription) or Claude API | unverified live | `test_pipeline_e2e` with a fake CLI. CLI flags were checked against `claude --help` 2.1.332 |
| Roblox via Studio MCP (no key), optional API key | unverified live | Bridge discovers tool schemas at runtime. Tested with a fake MCP server. Roblox does not document `open_cloud_invoke` response formats or publishing support |
| Research → concept (policy, scoring, evidence) → design doc (14 sections) → config validation + balance simulation | done (fake LLM) | `test_pipeline_e2e`, `test_gamegen` |
| Game template (loot & upgrade): economy, DataStore session locking, map, UI from theme, events, receipts, analytics events, harness | done statically | Gate A (structure/rules) passes on all 11 files. Python balance mirror passes. **Not yet run in Studio**, and there is no `luau-analyze` in this environment |
| Build: git repo per game, `.rbxlx` builder, Rojo project file | done | `test_gamegen` |
| Gates A, D | done | Real checks. Gates B and C run the in-game harness in Studio (unverified live) |
| Publish: one-time first publish in Studio with ownership verification, then automatic updates via Studio `open_cloud_invoke` | unverified live | e2e test covers refusal of a non-community owner and slot registration |
| Analytics collection, issue detection (min. sample), revision, before/after evaluation, rollback | done (fake data) | e2e test covers low-D1 detection → design v2 → rebuild |
| Advertising | partial | Ledger-funded daily budgets in simulation mode. Real campaigns are not created through the Ads API because its request format is unverified. With real spend enabled, campaigns are prepared for launch in Ads Manager within the reserved amount |
| Live events | partial | Server-authoritative weekly/one-off events in the template config. No separate liveops agent; events change through design revisions |
| Genres | partial | One production template (loot/upgrade/simulator family). Other proven genres are rejected until a template exists |

## Next steps

1. First live run on the owner's PC: link Loot to Enchant, check the Studio connection, let the
   factory build the first game, then fix whatever real Studio and the real APIs reveal.
2. Confirm `open_cloud_invoke` publishing and the analytics response format. Adjust the parsers.
3. Ads API integration once a validated request body exists (`campaigns:validate` dry-run first).
4. Additional genre templates (tycoon, tower defense, obby) so research can choose from more proven formats.
