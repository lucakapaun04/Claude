"""Open Cloud client tests against a mock transport.

These verify request shapes, error handling and the ownership rule. They do NOT prove that the
live Roblox API accepts the requests; that requires the owner's credentials (see docs).
"""

from __future__ import annotations

import json

import httpx
import pytest
from sqlalchemy import select

from factory.db.models import ExperienceSlot, RobloxIntegration, SecretKind
from factory.queue import engine
from factory.roblox import service
from factory.roblox.opencloud import OpenCloudClient, OpenCloudError, OwnershipViolation
from factory.security.secrets_store import put_secret
from factory.worker import Worker

GROUP = 4242
KEY = "rbx-test-key-ABCDEFGHIJKLMNOP"


def fake_roblox(calls: list[httpx.Request], *, flaky: bool = False) -> httpx.MockTransport:
    state = {"hits": 0}

    def handler(req: httpx.Request) -> httpx.Response:
        calls.append(req)
        assert req.headers["x-api-key"] == KEY
        if req.url.path == "/api-keys/v1/introspect":
            return httpx.Response(200, json={"name": "factory", "enabled": True, "scopes": [{"name": "universe"}]})
        if req.url.path == "/cloud/v2/universes/100":
            state["hits"] += 1
            if flaky and state["hits"] == 1:
                return httpx.Response(429, headers={"retry-after": "0"}, json={"code": "RESOURCE_EXHAUSTED"})
            return httpx.Response(
                200,
                json={
                    "path": "universes/100",
                    "group": f"groups/{GROUP}",
                    "rootPlace": "universes/100/places/1000",
                    "displayName": "Good",
                },
            )
        if req.url.path == "/cloud/v2/universes/200":
            return httpx.Response(
                200, json={"path": "universes/200", "user": "users/77", "rootPlace": "universes/200/places/2000"}
            )
        if req.url.path == "/cloud/v2/universes/300":
            return httpx.Response(403, json={"code": "PERMISSION_DENIED", "message": "no access"})
        if req.method == "PATCH" and req.url.path == "/assets/v1/assets/1000":
            assert b'"assetType": "Place"' in req.content and b"fileContent" in req.content
            return httpx.Response(200, json={"path": "operations/op1"})
        if req.url.path == "/assets/v1/operations/op1":
            return httpx.Response(200, json={"done": True, "response": {"revisionId": "17"}})
        return httpx.Response(404, json={"errors": [{"code": 0, "message": "not found"}]})

    return httpx.MockTransport(handler)


async def test_ownership_rules():
    calls: list[httpx.Request] = []
    async with OpenCloudClient(KEY, transport=fake_roblox(calls), max_retries=2) as c:
        info = await c.assert_group_owned(100, GROUP)
        assert info.owner_type == "group" and info.root_place_id == 1000
        with pytest.raises(OwnershipViolation):
            await c.assert_group_owned(200, GROUP)  # user-owned: never publish there
        with pytest.raises(OwnershipViolation):
            await c.assert_group_owned(100, 999)  # different community
        with pytest.raises(OpenCloudError) as e:
            await c.get_universe(300)
        assert e.value.status == 403 and e.value.code == "PERMISSION_DENIED" and not e.value.retryable


async def test_rate_limit_retry_and_gateway_error_format():
    calls: list[httpx.Request] = []
    async with OpenCloudClient(KEY, transport=fake_roblox(calls, flaky=True), max_retries=2) as c:
        assert (await c.get_universe(100)).owner_id == GROUP
        assert len(calls) == 2
        with pytest.raises(OpenCloudError) as e:
            await c.get_place(1, 2)
        assert e.value.message == "not found"


async def test_publish_reverifies_ownership_first():
    calls: list[httpx.Request] = []
    async with OpenCloudClient(KEY, transport=fake_roblox(calls)) as c:
        res = await c.upload_place_version(
            universe_id=100,
            place_id=1000,
            group_id=GROUP,
            content=b"<roblox/>",
            file_format="rbxlx",
            publish=False,
            poll_interval=0,
        )
        assert res["revisionId"] == "17"
        assert [r.url.path for r in calls][:2] == ["/cloud/v2/universes/100", "/assets/v1/assets/1000"]
        calls.clear()
        with pytest.raises(OwnershipViolation):
            await c.upload_place_version(
                universe_id=200, place_id=2000, group_id=GROUP, content=b"x", file_format="rbxlx", publish=True
            )
        assert all(r.method == "GET" for r in calls)  # nothing was uploaded


async def test_verify_integration_task_end_to_end(sm):
    calls: list[httpx.Request] = []
    service.transport_override = fake_roblox(calls)
    try:
        async with sm() as s:
            secret = await put_secret(s, name="roblox_open_cloud_key", kind=SecretKind.ROBLOX_API_KEY, value=KEY)
            s.add(RobloxIntegration(group_id=GROUP, api_key_secret_id=secret.id))
            s.add(ExperienceSlot(universe_id=100, root_place_id=1000))
            s.add(ExperienceSlot(universe_id=200, root_place_id=2000))
            await engine.enqueue(s, kind="roblox.verify_integration", agent="roblox_ops", title="verify")
            await s.commit()
        assert await Worker(concurrency=1).drain() == ["succeeded"]
        async with sm() as s:
            slots = {x.universe_id: x for x in (await s.execute(select(ExperienceSlot))).scalars()}
            integ = (await s.execute(select(RobloxIntegration))).scalar_one()
        assert slots[100].ownership_ok and not slots[200].ownership_ok
        assert slots[200].owner_type == "user"
        assert integ.status == "verified"
        # the plaintext key never landed in any stored activity detail
        from factory.db.models import ActivityEvent

        async with sm() as s:
            dumped = json.dumps([e.detail for e in (await s.execute(select(ActivityEvent))).scalars()])
        assert KEY not in dumped
    finally:
        service.transport_override = None
