from __future__ import annotations

import asyncio
import json
import uuid
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import StreamingResponse
from sqlalchemy import func, select, text
from sqlalchemy.ext.asyncio import AsyncSession

from factory.agents.base import registry
from factory.agents.catalog import AGENTS
from factory.api.deps import current_user, db_session, owner_user
from factory.api.serializers import activity_out, game_out, task_out
from factory.core.readiness import as_dicts, readiness
from factory.db.models import (
    ActivityEvent,
    ActivityKind,
    Approval,
    ApprovalStatus,
    Campaign,
    Game,
    Severity,
    Task,
    TaskDependency,
    TaskStatus,
    User,
    Workflow,
)
from factory.events.bus import get_bus
from factory.ledger.budget import NoActivePeriod, active_period, balance
from factory.queue import engine

router = APIRouter(prefix="/api", tags=["system"])


@router.get("/health")
async def health(session: AsyncSession = Depends(db_session)) -> dict:
    db_ok = True
    try:
        await session.execute(text("SELECT 1"))
    except Exception:
        db_ok = False
    return {"ok": db_ok, "database": db_ok, "redis": await get_bus().ping(), "time": datetime.now(UTC).isoformat()}


@router.get("/readiness")
async def get_readiness(_: User = Depends(current_user), session: AsyncSession = Depends(db_session)) -> list[dict]:
    return as_dicts(await readiness(session))


@router.get("/overview")
async def overview(_: User = Depends(current_user), session: AsyncSession = Depends(db_session)) -> dict:
    games_by_status = {
        s.value: n for s, n in (await session.execute(select(Game.status, func.count()).group_by(Game.status))).all()
    }
    tasks_by_status = {
        s.value: n for s, n in (await session.execute(select(Task.status, func.count()).group_by(Task.status))).all()
    }
    running = (
        (
            await session.execute(
                select(Task).where(Task.status == TaskStatus.RUNNING).order_by(Task.started_at.desc()).limit(10)
            )
        )
        .scalars()
        .all()
    )
    alerts = (
        (
            await session.execute(
                select(ActivityEvent)
                .where(
                    ActivityEvent.severity.in_([Severity.ERROR, Severity.CRITICAL]),
                    ActivityEvent.ts >= datetime.now(UTC) - timedelta(hours=48),
                )
                .order_by(ActivityEvent.id.desc())
                .limit(8)
            )
        )
        .scalars()
        .all()
    )
    recent = (await session.execute(select(ActivityEvent).order_by(ActivityEvent.id.desc()).limit(12))).scalars().all()
    approvals = (
        await session.execute(
            select(func.count()).select_from(Approval).where(Approval.status == ApprovalStatus.PENDING)
        )
    ).scalar_one()
    campaigns_active = (
        await session.execute(select(func.count()).select_from(Campaign).where(Campaign.status == "active"))
    ).scalar_one()
    budget = None
    try:
        period = await active_period(session)
        bal = await balance(session, period)
        budget = {
            "period": period.name,
            "currency": period.currency,
            "limit_minor": period.total_limit_minor,
            "exposure_minor": bal.exposure_minor,
            "observed_minor": bal.observed_minor,
            "available_minor": bal.available_minor,
            "real_spend_enabled": period.real_spend_enabled,
            "ends_at": period.ends_at.isoformat(),
        }
    except NoActivePeriod:
        pass
    orch = (await session.execute(select(Workflow).where(Workflow.kind == "orchestrator.main"))).scalar_one_or_none()
    return {
        "games": {"total": sum(games_by_status.values()), "by_status": games_by_status},
        "tasks": tasks_by_status,
        "running": [task_out(t) for t in running],
        "alerts": [activity_out(a) for a in alerts],
        "recent": [activity_out(a) for a in recent],
        "pending_approvals": approvals,
        "active_campaigns": campaigns_active,
        "budget": budget,
        # Analytics are only shown when a verified source delivered data (Phase 4).
        "players": None,
        "revenue": None,
        "readiness": as_dicts(await readiness(session)),
        "orchestrator": {
            "last_tick": (orch.state or {}).get("last_tick") if orch else None,
            "decisions": (orch.state or {}).get("decisions", {}) if orch else {},
        },
    }


