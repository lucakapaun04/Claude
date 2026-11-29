"""Phases 4–7 loop: analytics → hypothesis → design revision → build/gates/publish → measure → keep or roll back.
Plus advertising within the shared ledger (simulation until the owner enables real spend)."""

from __future__ import annotations

import json
import uuid
from datetime import UTC, date, datetime, timedelta
from typing import Any

from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert

from factory.agents.base import PermanentError, PreconditionNotMet, TaskContext, registry
from factory.agents.pipeline import _design_with_feedback, llm_json  # noqa: F401  (llm_json re-exported for agents)
from factory.core.settings_schema import AutonomySettings
from factory.core.settings_service import get_setting
from factory.db.models import (
    ActivityKind,
    BudgetPeriod,
    Campaign,
    DesignDocument,
    EvidenceLevel,
    Game,
    GameStatus,
    KnowledgeEntry,
    MetricPoint,
    Release,
    Severity,
)
from factory.ledger import budget
from factory.queue import engine
from factory.roblox.gateway import open_gateway
from factory.roblox.service import RobloxNotConfigured
from factory.roblox.studio_mcp import StudioUnavailable

METRICS = [
    "DailyActiveUsers",
    "ForwardD1Retention",
    "ForwardD7Retention",
    "AveragePlayTimeMinutesPerDAU",
    "AverageSessionLengthMinutes",
    "PeakConcurrentPlayers",
    "DailyRevenue",
    "PayingUsers",
]
MIN_DAU = 30  # below this, metrics are noise: no conclusions are drawn


def parse_points(resp: dict[str, Any]) -> list[tuple[date, float]]:
    body = resp.get("response", resp)
    out = []
    for series in body.get("values", []) or []:
        for p in series.get("dataPoints", []) or []:
            t, v = p.get("time") or p.get("timestamp"), p.get("value")
            if t is None or v is None:
                continue
            out.append((datetime.fromisoformat(str(t).replace("Z", "+00:00")).date(), float(v)))
    return out


def detect_issues(series: dict[str, list[tuple[date, float]]]) -> list[dict[str, Any]]:
    """Rule-based problem detection with minimum sample sizes. Returns ranked hypotheses."""

    def avg(m: str, days: int = 7) -> float | None:
        pts = sorted(series.get(m, []))[-days:]
        return sum(v for _, v in pts) / len(pts) if len(pts) >= 3 else None

    dau = avg("DailyActiveUsers")
    if dau is None or dau < MIN_DAU:
        return []
    issues = []
    d1 = avg("ForwardD1Retention")
    if d1 is not None and d1 < 0.10:
        issues.append(
            {
                "issue": "low_d1_retention",
                "metric": "ForwardD1Retention",
                "value": d1,
                "priority": 1,
                "hypotheses": [
                    "early progression too slow before the first meaningful upgrade",
                    "first session lacks a clear next goal (zone 2 too far away)",
                    "rare drops feel unreachable early (pity threshold too high)",
                ],
            }
        )
    play = avg("AveragePlayTimeMinutesPerDAU")
    if play is not None and play < 8:
        issues.append(
            {
                "issue": "short_playtime",
                "metric": "AveragePlayTimeMinutesPerDAU",
                "value": play,
                "priority": 2,
                "hypotheses": ["too few short-term goals between chests", "enchant costs scale too steeply"],
            }
        )
    d7 = avg("ForwardD7Retention")
    if d7 is not None and d1 is not None and d1 >= 0.10 and d7 < 0.02:
        issues.append(
            {
                "issue": "low_d7_retention",
                "metric": "ForwardD7Retention",
                "value": d7,
                "priority": 3,
                "hypotheses": ["content runs out before day 7 (too few zones/rebirth goals)"],
            }
        )
    return sorted(issues, key=lambda i: i["priority"])


