from __future__ import annotations

import uuid
from datetime import UTC, datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import and_, select
from sqlalchemy.ext.asyncio import AsyncSession

from factory.api.deps import client_ip, current_user, db_session, owner_user
from factory.api.serializers import period_out
from factory.core.activity import record
from factory.core.audit import audit
from factory.core.settings_service import update_setting
from factory.db.models import (
    ActivityKind,
    BudgetPeriod,
    BudgetPeriodStatus,
    LedgerEntry,
    Severity,
    User,
)
from factory.ledger.budget import balance

router = APIRouter(prefix="/api", tags=["budget"])


class PauseRules(BaseModel):
    pause_if_cpc_above_minor: int | None = Field(default=None, ge=0)
    pause_if_ctr_below: float | None = Field(default=None, ge=0, le=1)
    pause_if_no_conversions_after_minor: int | None = Field(default=None, ge=0)
    min_impressions_before_judging: int = Field(default=2000, ge=0)


class PeriodCreate(BaseModel):
    name: str = Field(default="Weekly budget", min_length=1, max_length=120)
    currency: Literal["EUR", "USD"] = "EUR"
    total_limit: float = Field(gt=0, le=1_000_000, description="major units, e.g. 100.00")
    max_daily: float | None = Field(default=None, gt=0)
    max_per_game: float | None = Field(default=None, gt=0)
    max_active_campaigns: int = Field(default=2, ge=0, le=100)
    max_concurrent_games: int = Field(default=2, ge=1, le=50)
    starts_at: datetime | None = None
    duration_days: int = Field(default=7, ge=1, le=90)
    recurring: bool = True
    real_spend_enabled: bool = False
    pause_rules: PauseRules = Field(default_factory=PauseRules)

    @model_validator(mode="after")
    def _limits(self) -> PeriodCreate:
        for name in ("max_daily", "max_per_game"):
            v = getattr(self, name)
            if v is not None and v > self.total_limit:
                raise ValueError(f"{name} cannot exceed total_limit")
        return self


class PeriodPatch(BaseModel):
    total_limit: float | None = Field(default=None, gt=0)
    max_daily: float | None = Field(default=None, gt=0)
    max_per_game: float | None = Field(default=None, gt=0)
    max_active_campaigns: int | None = Field(default=None, ge=0)
    max_concurrent_games: int | None = Field(default=None, ge=1)
    recurring: bool | None = None
    real_spend_enabled: bool | None = None
    pause_rules: PauseRules | None = None
    close: bool = False


def _minor(v: float | None) -> int | None:
    return None if v is None else int(round(v * 100))


@router.get("/budget")
async def get_budget(_: User = Depends(current_user), session: AsyncSession = Depends(db_session)) -> dict:
    periods = (await session.execute(select(BudgetPeriod).order_by(BudgetPeriod.starts_at.desc()).limit(20))).scalars()
    out = []
    for p in periods:
        bal = await balance(session, p)
        out.append(
            {
                **period_out(p),
                "balance": {
                    "exposure_minor": bal.exposure_minor,
                    "held_minor": bal.held_minor,
                    "observed_minor": bal.observed_minor,
                    "available_minor": bal.available_minor,
                    "by_game": bal.by_game,
                    "by_day": bal.by_day,
                },
            }
        )
    return {"periods": out}


@router.get("/budget/ledger")
async def get_ledger(
    period_id: uuid.UUID, _: User = Depends(current_user), session: AsyncSession = Depends(db_session)
) -> list[dict]:
    rows = (
        await session.execute(
            select(LedgerEntry).where(LedgerEntry.period_id == period_id).order_by(LedgerEntry.id.desc()).limit(500)
        )
    ).scalars()
    return [
        {
            "id": e.id,
            "reservation_id": str(e.reservation_id),
            "kind": e.kind.value,
            "amount_minor": e.amount_minor,
            "game_id": str(e.game_id) if e.game_id else None,
            "simulated": e.simulated,
            "actor": e.actor,
            "note": e.note,
            "created_at": e.created_at.isoformat(),
        }
        for e in rows
    ]


