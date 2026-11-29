from __future__ import annotations

import json
import sys
from pathlib import Path

import pytest

from factory.roblox.studio_mcp import StudioBridge, StudioToolError, StudioUnavailable, extract_result, wrap_luau

FAKE = [sys.executable, str(Path(__file__).parent / "fake_studio_mcp.py")]


def test_result_framing():
    code = wrap_luau("return {a = 1}")
    assert "pcall" in code and "@@FACTORY_RESULT@@" in code
    assert extract_result('noise\n@@FACTORY_RESULT@@{"ok": true, "result": {"a": 1}}') == {
        "ok": True,
        "result": {"a": 1},
    }
    with pytest.raises(StudioToolError):
        extract_result("nothing here")


async def test_bridge_discovers_schema_and_runs(tmp_path, monkeypatch):
    log = tmp_path / "log.jsonl"
    monkeypatch.setenv("FAKE_STUDIO_LOG", str(log))
    monkeypatch.setenv(
        "FAKE_IDENTITY", json.dumps({"gameId": 77, "placeId": 1000, "creatorType": "Group", "creatorId": 42})
    )
    import os

    async with StudioBridge(FAKE, env=dict(os.environ)) as studio:
        assert (await studio.select_studio(place_id=1000)).studio_id == "studio-abc123"
        ident = await studio.game_identity()
        assert ident == {"gameId": 77, "placeId": 1000, "creatorType": "Group", "creatorId": 42}
        with pytest.raises(StudioToolError):
            await studio.run_luau("return 1", datamodel="Server")  # not playing yet
        await studio.set_play(True)
        assert await studio.run_luau("return {x=1}", datamodel="Server") == {"echo": True}
        await studio.set_play(False)
        op = await studio.open_cloud("PATCH", "/assets/v1/assets/1000", body={"assetId": 1000}, files=["/data/x.rbxlx"])
        assert op == {"path": "operations/op-1"}
    entries = [json.loads(line) for line in log.read_text().splitlines()]
    assert {"tool": "start_stop_play", "mode": "start_play"} in entries
    assert any(e["tool"] == "open_cloud_invoke" and e["files"] == ["/data/x.rbxlx"] for e in entries)


async def test_missing_studio_is_unavailable_not_failure():
    with pytest.raises(StudioUnavailable):
        async with StudioBridge(["/nonexistent/StudioMCP"]):
            pass


async def test_studio_gateway_publish_update_checks_ownership(tmp_path):
    from factory.roblox.gateway import StudioGateway
    from factory.roblox.opencloud import OwnershipViolation

    state = tmp_path / "s.json"
    state.write_text(json.dumps({"identity": {"gameId": 777, "placeId": 888, "creatorType": "Group", "creatorId": 42}}))
    artifact = tmp_path / "game.rbxlx"
    artifact.write_text("<roblox/>")
    async with StudioBridge([*FAKE, str(state)]) as studio:
        gw = StudioGateway(studio, group_id=42)
        res = await gw.publish_place(universe_id=777, place_id=888, file=artifact, publish=True)
        assert res == {"revisionId": "42"}
        with pytest.raises(StudioUnavailable):  # a different game is open in Studio
            await gw.publish_place(universe_id=999, place_id=1, file=artifact, publish=True)
        state.write_text(
            json.dumps({"identity": {"gameId": 777, "placeId": 888, "creatorType": "User", "creatorId": 7}})
        )
        with pytest.raises(OwnershipViolation):  # never publish to a personal account
            await gw.publish_place(universe_id=777, place_id=888, file=artifact, publish=True)