@registry.register(
    "analytics.collect",
    agent="analytics",
    description="Collect official Roblox analytics, detect issues, evaluate releases.",
)
async def collect(ctx: TaskContext) -> dict[str, Any]:
    game_id = uuid.UUID(ctx.task.payload["game_id"])
    async with ctx.sessionmaker() as session:
        await ctx.require(session, "roblox.analytics.read")
        game = await session.get(Game, game_id)
        release = await session.get(Release, game.live_release_id) if game and game.live_release_id else None
        if game is None or release is None or not release.universe_id:
            raise PermanentError("game is not live")
        end = datetime.now(UTC).replace(hour=0, minute=0, second=0, microsecond=0)
        start = end - timedelta(days=28)
        stored = 0
        try:
            async with open_gateway(session) as gw:
                for metric in METRICS:
                    resp = await gw.analytics(
                        release.universe_id,
                        {
                            "metric": metric,
                            "granularity": "OneDay",
                            "startTime": start.isoformat().replace("+00:00", "Z"),
                            "endTime": end.isoformat().replace("+00:00", "Z"),
                        },
                    )
                    for day, value in parse_points(resp):
                        await session.execute(
                            insert(MetricPoint)
                            .values(
                                game_id=game.id,
                                metric=metric,
                                day=day,
                                value=value,
                                source="roblox_analytics_query_api",
                            )
                            .on_conflict_do_update(
                                index_elements=["game_id", "metric", "day", "source"],
                                set_={"value": value, "collected_at": datetime.now(UTC)},
                            )
                        )
                        stored += 1
        except (StudioUnavailable, RobloxNotConfigured) as exc:
            raise PreconditionNotMet(f"Analytics need Roblox access: {exc}", 3600) from exc
        rows = (await session.execute(select(MetricPoint).where(MetricPoint.game_id == game.id))).scalars().all()
        series: dict[str, list[tuple[date, float]]] = {}
        for r in rows:
            series.setdefault(r.metric, []).append((r.day, r.value))
        await ctx.log(
            session, ActivityKind.API_CALL, f"Collected {stored} metric points for {game.name}", game_id=game.id
        )

        evaluation = await _evaluate_release(ctx, session, game, release, series)
        issues = detect_issues(series)
        if issues and evaluation != "pending":
            top = issues[0]
            session.add(
                KnowledgeEntry(
                    kind="mechanic",
                    title=f"{game.name}: {top['issue']} ({top['value']:.3f})",
                    body=json.dumps(top),
                    evidence_level=EvidenceLevel.OBSERVED,
                    tags=[game.genre, top["issue"]],
                    game_id=game.id,
                    source_task_id=ctx.task.id,
                )
            )
            await ctx.log(
                session,
                ActivityKind.DECISION,
                f"{game.name}: {top['issue'].replace('_', ' ')} detected",
                reasoning="Ranked hypotheses (correlational, to be tested by a controlled update): "
                + "; ".join(top["hypotheses"]),
                detail=top,
                game_id=game.id,
            )
            await engine.enqueue(
                session,
                kind="design.revise",
                agent="market_research",
                title=f"Revise {game.name} for {top['issue']}",
                game_id=game.id,
                payload={"game_id": str(game.id), "issue": top},
                idempotency_key=f"revise:{game.id}:{top['issue']}:{date.today().isocalendar()[1]}",
                created_by=ctx.agent,
                parent_id=ctx.task.id,
            )
        await session.commit()
        return {"points": stored, "issues": [i["issue"] for i in issues], "evaluation": evaluation}


