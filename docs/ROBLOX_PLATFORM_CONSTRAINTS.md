# Roblox platform capabilities and constraints

Verified on 2026-11-29 against `github.com/Roblox/creator-docs` (OpenAPI spec and guides, last
commit 2026-11-25) and `github.com/Roblox/studio-rust-mcp-server`. DevForum was not reachable from
the build environment. Items marked *unverified* must be confirmed on the first real run.

**Live status:** the Open Cloud client is tested only against a mock transport. Nothing has been
called against the real Roblox API yet; that needs the owner's key and a reachable network.

## Capability matrix

| Need | Official support | Endpoint / tool | Scope | Factory approach |
|---|---|---|---|---|
| Publish a place version | Yes (beta) | `PATCH /assets/v1/assets/{placeId}` multipart, then poll `GET /assets/v1/operations/{id}` | `universe:publish` per guide, `asset:write` per spec (*unverified which is enforced*) | Implemented in `OpenCloudClient.upload_place_version`; ownership is re-checked first |
| Legacy publish | Yes (beta, legacy) | `POST /universes/v1/{u}/places/{p}/versions?versionType=Saved\|Published` | `universe-places:write` | Fallback only |
| Group-owned API key that publishes | **No** — "Group-owned API keys can't be granted the publish permission" | — | — | Use a **user-owned key** from a dedicated service account that is a member of the community. The experiences themselves stay community-owned |
| Who owns an experience | Yes | `GET /cloud/v2/universes/{id}` → `group: "groups/…"` or `user: "users/…"` | `universe:read` | `assert_group_owned` before every write |
| Create a new experience | **No** public API | — | — | Owner pre-creates empty experiences in the community and registers them as *experience slots* |
| Update name/description/server size | Yes | `PATCH /cloud/v2/universes/{u}/places/{p}` | `universe.place:write` | Phase 3 |
| Icon / detail thumbnails | Yes | Upload image via Assets API, then `PATCH /assets/v1/assets/{placeId}?updateMask=icon\|previews` | `asset:read`, `asset:write` | Phase 2/3 |
| Restart servers after release | Yes | `POST /cloud/v2/universes/{id}:restartServers` (bleed-off supported) | `universe:write` | Phase 3 |
| Version history / rollback | Partly (*unverified for places*) | `GET /assets/v1/assets/{placeId}/versions`, `POST …/versions:rollback` | `asset:read/write` | Phase 3; fall back to re-publishing the previous artifact |
| Headless Luau execution | Yes | `POST /cloud/v2/universes/{u}/places/{p}/versions/{v}/luau-execution-session-tasks`; poll; `…/logs` | `universe.place.luau-execution-session:write` | Gate B unit tests. **No physics, Server/Local scripts don't auto-run**, ≤ 5 min, ≤ 10 open tasks per place, 5 creates/min. DataStores are real → use a test experience |
| Gameplay playtests | Studio only | Built-in Studio MCP: `start_stop_play`, `character_navigation`, `user_keyboard_input`, `get_console_output`, `screen_capture`, `execute_luau` | Studio session | Gate C; requires Studio running on the owner's machine |
| Analytics | Yes (beta) | `POST /analytics-query-api/v1/universes/{id}/metrics` (DAU, D1/D7/D30, playtime, session length, revenue, ARPDAU, funnels, sponsored-ads metrics) | `universe.analytics:read` | Phase 4 |
| Advertising | Yes (beta/experimental) | `/ads-management/v1/campaigns` (create, `PATCH status=PAUSED`), `campaigns:validate`, estimates | `ad.campaign:read/write` | Phase 5, ledger-guarded |
| Ad billing for a community | Partly | Group billing accounts accept **ADS_CREDIT only**; buying credit needs the `spendGroupFunds` permission and is done in Ads Manager | `ad.billing:read` | Owner tops up ad credit manually; the factory never exceeds the ledger limit. Budgets are micro-USD; the ledger is EUR → convert with a safety margin |
| API keys | Dashboard only | Creator Dashboard → API Keys; `POST /api-keys/v1/introspect` to inspect | — | Owner creates the key once; keys **expire after 60 days without use** (health check warns) |
| OAuth 2.0 | Yes (PKCE) | `/oauth/v1/authorize`, `/oauth/v1/token` | many scopes are first-party only (Luau execution, legacy publish, ads billing) | API key is the primary path; OAuth is optional |

## Rate limits

Per key **owner** across all of the owner's keys (OAuth: per token). Headers
`x-ratelimit-limit/remaining/reset`; on 429 honour `retry-after`. Examples: universes GET/PATCH
100/min, restartServers 30/min, assets 120/min, Luau execution 5/min, analytics query 30/min.
The client retries 429/5xx with backoff and surfaces everything else as `OpenCloudError`.

## Manual steps the owner must do once

1. Create a dedicated Roblox account for the factory, add it to the community with a role that can
   edit experiences (and, if ads are used, the needed ads permissions).
2. On that account create an Open Cloud API key restricted to the community's experiences and the
   server IP, with the scopes listed in Settings → Roblox.
3. Create empty experiences in the community (one per concurrent game, plus one *testing*
   experience) and register their universe/place IDs as experience slots.
4. For advertising: onboard the community in Ads Manager and buy ad credit.
5. Keep Roblox Studio with the built-in MCP server running (and a reference project available) on
   the machine that runs Gate C playtests.

## Publishing limitations

Open Cloud publishing does not update EditableImage, EditableMesh, PartOperation (unions),
SurfaceAppearance or BaseWrap instances. Generated games must avoid these or be published from
Studio via MCP (`save_place` saves but does not publish; publishing still needs Open Cloud).
