from __future__ import annotations

from pathlib import Path

import httpx
import pytest

from factory.api.main import create_app

FIX = Path(__file__).parent / "fixtures"
H = {"x-factory-csrf": "1"}
PASSWORD = "correct-horse-battery-staple"


@pytest.fixture
async def client():
    app = create_app()
    async with app.router.lifespan_context(app):
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url="http://test") as c:
            yield c


async def _owner(client):
    r = await client.post("/api/auth/setup", json={"email": "owner@example.com", "password": PASSWORD}, headers=H)
    assert r.status_code == 200, r.text
    return r


async def test_setup_login_and_csrf(client):
    assert (await client.get("/api/auth/status")).json() == {"setup_required": True}
    assert (await client.post("/api/auth/setup", json={"email": "a@b.co", "password": PASSWORD})).status_code == 403
    await _owner(client)
    again = await client.post("/api/auth/setup", json={"email": "x@example.com", "password": PASSWORD}, headers=H)
    assert again.status_code == 409
    assert (await client.get("/api/auth/me")).json()["email"] == "owner@example.com"
    # state-changing call without CSRF header is refused even with a valid cookie
    assert (await client.post("/api/orchestrator/tick")).status_code == 403
    await client.post("/api/auth/logout", headers=H)
    assert (await client.get("/api/auth/me")).status_code == 401
    bad = await client.post("/api/auth/login", json={"email": "owner@example.com", "password": "wrong"}, headers=H)
    assert bad.status_code == 401
    ok = await client.post("/api/auth/login", json={"email": "owner@example.com", "password": PASSWORD}, headers=H)
    assert ok.status_code == 200


async def test_unauthenticated_access_denied(client):
    for path in ("/api/overview", "/api/tasks", "/api/budget", "/api/settings", "/api/roblox"):
        assert (await client.get(path)).status_code == 401


async def test_budget_period_and_emergency_stop(client):
    await _owner(client)
    body = {
        "total_limit": 100,
        "duration_days": 7,
        "max_daily": 20,
        "max_active_campaigns": 2,
        "max_concurrent_games": 2,
    }
    r = await client.post("/api/budget/periods", json=body, headers=H)
    assert r.status_code == 200, r.text
    p = r.json()
    assert p["total_limit_minor"] == 10_000 and p["status"] == "active" and not p["real_spend_enabled"]
    assert (await client.post("/api/budget/periods", json=body, headers=H)).status_code == 409  # overlap
    bad = await client.post("/api/budget/periods", json={**body, "max_daily": 500}, headers=H)
    assert bad.status_code == 422
    budget = (await client.get("/api/budget")).json()
    assert budget["periods"][0]["balance"]["available_minor"] == 10_000
    r = await client.post("/api/emergency-stop", json={"active": True, "reason": "test"}, headers=H)
    assert r.json()["active"] is True
    ready = {c["id"]: c for c in (await client.get("/api/readiness")).json()}
    assert ready["budget"]["ok"] and not ready["emergency_stop"]["ok"]


async def test_settings_validation_and_community_rule(client):
    await _owner(client)
    s = (await client.get("/api/settings")).json()
    assert s["autonomy"]["mode"] == "full_within_budget"
    assert s["portfolio"]["concept_policy"]["require_proven_genre"] is True
    r = await client.patch("/api/settings/roblox", json={"require_group_ownership": False}, headers=H)
    assert r.status_code == 422  # publishing outside the community can not be enabled
    r = await client.patch("/api/settings/portfolio", json={"max_concurrent_games": 3}, headers=H)
    assert r.json()["max_concurrent_games"] == 3
    assert (await client.patch("/api/settings/nope", json={}, headers=H)).status_code == 404