async def _evaluate_release(
    ctx: TaskContext, session: Any, game: Game, release: Release, series: dict[str, list[tuple[date, float]]]
) -> str:
    """Compare the success metric 7 days before vs. after the release; roll back clear regressions."""
    sm = release.success_metric or {}
    if not sm.get("metric") or not release.published_at or sm.get("evaluated"):
        return "none"
    pivot = release.published_at.date()
    pts = sorted(series.get(sm["metric"], []))
    before = [v for d, v in pts if pivot - timedelta(days=7) <= d < pivot]
    after = [v for d, v in pts if pivot < d <= pivot + timedelta(days=7)]
    dau_after = [v for d, v in sorted(series.get("DailyActiveUsers", [])) if d > pivot]
    if len(before) < 5 or len(after) < 5 or (sum(dau_after) / max(len(dau_after), 1)) < MIN_DAU:
        return "pending"
    b, a = sum(before) / len(before), sum(after) / len(after)
    change = (a - b) / b if b else 0.0
    outcome = "improved" if change > 0.1 else "worse" if change < -0.1 else "no_clear_change"
    release.success_metric = {**sm, "evaluated": True, "before": b, "after": a, "change": change, "outcome": outcome}
    session.add(
        KnowledgeEntry(
            kind="experiment",
            title=f"{game.name} {release.version_label}: {sm['metric']} {outcome}",
            body=json.dumps(release.success_metric),
            evidence_level=EvidenceLevel.OBSERVED,
            tags=[game.genre, sm["metric"], outcome],
            game_id=game.id,
        )
    )
    await ctx.log(
        session,
        ActivityKind.DECISION,
        f"{game.name} {release.version_label}: {sm['metric']} {b:.3f} → {a:.3f} ({change:+.0%}) — {outcome}",
        reasoning="Before/after comparison over 7 days each with minimum sample size; not a randomized "
        "experiment, so treated as observed evidence only.",
        game_id=game.id,
    )
    if outcome == "worse" and sm.get("previous_design_version"):
        await engine.enqueue(
            session,
            kind="design.rollback",
            agent="market_research",
            title=f"Roll back {game.name} to design v{sm['previous_design_version']}",
            game_id=game.id,
            payload={"game_id": str(game.id), "version": sm["previous_design_version"]},
            idempotency_key=f"rollback:{release.id}",
            created_by=ctx.agent,
        )
    return outcome


@registry.register(
    "design.revise",
    agent="market_research",
    description="Change the game config to address a measured problem, with an objective and metric.",
)
async def revise(ctx: TaskContext) -> dict[str, Any]:
    game_id = uuid.UUID(ctx.task.payload["game_id"])
    issue = ctx.task.payload["issue"]
    async with ctx.sessionmaker() as session:
        await ctx.require(session, "design_doc.write")
        game = await session.get(Game, game_id)
        doc = (
            await session.execute(
                select(DesignDocument)
                .where(DesignDocument.game_id == game_id)
                .order_by(DesignDocument.version.desc())
                .limit(1)
            )
        ).scalar_one_or_none()
        if game is None or doc is None:
            raise PermanentError("game/design missing")
        design, config, sim = await _design_with_feedback(
            ctx,
            session,
            {
                "task": "Revise this live game to address the measured problem. Change only what the top hypothesis "
                "needs (small, testable change); keep item ids stable so player inventories stay valid.",
                "problem": issue,
                "current_design": doc.content["design"],
                "current_config": doc.content["config"],
            },
        )
        config["GameName"] = game.name
        old_ids = {i["Id"] for i in doc.content["config"]["Items"]}
        missing = old_ids - {i["Id"] for i in config["Items"]}
        if missing:  # never invalidate owned items
            raise PermanentError(f"Revision would delete owned items {sorted(missing)[:5]}")
        version = doc.version + 1
        session.add(
            DesignDocument(
                game_id=game.id,
                version=version,
                content={
                    "design": design,
                    "config": config,
                    "balance": sim,
                    "revision_of": doc.version,
                    "issue": issue,
                },
                created_by_task=ctx.task.id,
            )
        )
        await engine.enqueue(
            session,
            kind="dev.build_game",
            agent="game_dev",
            title=f"Build {game.name} update (v{version})",
            game_id=game.id,
            idempotency_key=f"build:{game.id}:{version}",
            created_by=ctx.agent,
            payload={
                "game_id": str(game.id),
                "design_version": version,
                "changelog": f"Address {issue['issue']}",
                "objective": f"Improve {issue['metric']} (was {issue['value']:.3f})",
                "success_metric": {
                    "metric": issue["metric"],
                    "baseline": issue["value"],
                    "previous_design_version": doc.version,
                },
            },
        )
        await ctx.log(
            session,
            ActivityKind.DECISION,
            f"Design v{version} for {game.name} targets {issue['metric']}",
            game_id=game.id,
        )
        await session.commit()
        return {"design_version": version}


