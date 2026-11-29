"""A stand-in for Roblox Studio's MCP server, used only by tests.

It mimics tool names and plausible argument names; real Studio is discovered at runtime the
same way. It cannot run Luau: it answers known snippets with canned results from env vars.
"""

import json
import os
import sys

from mcp.server.mcpserver import MCPServer

SENTINEL = "@@FACTORY_RESULT@@"
server = MCPServer("fake-studio")
STATE = {"playing": False}
LOG = os.environ.get("FAKE_STUDIO_LOG")
STATE_FILE = sys.argv[1] if len(sys.argv) > 1 else None


def state(key, default=None):
    """Canned answers come from a JSON file (argv[1]) or env vars (FAKE_<KEY>)."""
    if STATE_FILE and os.path.exists(STATE_FILE):
        with open(STATE_FILE) as fh:
            data = json.load(fh)
        if key in data:
            return data[key]
    raw = os.environ.get("FAKE_" + key.upper())
    return json.loads(raw) if raw else default


def _log(entry):
    if LOG:
        with open(LOG, "a") as fh:
            fh.write(json.dumps(entry) + "\n")


@server.tool()
def list_roblox_studios() -> str:
    """List connected Studio instances."""
    return json.dumps([{"studio_id": "studio-abc123", "name": "Fake Place", "place_id": 1000}])


@server.tool()
def get_studio_state(studio_id: str) -> str:
    """Play state."""
    return json.dumps(
        {"playing": STATE["playing"], "datamodels": ["Edit"] + (["Server", "Client"] if STATE["playing"] else [])}
    )


@server.tool()
def execute_luau(studio_id: str, datamodel_type: str, code: str) -> str:
    """Run Luau."""
    _log({"tool": "execute_luau", "datamodel": datamodel_type, "code": code[:200]})
    if datamodel_type != "Edit" and not STATE["playing"]:
        return SENTINEL + json.dumps({"ok": False, "error": "datamodel not available"})
    if "game.GameId" in code:
        result = state("identity", {})
    elif "BuildId" in code:
        result = {"build": state("build_id")}
    elif "H.simulate()" in code:
        result = state("harness_b", {"passed": False})
    elif "H.live()" in code:
        result = state("harness_c", {"passed": False})
    else:
        result = {"echo": True}
    return "[OUTPUT]\n" + SENTINEL + json.dumps({"ok": True, "result": result})


@server.tool()
def start_stop_play(studio_id: str, mode: str) -> str:
    """Start or stop play."""
    STATE["playing"] = mode == "start_play"
    _log({"tool": "start_stop_play", "mode": mode})
    return "ok"


@server.tool()
def get_console_output(studio_id: str) -> str:
    """Console output."""
    return "Server started\n"


@server.tool()
def save_place(studio_id: str, note: str = "") -> str:
    """Save place."""
    _log({"tool": "save_place", "note": note})
    return "saved"


@server.tool()
def open_cloud_invoke(
    studio_id: str,
    method: str,
    endpoint: str,
    body: str = "",
    scopes: list[str] | None = None,
    files: list[str] | None = None,
) -> str:
    """Open Cloud call."""
    _log({"tool": "open_cloud_invoke", "method": method, "endpoint": endpoint, "files": files or []})
    if endpoint.startswith("/assets/v1/assets/") and method == "PATCH":
        return json.dumps({"path": "operations/op-1"})
    if endpoint.startswith("/assets/v1/operations/"):
        return json.dumps({"done": True, "response": {"revisionId": "42"}})
    if endpoint.startswith("/analytics-query-api/"):
        metric = json.loads(body or "{}").get("metric")
        return json.dumps(state("analytics", {}).get(metric, {"done": True, "response": {"values": []}}))
    return json.dumps({"error": "unsupported in fake"})


if __name__ == "__main__":
    server.run("stdio")