async def test_credentials_are_never_returned(client):
    await _owner(client)
    assert (await client.put("/api/roblox/api-key", json={"value": "x" * 40}, headers=H)).status_code == 409
    await client.put("/api/roblox/community", json={"group_id": 123, "group_name": "My Studio"}, headers=H)
    key = "rbx-secret-value-0123456789abcdef"
    r = await client.put("/api/roblox/api-key", json={"value": key}, headers=H)
    assert r.status_code == 200 and key not in r.text
    for path in ("/api/roblox", "/api/secrets", "/api/tasks", "/api/activity", "/api/overview"):
        assert key not in (await client.get(path)).text
    roblox = (await client.get("/api/roblox")).json()
    assert roblox["api_key"]["hint"] == "…cdef" and roblox["community"]["status"] == "unverified"
    tasks = (await client.get("/api/tasks")).json()
    assert tasks[0]["kind"] == "roblox.verify_integration"


async def test_reference_upload_activate_and_check(client):
    await _owner(client)
    files = {"file": ("LootToEnchant.rbxlx", (FIX / "sample_reference.rbxlx").read_bytes(), "application/xml")}
    r = await client.post("/api/references", data={"name": "Loot to Enchant"}, files=files, headers=H)
    assert r.status_code == 200, r.text
    assert r.json()["is_active"] and r.json()["problems"] == []
    listing = (await client.get("/api/references")).json()
    assert listing["guard"]["ok"] and listing["guard"]["reference_name"] == "Loot to Enchant"
    bad = await client.post(
        "/api/references", data={"name": "exe"}, files={"file": ("x.exe", b"MZ", "application/octet-stream")}, headers=H
    )
    assert bad.status_code == 415
    broken = await client.post(
        "/api/references",
        data={"name": "bin"},
        files={"file": ("x.rbxl", b"<roblox!garbage", "application/x")},
        headers=H,
    )
    assert broken.status_code == 422
    off = {"file": ("candidate.rbxlx", (FIX / "off_style_candidate.rbxlx").read_bytes(), "application/xml")}
    report = (await client.post("/api/references/check", files=off, headers=H)).json()
    assert report["passed"] is False and report["reference"] == "Loot to Enchant"


async def test_agents_and_overview(client):
    await _owner(client)
    agents = {a["name"]: a for a in (await client.get("/api/agents")).json()}
    assert agents["orchestrator"]["operational"] and agents["roblox_ops"]["operational"]
    assert agents["game_dev"]["operational"] and agents["qa"]["operational"]
    assert not agents["liveops"]["operational"]  # events are config-driven; no autonomous liveops agent yet
    ov = (await client.get("/api/overview")).json()
    assert ov["players"] is None and ov["revenue"] is None  # no fabricated analytics


async def test_link_binary_reference_and_auto_reimport(client, tmp_path):
    import shutil

    from factory.queue import engine
    from factory.worker import Worker

    await _owner(client)
    binary = FIX / "rbx-test-files" / "all-instances-415" / "binary.rbxl"
    target = tmp_path / "Loot to Enchant.rbxl"
    shutil.copy(binary, target)
    r = await client.post("/api/references/link", json={"name": "Loot to Enchant", "path": str(target)}, headers=H)
    assert r.status_code == 200, r.text
    assert r.json()["source_type"] == "linked" and r.json()["is_active"]
    assert (await client.get("/api/references")).json()["guard"]["ok"]
    old_checksum = r.json()["checksum"]

    # the owner edits the reference in Studio and saves over the same file
    shutil.copy(FIX / "sample_reference.rbxlx", target)
    assert not (await client.get("/api/references")).json()["guard"]["ok"]
    from factory.db.session import get_sessionmaker

    async with get_sessionmaker()() as s:
        await engine.enqueue(s, kind="orchestrator.tick", agent="orchestrator", title="tick")
        await s.commit()
    await Worker(concurrency=1).drain()
    listing = (await client.get("/api/references")).json()
    assert listing["guard"]["ok"]
    assert listing["references"][0]["checksum"] != old_checksum
    missing = await client.post(
        "/api/references/link", json={"name": "x", "path": str(tmp_path / "nope.rbxl")}, headers=H
    )
    assert missing.status_code == 404