@router.get("/agents")
async def agents(_: User = Depends(current_user), session: AsyncSession = Depends(db_session)) -> list[dict]:
    counts: dict[tuple[str, str], int] = {
        (a, s.value): n
        for a, s, n in (
            await session.execute(select(Task.agent, Task.status, func.count()).group_by(Task.agent, Task.status))
        ).all()
    }
    handlers = registry.all()
    out = []
    for a in AGENTS:
        kinds = [{"kind": h.kind, "description": h.description} for h in handlers if h.agent == a.name]
        out.append(
            {
                "name": a.name,
                "title": a.title,
                "phase": a.phase,
                "description": a.description,
                "operational": bool(kinds),
                "task_kinds": kinds,
                "running": counts.get((a.name, "running"), 0),
                "pending": counts.get((a.name, "pending"), 0) + counts.get((a.name, "waiting"), 0),
                "failed": counts.get((a.name, "failed"), 0),
                "succeeded": counts.get((a.name, "succeeded"), 0),
            }
        )
    return out


@router.get("/tasks")
async def list_tasks(
    _: User = Depends(current_user),
    session: AsyncSession = Depends(db_session),
    status: str | None = None,
    agent: str | None = None,
    game_id: uuid.UUID | None = None,
    limit: int = Query(100, le=500),
) -> list[dict]:
    q = select(Task).order_by(Task.created_at.desc()).limit(limit)
    if status:
        q = q.where(Task.status.in_([s for s in status.split(",") if s]))
    if agent:
        q = q.where(Task.agent == agent)
    if game_id:
        q = q.where(Task.game_id == game_id)
    return [task_out(t) for t in (await session.execute(q)).scalars()]


@router.get("/tasks/{task_id}")
async def get_task(
    task_id: uuid.UUID, _: User = Depends(current_user), session: AsyncSession = Depends(db_session)
) -> dict:
    t = await session.get(Task, task_id)
    if t is None:
        raise HTTPException(404, "task not found")
    deps = (
        await session.execute(select(TaskDependency.depends_on_id).where(TaskDependency.task_id == task_id))
    ).scalars()
    children = (await session.execute(select(Task).where(Task.parent_id == task_id))).scalars()
    events = (
        await session.execute(select(ActivityEvent).where(ActivityEvent.task_id == task_id).order_by(ActivityEvent.id))
    ).scalars()
    return {
        **task_out(t, full=True),
        "depends_on": [str(d) for d in deps],
        "children": [task_out(c) for c in children],
        "events": [activity_out(e) for e in events],
    }


@router.post("/tasks/{task_id}/cancel")
async def cancel_task(
    task_id: uuid.UUID, user: User = Depends(owner_user), session: AsyncSession = Depends(db_session)
) -> dict:
    ok = await engine.cancel(session, task_id, f"cancelled by {user.email}")
    if not ok:
        raise HTTPException(409, "task is already finished")
    from factory.core.activity import record

    await record(session, agent="owner", kind=ActivityKind.TASK, summary="Task cancelled by owner", task_id=task_id)
    return {"ok": True}


@router.post("/tasks/{task_id}/retry")
async def retry_task(
    task_id: uuid.UUID, _: User = Depends(owner_user), session: AsyncSession = Depends(db_session)
) -> dict:
    if not await engine.retry(session, task_id):
        raise HTTPException(409, "only failed or cancelled tasks can be retried")
    return {"ok": True}


@router.post("/orchestrator/tick")
async def trigger_tick(user: User = Depends(owner_user), session: AsyncSession = Depends(db_session)) -> dict:
    task, created = await engine.enqueue(
        session,
        kind="orchestrator.tick",
        agent="orchestrator",
        title="Orchestrator tick (manual)",
        idempotency_key=f"tick:manual:{datetime.now(UTC):%Y%m%d%H%M}",
        priority=200,
        created_by=user.email,
    )
    return {"task_id": str(task.id), "created": created}


@router.get("/activity")
async def list_activity(
    _: User = Depends(current_user),
    session: AsyncSession = Depends(db_session),
    before_id: int | None = None,
    kind: str | None = None,
    agent: str | None = None,
    severity: str | None = None,
    game_id: uuid.UUID | None = None,
    limit: int = Query(50, le=200),
) -> dict:
    q = select(ActivityEvent).order_by(ActivityEvent.id.desc()).limit(limit)
    if before_id:
        q = q.where(ActivityEvent.id < before_id)
    if kind:
        q = q.where(ActivityEvent.kind.in_(kind.split(",")))
    if agent:
        q = q.where(ActivityEvent.agent == agent)
    if severity:
        q = q.where(ActivityEvent.severity.in_(severity.split(",")))
    if game_id:
        q = q.where(ActivityEvent.game_id == game_id)
    rows = (await session.execute(q)).scalars().all()
    return {"items": [activity_out(e) for e in rows], "next_before_id": rows[-1].id if len(rows) == limit else None}


