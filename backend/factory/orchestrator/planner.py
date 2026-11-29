"""Chief Executive / Orchestrator.

The orchestrator runs as an ordinary queued task (`orchestrator.tick`) so that every tick is
durable, auditable and recovered after crashes. A tick:

1. recovers crashed workers' tasks and propagates dependency failures,
2. rolls budget periods (weekly budget recurrence),
3. evaluates the readiness checklist and logs *changes* (not every tick),
4. schedules periodic work (credential verification, daily summary),
5. plans portfolio work — only for capabilities whose agents are implemented, and only when
   their preconditions are met. When nothing useful can be done, it stays idle: no invented
   tasks, no spending.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import func, select

from factory.agents.base import TaskContext, registry
from factory.core.readiness import readiness
from factory.core.settings_schema import EmergencyStop, PortfolioSettings
from factory.core.settings_service import get_setting
from factory.db.models import (
    ActivityEvent,
    ActivityKind,
    Approval,
    ApprovalStatus,
    Game,
    GameStatus,
    LedgerEntry,
    LedgerEntryKind,
    RobloxIntegration,
    Severity,
    Task,
    TaskStatus,
    Workflow,
    WorkflowStatus,
)
from factory.ledger.budget import roll_periods
from factory.queue import engine
from factory.style.guard import refresh_active_reference

AGENT = "orchestrator"
STATE_KIND = "orchestrator.main"
ACTIVE_GAME_STATUSES = [
    GameStatus.DESIGNING,
    GameStatus.DEVELOPING,
    GameStatus.TESTING,
    GameStatus.RELEASE_CANDIDATE,
    GameStatus.LIVE,
]


async def _state(session: Any) -> Workflow:
    wf = (
        await session.execute(select(Workflow).where(Workflow.kind == STATE_KIND).with_for_update())
    ).scalar_one_or_none()
    if wf is None:
        wf = Workflow(kind=STATE_KIND, status=WorkflowStatus.ACTIVE, state={}, objective="Run the portfolio")
        session.add(wf)
        await session.flush()
    return wf


@registry.register(
    "orchestrator.tick",
    agent=AGENT,
    description="One iteration of the autonomous control loop.",
    safe_during_stop=True,
)
async def tick(ctx: TaskContext) -> dict[str, Any]:
    now = datetime.now(UTC)
    out: dict[str, Any] = {"decisions": []}
    async with ctx.sessionmaker() as session:
        await ctx.require(session, "system.read")
        wf = await _state(session)
        state = dict(wf.state or {})

        # 1. recovery
        m = await engine.maintenance(session)
        if m.leases_recovered or m.leases_exhausted or m.cancelled_by_dependency:
            await ctx.log(
                session, ActivityKind.SYSTEM, "Recovered interrupted work", detail=m.__dict__, severity=Severity.WARNING
            )
        out["maintenance"] = m.__dict__

        # 2. budget periods
        await ctx.require(session, "budget.roll_periods")
        changes = await roll_periods(session, now=now)
        for c in changes:
            await ctx.log(session, ActivityKind.DECISION, f"Budget period {c}")

        # 2b. keep the style reference current (owner rule: always accessible, never stale)
        refreshed = await refresh_active_reference(session)
        if refreshed:
            await ctx.log(session, ActivityKind.DECISION, f"Style reference {refreshed}")

        # 3. readiness changes
        checks = await readiness(session)
        current = {c.id: c.ok for c in checks}
        previous = state.get("readiness", {})
        for c in checks:
            if previous.get(c.id) is not None and previous.get(c.id) != c.ok:
                await ctx.log(
                    session,
                    ActivityKind.DECISION,
                    f"Readiness '{c.label}' is now {'OK' if c.ok else 'BLOCKED'}",
                    detail={"detail": c.detail, "blocks": c.blocks},
                    severity=Severity.INFO if c.ok else Severity.WARNING,
                )
        state["readiness"] = current
        out["readiness"] = current

        stop = await get_setting(session, EmergencyStop)
        if stop.active:
            state["last_tick"] = now.isoformat()
            wf.state = state
            await session.commit()
            out["decisions"].append("emergency stop active: idle")
            return out

        # 4. periodic work
        integ = (await session.execute(select(RobloxIntegration).limit(1))).scalar_one_or_none()
        if integ is not None and integ.api_key_secret_id is not None:
            bucket = now.strftime("%Y%m%d") + f"-{now.hour // 6}"
            _, created = await engine.enqueue(
                session,
                kind="roblox.verify_integration",
                agent="roblox_ops",
                title="Verify Roblox credentials and community ownership",
                idempotency_key=f"roblox.verify:{bucket}",
                priority=120,
                created_by=AGENT,
            )
            if created:
                out["decisions"].append("scheduled Roblox verification")
        day = now.date().isoformat()
        _, created = await engine.enqueue(
            session,
            kind="orchestrator.daily_summary",
            agent=AGENT,
            title=f"Daily summary {day}",
            payload={"day": day},
            idempotency_key=f"summary:{day}",
            run_after=now.replace(hour=23, minute=55, second=0, microsecond=0),
            priority=50,
            created_by=AGENT,
        )
        if created:
            out["decisions"].append(f"scheduled daily summary for {day}")

        # 5. portfolio planning
        portfolio = await get_setting(session, PortfolioSettings)
        active_games = (
            await session.execute(select(func.count()).select_from(Game).where(Game.status.in_(ACTIVE_GAME_STATUSES)))
        ).scalar_one()
        capacity = portfolio.max_concurrent_games - active_games
        wants_research = capacity > 0
        research_ready = current.get("llm") and current.get("style_reference")
        decision_key = "research"
        if wants_research and registry.get("research.generate_concepts") is None:
            decision = "capacity for a new game, but the market-research agent is not deployed yet (Phase 2)"
        elif wants_research and not research_ready:
            decision = "capacity for a new game, waiting for AI provider and style reference"
        elif wants_research:
            _, created = await engine.enqueue(
                session,
                kind="research.generate_concepts",
                agent="market_research",
                title="Research proven genres and propose game concepts",
                idempotency_key=f"research:{day}",
                payload={"slots": capacity},
                created_by=AGENT,
            )
            decision = "started concept research" if created else "concept research already scheduled today"
        else:
            decision = f"portfolio full ({active_games}/{portfolio.max_concurrent_games}); focusing on existing games"
        if state.get("decisions", {}).get(decision_key) != decision:
            await ctx.log(
                session,
                ActivityKind.DECISION,
                decision[0].upper() + decision[1:],
                reasoning=f"active games {active_games}, max {portfolio.max_concurrent_games}",
            )
            state.setdefault("decisions", {})[decision_key] = decision
        out["decisions"].append(decision)

        # 6. live operations: daily analytics and advertising for every live game
        live_games = (await session.execute(select(Game).where(Game.status == GameStatus.LIVE))).scalars().all()
        for g in live_games:
            await engine.enqueue(
                session,
                kind="analytics.collect",
                agent="analytics",
                title=f"Analytics for {g.name}",
                game_id=g.id,
                payload={"game_id": str(g.id)},
                idempotency_key=f"analytics:{g.id}:{day}",
                created_by=AGENT,
            )
            await engine.enqueue(
                session,
                kind="ads.plan",
                agent="advertiser",
                title=f"Ad budget for {g.name}",
                game_id=g.id,
                payload={"game_id": str(g.id)},
                idempotency_key=f"ads-plan:{g.id}:{day}",
                created_by=AGENT,
            )

        # Stalled work: waiting for more than 24h (logged once per task)
        stalled = (
            (
                await session.execute(
                    select(Task).where(Task.status == TaskStatus.WAITING, Task.updated_at < now - timedelta(hours=24))
                )
            )
            .scalars()
            .all()
        )
        reported = set(state.get("stalled_reported", []))
        for t in stalled:
            if str(t.id) not in reported:
                await ctx.log(
                    session,
                    ActivityKind.DECISION,
                    f"Task stalled >24h: {t.title}",
                    detail={"waiting_reason": t.waiting_reason},
                    severity=Severity.WARNING,
                )
                reported.add(str(t.id))
        state["stalled_reported"] = sorted(reported)[-500:]

        state["last_tick"] = now.isoformat()
        wf.state = state
        await session.commit()
        return out


@registry.register(
    "orchestrator.daily_summary",
    agent=AGENT,
    description="Summarise the last 24h of verified activity, spend and outcomes.",
    safe_during_stop=True,
)
async def daily_summary(ctx: TaskContext) -> dict[str, Any]:
    now = datetime.now(UTC)
    since = now - timedelta(hours=24)
    async with ctx.sessionmaker() as session:
        await ctx.require(session, "summary.write")
        task_counts = dict(
            (s.value if hasattr(s, "value") else s, n)
            for s, n in (
                await session.execute(
                    select(Task.status, func.count()).where(Task.updated_at >= since).group_by(Task.status)
                )
            ).all()
        )
        activity_counts = dict(
            (k.value if hasattr(k, "value") else k, n)
            for k, n in (
                await session.execute(
                    select(ActivityEvent.kind, func.count())
                    .where(ActivityEvent.ts >= since)
                    .group_by(ActivityEvent.kind)
                )
            ).all()
        )
        errors = (
            await session.execute(
                select(func.count())
                .select_from(ActivityEvent)
                .where(ActivityEvent.ts >= since, ActivityEvent.severity.in_([Severity.ERROR, Severity.CRITICAL]))
            )
        ).scalar_one()
        reserved = (
            await session.execute(
                select(func.coalesce(func.sum(LedgerEntry.amount_minor), 0)).where(
                    LedgerEntry.created_at >= since, LedgerEntry.kind == LedgerEntryKind.RESERVE
                )
            )
        ).scalar_one()
        pending_approvals = (
            await session.execute(
                select(func.count()).select_from(Approval).where(Approval.status == ApprovalStatus.PENDING)
            )
        ).scalar_one()
        games = dict(
            (s.value if hasattr(s, "value") else s, n)
            for s, n in (await session.execute(select(Game.status, func.count()).group_by(Game.status))).all()
        )
        summary = {
            "window": {"from": since.isoformat(), "to": now.isoformat()},
            "tasks": task_counts,
            "activity": activity_counts,
            "errors": errors,
            "reserved_minor": int(reserved),
            "pending_approvals": pending_approvals,
            "games": games,
        }
        await ctx.log(
            session,
            ActivityKind.DECISION,
            f"Daily summary: {task_counts.get('succeeded', 0)} tasks done, "
            f"{task_counts.get('failed', 0)} failed, {errors} errors, {pending_approvals} approvals pending",
            detail=summary,
        )
        await session.commit()
        return summary