@registry.register(
    "design.rollback",
    agent="market_research",
    description="Re-release a previous design version after a measured regression.",
)
async def rollback(ctx: TaskContext) -> dict[str, Any]:
    game_id = uuid.UUID(ctx.task.payload["game_id"])
    async with ctx.sessionmaker() as session:
        await ctx.require(session, "design_doc.write")
        old = (
            await session.execute(
                select(DesignDocument).where(
                    DesignDocument.game_id == game_id, DesignDocument.version == ctx.task.payload["version"]
                )
            )
        ).scalar_one()
        latest = (
            await session.execute(
                select(DesignDocument)
                .where(DesignDocument.game_id == game_id)
                .order_by(DesignDocument.version.desc())
                .limit(1)
            )
        ).scalar_one()
        version = latest.version + 1
        session.add(
            DesignDocument(
                game_id=game_id,
                version=version,
                content={**old.content, "rollback_of": latest.version},
                created_by_task=ctx.task.id,
            )
        )
        await engine.enqueue(
            session,
            kind="dev.build_game",
            agent="game_dev",
            title=f"Rollback build (design v{version})",
            game_id=game_id,
            idempotency_key=f"build:{game_id}:{version}",
            created_by=ctx.agent,
            payload={"game_id": str(game_id), "design_version": version, "changelog": "Rollback"},
        )
        await session.commit()
        return {"design_version": version}


@registry.register(
    "ads.plan",
    agent="advertiser",
    description="Fund one day of advertising for a live game through the shared budget ledger.",
)
async def plan_ads(ctx: TaskContext) -> dict[str, Any]:
    game_id = uuid.UUID(ctx.task.payload["game_id"])
    today = date.today()
    async with ctx.sessionmaker() as session:
        await ctx.require(session, "budget.reserve")
        game = await session.get(Game, game_id)
        if game is None or game.status != GameStatus.LIVE:
            return {"skipped": "game not live"}
        autonomy = await get_setting(session, AutonomySettings)
        if not autonomy.auto_fund_campaigns:
            return {"skipped": "automatic campaign funding disabled"}
        try:
            period: BudgetPeriod = await budget.active_period(session)
        except budget.NoActivePeriod:
            return {"skipped": "no active budget"}
        active = (
            (
                await session.execute(
                    select(Campaign).where(Campaign.period_id == period.id, Campaign.status == "active")
                )
            )
            .scalars()
            .all()
        )
        mine = next((c for c in active if c.game_id == game.id), None)
        if mine is None and len(active) >= period.max_active_campaigns:
            return {"skipped": "max active campaigns reached"}
        days = max((period.ends_at - period.starts_at).days, 1)
        daily = period.max_daily_minor or period.total_limit_minor // days
        daily = daily // max(period.max_active_campaigns, 1)
        if daily <= 0:
            return {"skipped": "no daily budget"}
        real = period.real_spend_enabled
        try:
            res = await budget.reserve(
                session,
                amount_minor=daily,
                idempotency_key=f"ads:{game.id}:{today}",
                actor=ctx.agent,
                game_id=game.id,
                spend_date=today,
                real_money=real,
                note="daily ad budget",
            )
        except budget.BudgetError as exc:
            await ctx.log(
                session,
                ActivityKind.SPEND,
                f"Ad budget refused for {game.name}: {exc}",
                severity=Severity.WARNING,
                game_id=game.id,
            )
            await session.commit()
            return {"refused": str(exc)}
        if mine is None:
            mine = Campaign(
                game_id=game.id,
                period_id=period.id,
                status="active",
                mode="simulation" if not real else "manual",
                daily_budget_minor=daily,
                creation_idempotency_key=f"campaign:{game.id}:{period.id}",
                creative={"headline": game.name, "description": game.description[:180]},
            )
            session.add(mine)
        mine.metrics = {
            **(mine.metrics or {}),
            str(today): {"reserved_minor": daily, "reservation": str(res.reservation_id)},
        }
        note = (
            "simulation: no money moves"
            if not real
            else "real spend enabled: the Ads API payload is not verified yet, so the campaign is prepared for a "
            "one-click launch in Ads Manager within the reserved amount"
        )
        await ctx.log(
            session,
            ActivityKind.SPEND,
            f"Reserved {daily / 100:.2f} {period.currency} ad budget for {game.name} ({note})",
            game_id=game.id,
        )
        await session.commit()
        return {"reserved_minor": daily, "mode": mine.mode}
