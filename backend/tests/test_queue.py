from __future__ import annotations

import asyncio
from datetime import UTC, datetime, timedelta

from sqlalchemy import update

from factory.db.models import Task, TaskStatus
from factory.queue import engine


async def _enqueue(sm, **kw):
    async with sm() as s:
        t, created = await engine.enqueue(s, **{"kind": "test.kind", "agent": "orchestrator", "title": "t", **kw})
        await s.commit()
        return t, created


async def _claim(sm, worker="w1", **kw):
    async with sm() as s:
        c = await engine.claim(s, worker_id=worker, lease_seconds=60, **kw)
        await s.commit()
        return c


async def test_idempotent_enqueue(sm):
    a, c1 = await _enqueue(sm, idempotency_key="k1")
    b, c2 = await _enqueue(sm, idempotency_key="k1")
    assert c1 and not c2 and a.id == b.id


async def test_priority_and_dependencies(sm):
    low, _ = await _enqueue(sm, priority=10, title="low")
    high, _ = await _enqueue(sm, priority=500, title="high", depends_on=[low.id])
    # high depends on low, so low is claimed first despite lower priority
    first = await _claim(sm)
    assert first.id == low.id
    assert await _claim(sm, "w2") is None  # high still blocked
    async with sm() as s:
        assert await engine.complete(s, low.id, "w1", {"ok": True})
        await s.commit()
    second = await _claim(sm)
    assert second.id == high.id


async def test_dependency_failure_cancels_dependents(sm):
    a, _ = await _enqueue(sm, max_attempts=1)
    b, _ = await _enqueue(sm, depends_on=[a.id])
    await _claim(sm)
    async with sm() as s:
        assert await engine.fail(s, a.id, "w1", "boom") == TaskStatus.FAILED
        rep = await engine.maintenance(s)
        await s.commit()
        assert rep.cancelled_by_dependency == 1
        assert (await s.get(Task, b.id)).status == TaskStatus.CANCELLED


async def test_fencing_rejects_stale_worker(sm):
    t, _ = await _enqueue(sm)
    await _claim(sm, "w1")
    async with sm() as s:
        assert not await engine.complete(s, t.id, "intruder", {})
        assert await engine.complete(s, t.id, "w1", {"done": 1})
        await s.commit()


async def test_lease_expiry_recovers_task(sm):
    t, _ = await _enqueue(sm)
    await _claim(sm, "dead-worker")
    async with sm() as s:
        await s.execute(update(Task).values(lease_expires_at=datetime.now(UTC) - timedelta(seconds=1)))
        rep = await engine.maintenance(s)
        await s.commit()
    assert rep.leases_recovered == 1
    again = await _claim(sm, "w2")
    assert again.id == t.id and again.attempts == 2
    async with sm() as s:  # the dead worker can no longer complete it
        assert not await engine.complete(s, t.id, "dead-worker", {})


async def test_wait_does_not_consume_attempts_and_fail_backs_off(sm):
    t, _ = await _enqueue(sm, max_attempts=2)
    await _claim(sm)
    async with sm() as s:
        assert await engine.wait(s, t.id, "w1", "no reference", retry_in_seconds=0)
        await s.commit()
        await s.refresh(task := await s.get(Task, t.id))
        assert task.attempts == 0 and task.status == TaskStatus.WAITING
    await _claim(sm)
    async with sm() as s:
        assert await engine.fail(s, t.id, "w1", "transient") == TaskStatus.PENDING
        await s.commit()
    assert await _claim(sm) is None  # backoff in effect
    async with sm() as s:
        await s.execute(update(Task).values(run_after=datetime.now(UTC)))
        await s.commit()
    await _claim(sm)
    async with sm() as s:
        assert await engine.fail(s, t.id, "w1", "transient") == TaskStatus.FAILED
        await s.commit()


async def test_concurrent_claims_are_exclusive(sm):
    for i in range(30):
        await _enqueue(sm, title=f"t{i}")

    async def claimer(n):
        got = []
        while (c := await _claim(sm, f"w{n}")) is not None:
            got.append(c.id)
        return got

    results = await asyncio.gather(*(claimer(i) for i in range(8)))
    ids = [i for r in results for i in r]
    assert len(ids) == 30 and len(set(ids)) == 30


async def test_kind_filter_for_emergency_stop(sm):
    await _enqueue(sm, kind="unsafe.kind", priority=999)
    safe, _ = await _enqueue(sm, kind="orchestrator.tick", priority=1)
    c = await _claim(sm, kinds=["orchestrator.tick"])
    assert c.id == safe.id
    assert await _claim(sm, kinds=["orchestrator.tick"]) is None
