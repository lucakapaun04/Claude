"""Minimal, typed Roblox Open Cloud client (official, documented endpoints only).

Verified against github.com/Roblox/creator-docs (OpenAPI spec, Nov 2026); see
docs/ROBLOX_PLATFORM_CONSTRAINTS.md for the capability matrix and known limitations.

Credential model (important):
* Experiences are owned by the owner's Community (group).
* Roblox does not allow group-owned API keys to hold the *publish* permission, so the key is a
  user-owned key (recommended: a dedicated service account that is a member of the group with
  a minimal role). Its access to group experiences comes from that group role.
* Before any write, the factory verifies that the target universe is owned by the configured
  group (`Universe.group == "groups/<id>"`) and refuses to touch user-owned experiences.
"""

from __future__ import annotations

import asyncio
import json
from dataclasses import dataclass
from typing import Any, Literal

import httpx
import structlog

from factory.security.redaction import register_secret_value

log = structlog.get_logger(__name__)

DEFAULT_BASE_URL = "https://apis.roblox.com"


class OpenCloudError(Exception):
    def __init__(self, status: int, code: str, message: str, details: Any = None) -> None:
        super().__init__(f"Open Cloud {status} {code}: {message}")
        self.status = status
        self.code = code
        self.message = message
        self.details = details

    @property
    def retryable(self) -> bool:
        return self.status == 429 or self.status >= 500


class OwnershipViolation(Exception):
    """The experience is not owned by the configured community. Never retried."""


@dataclass(frozen=True)
class UniverseInfo:
    universe_id: int
    display_name: str | None
    owner_type: Literal["group", "user", "unknown"]
    owner_id: int | None
    root_place_id: int | None
    visibility: str | None
    raw: dict[str, Any]


@dataclass(frozen=True)
class KeyIntrospection:
    name: str | None
    owner_id: int | None
    scopes: list[dict[str, Any]]
    enabled: bool | None
    expiration_time: str | None
    raw: dict[str, Any]


def _parse_error(resp: httpx.Response) -> OpenCloudError:
    code, message, details = "UNKNOWN", resp.reason_phrase or "error", None
    try:
        body = resp.json()
    except (json.JSONDecodeError, ValueError):
        body = None
    if isinstance(body, dict):
        if isinstance(body.get("errors"), list) and body["errors"]:  # gateway format
            first = body["errors"][0]
            code, message = str(first.get("code", code)), str(first.get("message", message))
        else:  # v2 / v1 formats
            code = str(body.get("code") or body.get("error") or code)
            message = str(body.get("message") or body.get("errorDetails") or message)
            details = body.get("details")
    return OpenCloudError(resp.status_code, code, message, details)


def _resource_id(path: str | None, prefix: str) -> int | None:
    if path and path.startswith(prefix):
        try:
            return int(path.rsplit("/", 1)[-1])
        except ValueError:
            return None
    return None


