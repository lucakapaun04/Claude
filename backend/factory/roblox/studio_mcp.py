"""Bridge to Roblox Studio's built-in MCP server (stdio).

Why: the owner provides no Open Cloud API key. Studio holds the owner's own login, and its MCP
server exposes `execute_luau`, playtesting, console output, `save_place` and `open_cloud_invoke`
(Open Cloud calls authorised by Studio, scoped by the per-game "MCP Permissions" the owner set).

Roblox does not publish the tools' JSON input schemas, so argument names are discovered from
`tools/list` at connect time instead of being hard-coded. Results from Luau are framed with a
sentinel so they can be recovered from either the return value or the console output.

Studio must run on the factory host with "Enable Studio as MCP server" switched on (Assistant →
… → Manage MCP Servers). See docs/ROBLOX_PLATFORM_CONSTRAINTS.md.
"""

from __future__ import annotations

import json
import os
import platform
import re
from contextlib import AsyncExitStack
from dataclasses import dataclass
from typing import Any

from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client

SENTINEL = "@@FACTORY_RESULT@@"
_ID_KEYS = ("studio_id", "studioId", "id", "instance_id")


def _attr(obj: Any, *names: str) -> Any:
    """mcp 1.x uses camelCase, 2.x snake_case."""
    for n in names:
        try:
            v = getattr(obj, n)
        except AttributeError:
            continue
        if v is not None:
            return v
    return None


class StudioUnavailable(RuntimeError):
    """Studio (or its MCP server) is not running / not reachable. Callers should WAIT, not fail."""


class StudioToolError(RuntimeError):
    pass


def default_command() -> list[str] | None:
    system = platform.system()
    if system == "Windows":
        return ["cmd.exe", "/c", os.path.expandvars(r"%LOCALAPPDATA%\Roblox\mcp.bat")]
    if system == "Darwin":
        return ["/Applications/RobloxStudio.app/Contents/MacOS/StudioMCP"]
    return None


@dataclass
class StudioInfo:
    studio_id: str
    name: str | None
    place_id: int | None


def wrap_luau(body: str) -> str:
    """Run `body` (which must `return` a JSON-serialisable table) and frame its result."""
    return (
        "local __HttpService = game:GetService('HttpService')\n"
        "local __ok, __res = pcall(function()\n" + body + "\nend)\n"
        "local __out = __HttpService:JSONEncode({ ok = __ok, result = __ok and __res or nil,"
        " error = (not __ok) and tostring(__res) or nil })\n"
        f"print('{SENTINEL}' .. __out)\n"
        "return __out\n"
    )


def extract_result(*texts: str) -> dict[str, Any]:
    for text in texts:
        if not text:
            continue
        for line in reversed(text.splitlines()):
            idx = line.find(SENTINEL)
            if idx >= 0:
                return json.loads(line[idx + len(SENTINEL) :].strip())
        stripped = text.strip()
        m = re.search(r"\{.*\"ok\".*\}", stripped, re.S)
        if m:
            try:
                return json.loads(m.group(0))
            except json.JSONDecodeError:
                continue
    raise StudioToolError("No framed result found in Studio output.")