@router.post("/budget/periods")
async def create_period(
    body: PeriodCreate, request: Request, user: User = Depends(owner_user), session: AsyncSession = Depends(db_session)
) -> dict:
    now = datetime.now(UTC)
    starts = body.starts_at or now
    if starts.tzinfo is None:
        starts = starts.replace(tzinfo=UTC)
    ends = starts + timedelta(days=body.duration_days)
    overlap = (
        await session.execute(
            select(BudgetPeriod.id).where(
                BudgetPeriod.status != BudgetPeriodStatus.CLOSED,
                and_(BudgetPeriod.starts_at < ends, BudgetPeriod.ends_at > starts),
            )
        )
    ).first()
    if overlap:
        raise HTTPException(409, "Overlaps an existing open budget period; edit or close that one instead.")
    p = BudgetPeriod(
        name=body.name,
        currency=body.currency,
        total_limit_minor=_minor(body.total_limit),
        max_daily_minor=_minor(body.max_daily),
        max_per_game_minor=_minor(body.max_per_game),
        max_active_campaigns=body.max_active_campaigns,
        max_concurrent_games=body.max_concurrent_games,
        starts_at=starts,
        ends_at=ends,
        status=BudgetPeriodStatus.ACTIVE if starts <= now else BudgetPeriodStatus.SCHEDULED,
        recurring=body.recurring,
        real_spend_enabled=body.real_spend_enabled,
        pause_rules=body.pause_rules.model_dump(),
        created_by=user.email,
    )
    session.add(p)
    await session.flush()
    # The portfolio cap travels with the budget so the orchestrator honours it.
    await update_setting(
        session,
        "portfolio",
        {"max_concurrent_games": body.max_concurrent_games},
        actor=user.email,
        ip=client_ip(request),
    )
    await audit(
        session,
        actor=user.email,
        action="budget.period_created",
        target=str(p.id),
        after=period_out(p),
        ip=client_ip(request),
    )
    await record(
        session,
        agent="owner",
        kind=ActivityKind.SPEND,
        summary=f"Owner authorised budget {body.total_limit:.2f} {body.currency} for {body.duration_days} days"
        + (" (real spend enabled)" if body.real_spend_enabled else " (simulation)"),
    )
    return period_out(p)


@router.patch("/budget/periods/{period_id}")
async def patch_period(
    period_id: uuid.UUID,
    body: PeriodPatch,
    request: Request,
    user: User = Depends(owner_user),
    session: AsyncSession = Depends(db_session),
) -> dict:
    p = await session.get(BudgetPeriod, period_id, with_for_update=True)
    if p is None:
        raise HTTPException(404, "period not found")
    if p.status == BudgetPeriodStatus.CLOSED:
        raise HTTPException(409, "period is closed")
    before = period_out(p)
    if body.total_limit is not None:
        new_limit = _minor(body.total_limit)
        assert new_limit is not None
        bal = await balance(session, p)
        if new_limit < bal.exposure_minor:
            raise HTTPException(
                409, f"Limit below current exposure ({bal.exposure_minor / 100:.2f}); pause campaigns first."
            )
        p.total_limit_minor = new_limit
    if body.max_daily is not None:
        p.max_daily_minor = _minor(body.max_daily)
    if body.max_per_game is not None:
        p.max_per_game_minor = _minor(body.max_per_game)
    for f in ("max_active_campaigns", "max_concurrent_games", "recurring", "real_spend_enabled"):
        v = getattr(body, f)
        if v is not None:
            setattr(p, f, v)
    if body.pause_rules is not None:
        p.pause_rules = body.pause_rules.model_dump()
    if body.close:
        p.status = BudgetPeriodStatus.CLOSED
        p.recurring = False
    await session.flush()
    await audit(
        session,
        actor=user.email,
        action="budget.period_updated",
        target=str(p.id),
        before=before,
        after=period_out(p),
        ip=client_ip(request),
    )
    return period_out(p)


class EmergencyStopBody(BaseModel):
    active: bool
    reason: str | None = Field(default=None, max_length=500)


@router.post("/emergency-stop")
async def emergency_stop(
    body: EmergencyStopBody,
    request: Request,
    user: User = Depends(owner_user),
    session: AsyncSession = Depends(db_session),
) -> dict:
    value = await update_setting(
        session,
        "emergency_stop",
        {
            "active": body.active,
            "reason": body.reason,
            "changed_at": datetime.now(UTC).isoformat(),
            "changed_by": user.email,
        },
        actor=user.email,
        ip=client_ip(request),
    )
    await record(
        session,
        agent="owner",
        kind=ActivityKind.SYSTEM,
        severity=Severity.CRITICAL if body.active else Severity.WARNING,
        summary="EMERGENCY STOP ACTIVATED — spending frozen, only safety tasks run"
        if body.active
        else "Emergency stop released",
        reasoning=body.reason,
    )
    return value.model_dump(mode="json")
