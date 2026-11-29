"""One interface to Roblox for all agents, over two official transports:

* Studio MCP (default, no API key): Studio's own login; `open_cloud_invoke` for Open Cloud,
  `execute_luau` for identity/ownership of the open place and for playtests.
* Open Cloud API key (optional): if the owner ever stores one.

Every write re-verifies that the target experience belongs to the configured community.
"""

from __future__ import annotations

import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from dataclasses import dataclass
from pathlib import Path
from typing import Any

from sqlalchemy.ext.asyncio import AsyncSession

from factory.core.settings_schema import RobloxSettings
from factory.core.settings_service import get_setting
from factory.roblox.opencloud import OpenCloudClient, OpenCloudError, OwnershipViolation
from factory.roblox.service import RobloxNotConfigured, get_client, get_integration
from factory.roblox.studio_mcp import StudioBridge, StudioToolError, StudioUnavailable

# Tests may inject a command for a fake Studio MCP server.
studio_command_override: list[str] | None = None


@dataclass(frozen=True)
class PlaceIdentity:
    universe_id: int
    place_id: int
    creator_type: str
    creator_id: int
    name: str | None = None


class Gateway:
    transport: str

    async def publish_place(self, *, universe_id: int, place_id: int, file: Path, publish: bool) -> dict[str, Any]:
        raise NotImplementedError

    async def analytics(self, universe_id: int, body: dict[str, Any]) -> dict[str, Any]:
        raise NotImplementedError

    async def update_place(self, universe_id: int, place_id: int, fields: dict[str, Any]) -> dict[str, Any]:
        raise NotImplementedError


class StudioGateway(Gateway):
    transport = "studio_mcp"

    def __init__(self, studio: StudioBridge, group_id: int) -> None:
        self.studio = studio
        self.group_id = group_id

    async def identity(self) -> PlaceIdentity:
        ident = await self.studio.game_identity()
        return PlaceIdentity(
            int(ident.get("gameId") or 0),
            int(ident.get("placeId") or 0),
            str(ident.get("creatorType")),
            int(ident.get("creatorId") or 0),
            ident.get("name"),
        )

    async def assert_open_place_is(self, universe_id: int) -> PlaceIdentity:
        ident = await self.identity()
        if ident.universe_id != universe_id:
            raise StudioUnavailable(
                f"Studio has universe {ident.universe_id} open, expected {universe_id}; open the game in Studio."
            )
        if ident.creator_type != "Group" or ident.creator_id != self.group_id:
            raise OwnershipViolation(
                f"Universe {universe_id} is owned by {ident.creator_type} {ident.creator_id}, "
                f"not by the community (group {self.group_id}). Refusing."
            )
        return ident

    async def _op(self, method: str, endpoint: str, **kw: Any) -> dict[str, Any]:
        res = await self.studio.open_cloud(method, endpoint, **kw)
        if isinstance(res, dict) and res.get("error") and not res.get("path"):
            raise OpenCloudError(0, "STUDIO_OPEN_CLOUD", str(res.get("error"))[:500])
        return res if isinstance(res, dict) else {"value": res}

    async def publish_place(self, *, universe_id: int, place_id: int, file: Path, publish: bool) -> dict[str, Any]:
        await self.assert_open_place_is(universe_id)
        import json

        op = await self._op(
            "PATCH",
            f"/assets/v1/assets/{place_id}",
            body={"request": json.dumps({"assetId": place_id, "assetType": "Place", "published": publish})},
            scopes=["asset:write", "universe-places:write"],
            files=[str(file)],
        )
        path = op.get("path")
        if not path:
            raise OpenCloudError(0, "NO_OPERATION", f"unexpected publish response: {str(op)[:300]}")
        for _ in range(150):
            status = await self._op("GET", f"/assets/v1/{path}")
            if status.get("done"):
                if status.get("error"):
                    raise OpenCloudError(0, "OPERATION_FAILED", str(status["error"])[:500])
                return status.get("response") or {}
            await asyncio.sleep(2)
        raise OpenCloudError(0, "OPERATION_TIMEOUT", "publish operation did not finish")

    async def analytics(self, universe_id: int, body: dict[str, Any]) -> dict[str, Any]:
        return await self._op(
            "POST",
            f"/analytics-query-api/v1/universes/{universe_id}/metrics",
            body=body,
            scopes=["universe.analytics:read"],
        )

    async def update_place(self, universe_id: int, place_id: int, fields: dict[str, Any]) -> dict[str, Any]:
        await self.assert_open_place_is(universe_id)
        return await self._op(
            "PATCH",
            f"/cloud/v2/universes/{universe_id}/places/{place_id}?updateMask={','.join(fields)}",
            body=fields,
            scopes=["universe.place:write"],
        )


class ApiKeyGateway(Gateway):
    transport = "api_key"

    def __init__(self, client: OpenCloudClient, group_id: int) -> None:
        self.client = client
        self.group_id = group_id

    async def publish_place(self, *, universe_id: int, place_id: int, file: Path, publish: bool) -> dict[str, Any]:
        fmt = "rbxlx" if file.suffix == ".rbxlx" else "rbxl"
        return await self.client.upload_place_version(
            universe_id=universe_id,
            place_id=place_id,
            group_id=self.group_id,
            content=file.read_bytes(),
            file_format=fmt,
            publish=publish,  # type: ignore[arg-type]
        )

    async def analytics(self, universe_id: int, body: dict[str, Any]) -> dict[str, Any]:
        resp = await self.client._request("POST", f"/analytics-query-api/v1/universes/{universe_id}/metrics", json=body)
        return resp.json()

    async def update_place(self, universe_id: int, place_id: int, fields: dict[str, Any]) -> dict[str, Any]:
        await self.client.assert_group_owned(universe_id, self.group_id)
        return await self.client.update_place(
            universe_id, place_id, display_name=fields.get("displayName"), description=fields.get("description")
        )


@asynccontextmanager
async def open_gateway(session: AsyncSession) -> AsyncIterator[Gateway]:
    """Pick the transport: API key if stored (and mode allows), else Studio MCP."""
    settings = await get_setting(session, RobloxSettings)
    integ = await get_integration(session)
    if settings.access_mode != "studio_mcp" and integ.api_key_secret_id is not None:
        client, _ = await get_client(session)
        async with client:
            yield ApiKeyGateway(client, integ.group_id)
        return
    if settings.access_mode == "api_key":
        raise RobloxNotConfigured("Access mode is 'api_key' but no key is stored.")
    command = studio_command_override or settings.studio_mcp_command
    async with StudioBridge(command) as studio:
        await studio.select_studio()
        yield StudioGateway(studio, integ.group_id)


__all__ = [
    "ApiKeyGateway",
    "Gateway",
    "PlaceIdentity",
    "StudioGateway",
    "StudioToolError",
    "StudioUnavailable",
    "open_gateway",
]