class StudioBridge:
    def __init__(self, command: list[str] | None = None, *, env: dict[str, str] | None = None) -> None:
        self.command = command or default_command()
        self.env = env
        self._stack: AsyncExitStack | None = None
        self.session: ClientSession | None = None
        self.schemas: dict[str, dict[str, Any]] = {}
        self.studio_id: str | None = None

    async def __aenter__(self) -> StudioBridge:
        if not self.command:
            raise StudioUnavailable("No Studio MCP command for this platform; Studio runs on Windows or macOS.")
        self._stack = AsyncExitStack()
        try:
            params = StdioServerParameters(command=self.command[0], args=self.command[1:], env=self.env)
            read, write = await self._stack.enter_async_context(stdio_client(params))
            self.session = await self._stack.enter_async_context(ClientSession(read, write))
            await self.session.initialize()
            tools = await self.session.list_tools()
        except (OSError, FileNotFoundError) as exc:
            await self._stack.aclose()
            raise StudioUnavailable(f"Could not start Studio MCP server: {exc}") from exc
        except Exception as exc:
            await self._stack.aclose()
            raise StudioUnavailable(f"Studio MCP server did not respond: {exc}") from exc
        self.schemas = {t.name: (_attr(t, "input_schema", "inputSchema") or {}) for t in tools.tools}
        return self

    async def __aexit__(self, *exc: object) -> None:
        if self._stack:
            await self._stack.aclose()

    # ------------------------------------------------------------------ plumbing
    def has(self, tool: str) -> bool:
        return tool in self.schemas

    def _props(self, tool: str) -> dict[str, Any]:
        return dict(self.schemas.get(tool, {}).get("properties", {}))

    def _pick(self, tool: str, candidates: tuple[str, ...], *, kind: str = "string") -> str | None:
        props = self._props(tool)
        for c in candidates:
            if c in props:
                return c
        required = self.schemas.get(tool, {}).get("required", [])
        for name in required:
            if name not in _ID_KEYS and props.get(name, {}).get("type") == kind and "datamodel" not in name.lower():
                return name
        return None

    async def call(self, tool: str, arguments: dict[str, Any] | None = None, *, timeout: float = 120) -> str:
        if self.session is None:
            raise StudioUnavailable("not connected")
        if tool not in self.schemas:
            raise StudioToolError(f"Studio MCP has no tool '{tool}' (available: {sorted(self.schemas)})")
        args = dict(arguments or {})
        if "studio_id" in self._props(tool) and "studio_id" not in args:
            if self.studio_id is None:
                await self.select_studio()
            args["studio_id"] = self.studio_id
        result = await self.session.call_tool(tool, args, read_timeout_seconds=timeout)
        text = "\n".join(getattr(c, "text", "") for c in getattr(result, "content", []) or [])
        structured = _attr(result, "structured_content", "structuredContent")
        if structured and not text:
            text = json.dumps(structured)
        if _attr(result, "is_error", "isError"):
            raise StudioToolError(text[:2000] or f"{tool} failed")
        return text

    # ------------------------------------------------------------------ studios
    async def list_studios(self) -> list[StudioInfo]:
        raw = await self.call("list_roblox_studios", {})
        studios: list[StudioInfo] = []
        try:
            data = json.loads(raw)
            items = data if isinstance(data, list) else data.get("studios") or data.get("instances") or [data]
            for it in items:
                sid = next((str(it[k]) for k in _ID_KEYS if k in it), None)
                if sid:
                    pid = it.get("place_id") or it.get("placeId")
                    studios.append(StudioInfo(sid, it.get("name"), int(pid) if pid else None))
        except (json.JSONDecodeError, AttributeError, TypeError):
            for m in re.finditer(r"(?:studio[_ ]?id|id)\W+([A-Za-z0-9\-]{6,})", raw, re.I):
                studios.append(StudioInfo(m.group(1), None, None))
        return studios

    async def select_studio(self, place_id: int | None = None) -> StudioInfo:
        studios = await self.list_studios()
        if not studios:
            raise StudioUnavailable("No Roblox Studio instance is connected to the MCP server.")
        chosen = next((s for s in studios if place_id and s.place_id == place_id), None) or studios[0]
        self.studio_id = chosen.studio_id
        return chosen

    # ------------------------------------------------------------------ high level
    async def state(self) -> str:
        return await self.call("get_studio_state", {})

    def _datamodel_arg(self, datamodel: str) -> tuple[str | None, str]:
        props = self._props("execute_luau")
        name = next((k for k in props if "datamodel" in k.lower()), None)
        if name is None:
            return None, datamodel
        enum = props[name].get("enum") or []
        value = next((e for e in enum if str(e).lower() == datamodel.lower()), datamodel)
        return name, value

    async def run_luau(self, body: str, *, datamodel: str = "Edit", timeout: float = 300) -> Any:
        """Execute Luau that returns a JSON-serialisable table; returns the decoded table."""
        code_arg = self._pick("execute_luau", ("code", "script", "source", "luau", "command"))
        if code_arg is None:
            raise StudioToolError("Could not determine the code argument of execute_luau.")
        args: dict[str, Any] = {code_arg: wrap_luau(body)}
        dm_name, dm_value = self._datamodel_arg(datamodel)
        if dm_name:
            args[dm_name] = dm_value
        text = await self.call("execute_luau", args, timeout=timeout)
        console = ""
        try:
            result = extract_result(text)
        except StudioToolError:
            console = await self.console_output()
            result = extract_result(text, console)
        if not result.get("ok"):
            raise StudioToolError(f"Luau error: {result.get('error')}")
        return result.get("result")

    async def set_play(self, playing: bool) -> str:
        props = self._props("start_stop_play")
        args: dict[str, Any] = {}
        for name, spec in props.items():
            if name in _ID_KEYS:
                continue
            if spec.get("type") == "boolean":
                args[name] = playing
                break
            enum = spec.get("enum")
            if enum:
                want = ("start_play", "start", "play") if playing else ("stop", "stop_play")
                args[name] = next((e for e in enum if str(e).lower() in want), enum[0] if playing else enum[-1])
                break
            if spec.get("type") == "string":
                args[name] = "start_play" if playing else "stop"
                break
        return await self.call("start_stop_play", args)

    async def console_output(self) -> str:
        return await self.call("get_console_output", {})

    async def save_place(self, note: str | None = None) -> str:
        props = self._props("save_place")
        arg = next((k for k in props if k not in _ID_KEYS), None)
        return await self.call("save_place", {arg: note} if arg and note else {})

    async def open_cloud(
        self,
        method: str,
        endpoint: str,
        *,
        body: dict[str, Any] | None = None,
        scopes: list[str] | None = None,
        files: list[str] | None = None,
    ) -> Any:
        args: dict[str, Any] = {"method": method, "endpoint": endpoint}
        if body is not None:
            args["body"] = json.dumps(body)
        if scopes:
            args["scopes"] = scopes
        if files:
            args["files"] = files
        text = await self.call("open_cloud_invoke", args, timeout=300)
        try:
            return json.loads(text)
        except json.JSONDecodeError:
            return {"raw": text}

    async def game_identity(self) -> dict[str, Any]:
        """Universe/place/creator of the place currently open in Studio (no API key needed)."""
        return await self.run_luau(
            "return { gameId = game.GameId, placeId = game.PlaceId, creatorType = game.CreatorType.Name,"
            " creatorId = game.CreatorId, name = game.Name }"
        )
