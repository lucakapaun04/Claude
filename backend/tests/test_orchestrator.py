from __future__ import annotations

from sqlalchemy import select

from factory.core.settings_service import update_setting
from factory.db.models import ActivityEvent, ActivityKind, Task, TaskStatus
from factory.queue import engine
from factory.scheduler import enqueue_tick
from factory.worker import Worker


async def test_tick_is_idempotent_per_bucket(sm):
    assert await enqueue_tick()
    assert not await enqueue_tick()


async def test_tick_plans_without_inventing_work(sm):
    await enqueue_tick()
    outcomes = await Worker(concurrency=1).drain()
    assert outcomes[0] == "succeeded"
    async with sm() as s:
        tasks = (await s.execute(select(Task))).scalars().all()
        decisions = (
            (await s.execute(select(ActivityEvent).where(ActivityEvent.kind == ActivityKind.DECISION))).scalars().all()
        )
    kinds = {t.kind for t in tasks}
    # daily summary scheduled; no Roblox verification without credentials; no research task
    # because the research agent (Phase 2) is not deployed.
    assert "orchestrator.daily_summary" in kinds
    assert "roblox.verify_integration" not in kinds
    assert "research.generate_concepts" not in kinds
    assert any("waiting for AI provider and style reference" in d.summary for d in decisions)

    # a second tick does not repeat the same decision
    async with sm() as s:
        await engine.enqueue(s, kind="orchestrator.tick", agent="orchestrator", title="tick 2")
        await s.commit()
    await Worker(concurrency=1).drain()
    async with sm() as s:
        again = (
            (await s.execute(select(ActivityEvent).where(ActivityEvent.kind == ActivityKind.DECISION))).scalars().all()
        )
    assert len(again) == len(decisions)


async def test_emergency_stop_runs_only_safe_tasks(sm):
    async with sm() as s:
        await update_setting(s, "emergency_stop", {"active": True, "reason": "test"}, actor="owner")
        unsafe, _ = await engine.enqueue(
            s,
            kind="style.import_reference",
            agent="style_curator",
            title="unsafe",
            payload={"reference_id": "00000000-0000-0000-0000-000000000000"},
        )
        await engine.enqueue(s, kind="orchestrator.tick", agent="orchestrator", title="tick")
        await s.commit()
    outcomes = await Worker(concurrency=1).drain()
    assert outcomes == ["succeeded"]
    async with sm() as s:
        assert (await s.get(Task, unsafe.id)).status == TaskStatus.PENDING


async def test_unknown_kind_and_permission_denied_fail_permanently(sm):
    from factory.db.models import AgentPermission

    async with sm() as s:
        bad, _ = await engine.enqueue(s, kind="does.not.exist", agent="orchestrator", title="bad")
        perm = await s.get(AgentPermission, ("style_curator", "reference.import"))
        perm.allowed = False
        denied, _ = await engine.enqueue(
            s,
            kind="style.import_reference",
            agent="style_curator",
            title="denied",
            payload={"reference_id": "00000000-0000-0000-0000-000000000000"},
        )
        await s.commit()
    await Worker(concurrency=1).drain()
    async with sm() as s:
        b, d = await s.get(Task, bad.id), await s.get(Task, denied.id)
    assert b.status == TaskStatus.FAILED and b.attempts == 1
    assert d.status == TaskStatus.FAILED and "PermissionDenied" in d.error