class OpenCloudClient:
    def __init__(
        self,
        api_key: str,
        *,
        base_url: str = DEFAULT_BASE_URL,
        transport: httpx.AsyncBaseTransport | None = None,
        max_retries: int = 4,
        timeout: float = 30.0,
    ) -> None:
        register_secret_value(api_key)
        self._api_key = api_key
        self._max_retries = max_retries
        self._http = httpx.AsyncClient(
            base_url=base_url,
            headers={"x-api-key": api_key, "user-agent": "roblox-game-factory/0.1"},
            transport=transport,
            timeout=timeout,
        )

    async def aclose(self) -> None:
        await self._http.aclose()

    async def __aenter__(self) -> OpenCloudClient:
        return self

    async def __aexit__(self, *exc: object) -> None:
        await self.aclose()

    async def _request(self, method: str, url: str, **kwargs: Any) -> httpx.Response:
        attempt = 0
        while True:
            attempt += 1
            try:
                resp = await self._http.request(method, url, **kwargs)
            except httpx.TransportError as exc:
                if attempt > self._max_retries:
                    raise OpenCloudError(0, "TRANSPORT", str(exc)) from exc
                await asyncio.sleep(min(2**attempt, 30))
                continue
            if resp.status_code < 400:
                return resp
            err = _parse_error(resp)
            if err.retryable and attempt <= self._max_retries:
                retry_after = resp.headers.get("retry-after")
                delay = float(retry_after) if retry_after and retry_after.isdigit() else min(2**attempt, 30)
                log.info("opencloud.retry", status=resp.status_code, url=url, delay=delay)
                await asyncio.sleep(delay)
                continue
            raise err

    # ---------------------------------------------------------------- credentials
    async def introspect_key(self) -> KeyIntrospection:
        resp = await self._request("POST", "/api-keys/v1/introspect", json={"apiKey": self._api_key})
        body = resp.json()
        return KeyIntrospection(
            name=body.get("name"),
            owner_id=body.get("authorizedUserId") or body.get("ownerId"),
            scopes=body.get("scopes") or [],
            enabled=body.get("enabled"),
            expiration_time=body.get("expirationTimeUtc") or body.get("expirationTime"),
            raw={k: v for k, v in body.items() if k != "apiKey"},
        )

    # ---------------------------------------------------------------- universes/places
    async def get_universe(self, universe_id: int) -> UniverseInfo:
        body = (await self._request("GET", f"/cloud/v2/universes/{universe_id}")).json()
        group_id = _resource_id(body.get("group"), "groups/")
        user_id = _resource_id(body.get("user"), "users/")
        owner_type: Literal["group", "user", "unknown"] = (
            "group" if group_id is not None else "user" if user_id is not None else "unknown"
        )
        root_place = body.get("rootPlace")
        return UniverseInfo(
            universe_id=universe_id,
            display_name=body.get("displayName"),
            owner_type=owner_type,
            owner_id=group_id if group_id is not None else user_id,
            root_place_id=_resource_id(root_place, f"universes/{universe_id}/places/"),
            visibility=body.get("visibility"),
            raw=body,
        )

    async def get_place(self, universe_id: int, place_id: int) -> dict[str, Any]:
        return (await self._request("GET", f"/cloud/v2/universes/{universe_id}/places/{place_id}")).json()

    async def update_place(
        self, universe_id: int, place_id: int, *, display_name: str | None = None, description: str | None = None
    ) -> dict[str, Any]:
        fields: dict[str, Any] = {}
        if display_name is not None:
            fields["displayName"] = display_name
        if description is not None:
            fields["description"] = description
        if not fields:
            raise ValueError("nothing to update")
        return (
            await self._request(
                "PATCH",
                f"/cloud/v2/universes/{universe_id}/places/{place_id}",
                params={"updateMask": ",".join(fields)},
                json=fields,
            )
        ).json()

    async def assert_group_owned(self, universe_id: int, group_id: int) -> UniverseInfo:
        info = await self.get_universe(universe_id)
        if info.owner_type != "group" or info.owner_id != group_id:
            raise OwnershipViolation(
                f"Universe {universe_id} is owned by {info.owner_type} {info.owner_id}, "
                f"not by the configured community (group {group_id}). Refusing."
            )
        return info

    # ---------------------------------------------------------------- publishing (Phase 3)
    async def upload_place_version(
        self,
        *,
        universe_id: int,
        place_id: int,
        group_id: int,
        content: bytes,
        file_format: Literal["rbxl", "rbxlx"],
        publish: bool,
        poll_interval: float = 2.0,
        poll_timeout: float = 300.0,
    ) -> dict[str, Any]:
        """Upload a place file as a new version via the Assets API (PATCH + operation polling).

        Ownership is re-verified immediately before every upload.
        """
        await self.assert_group_owned(universe_id, group_id)
        content_type = "application/octet-stream" if file_format == "rbxl" else "application/xml"
        request = {"assetId": place_id, "assetType": "Place", "published": publish}
        resp = await self._request(
            "PATCH",
            f"/assets/v1/assets/{place_id}",
            files={
                "request": (None, json.dumps(request), "application/json"),
                "fileContent": (f"place.{file_format}", content, content_type),
            },
        )
        operation = resp.json()
        return await self.wait_operation(operation["path"], interval=poll_interval, timeout=poll_timeout)

    async def wait_operation(self, path: str, *, interval: float = 2.0, timeout: float = 300.0) -> dict[str, Any]:
        loop = asyncio.get_running_loop()
        deadline = loop.time() + timeout
        op_path = path if path.startswith("/") else f"/assets/v1/{path}"
        while True:
            body = (await self._request("GET", op_path)).json()
            if body.get("done"):
                if body.get("error"):
                    err = body["error"]
                    raise OpenCloudError(200, str(err.get("code", "OPERATION_FAILED")), str(err.get("message")))
                return body.get("response") or {}
            if loop.time() > deadline:
                raise OpenCloudError(0, "OPERATION_TIMEOUT", f"operation {path} not done after {timeout}s")
            await asyncio.sleep(interval)