@router.get("/events/stream")
async def stream(request: Request, _: User = Depends(current_user)) -> StreamingResponse:
    async def gen():  # type: ignore[no-untyped-def]
        yield "retry: 3000\n\n"
        sub = get_bus().subscribe().__aiter__()
        while True:
            if await request.is_disconnected():
                break
            try:
                ev = await asyncio.wait_for(sub.__anext__(), timeout=15)
                yield f"data: {json.dumps(ev, default=str)}\n\n"
            except TimeoutError:
                yield ": keepalive\n\n"
            except StopAsyncIteration:
                break

    return StreamingResponse(gen(), media_type="text/event-stream", headers={"Cache-Control": "no-cache"})


@router.get("/games")
async def list_games(_: User = Depends(current_user), session: AsyncSession = Depends(db_session)) -> list[dict]:
    return [game_out(g) for g in (await session.execute(select(Game).order_by(Game.created_at.desc()))).scalars()]


@router.get("/games/{game_id}")
async def get_game(
    game_id: uuid.UUID, _: User = Depends(current_user), session: AsyncSession = Depends(db_session)
) -> dict:
    from factory.db.models import Campaign, DesignDocument, ExperienceSlot, GameConcept, MetricPoint, Release, TestRun

    g = await session.get(Game, game_id)
    if g is None:
        raise HTTPException(404, "game not found")
    tasks = (
        await session.execute(select(Task).where(Task.game_id == game_id).order_by(Task.created_at.desc()).limit(50))
    ).scalars()
    releases = (
        (await session.execute(select(Release).where(Release.game_id == game_id).order_by(Release.created_at.desc())))
        .scalars()
        .all()
    )
    tests = (
        (await session.execute(select(TestRun).where(TestRun.game_id == game_id).order_by(TestRun.created_at.desc())))
        .scalars()
        .all()
    )
    doc = (
        await session.execute(
            select(DesignDocument)
            .where(DesignDocument.game_id == game_id)
            .order_by(DesignDocument.version.desc())
            .limit(1)
        )
    ).scalar_one_or_none()
    concept = await session.get(GameConcept, g.concept_id) if g.concept_id else None
    slot = (await session.execute(select(ExperienceSlot).where(ExperienceSlot.game_id == game_id))).scalar_one_or_none()
    metrics = (
        (await session.execute(select(MetricPoint).where(MetricPoint.game_id == game_id).order_by(MetricPoint.day)))
        .scalars()
        .all()
    )
    campaigns = (await session.execute(select(Campaign).where(Campaign.game_id == game_id))).scalars().all()
    return {
        **game_out(g),
        "repo_path": g.repo_path,
        "tasks": [task_out(t) for t in tasks],
        "experience": {"universe_id": slot.universe_id, "place_id": slot.root_place_id} if slot else None,
        "concept": {
            "pitch": concept.pitch,
            "core_loop": concept.core_loop,
            "evidence": concept.evidence,
            "scores": concept.scores,
            "total_score": concept.total_score,
        }
        if concept
        else None,
        "design": {
            "version": doc.version,
            "sections": doc.content.get("design", {}),
            "balance": doc.content.get("balance"),
            "issue": doc.content.get("issue"),
        }
        if doc
        else None,
        "releases": [
            {
                "id": str(r.id),
                "version": r.version_label,
                "status": r.status.value,
                "commit": r.git_commit,
                "place_version": r.place_version_number,
                "published_at": r.published_at.isoformat() if r.published_at else None,
                "objective": r.objective,
                "success_metric": r.success_metric,
                "changelog": r.changelog,
                "gates": {k: bool(v.get("passed")) for k, v in (r.gate_results or {}).items()},
            }
            for r in releases
        ],
        "tests": [
            {
                "gate": t.gate,
                "status": t.status,
                "release_id": str(t.release_id),
                "report": t.report,
                "created_at": t.created_at.isoformat(),
            }
            for t in tests[:20]
        ],
        "metrics": [{"metric": m.metric, "day": m.day.isoformat(), "value": m.value} for m in metrics],
        "campaigns": [
            {"mode": c.mode, "status": c.status, "daily_budget_minor": c.daily_budget_minor, "metrics": c.metrics}
            for c in campaigns
        ],
    }
