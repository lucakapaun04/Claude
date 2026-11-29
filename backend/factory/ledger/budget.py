"""Central budget ledger with reservations.

Every spending action, by any agent, must first obtain a reservation here. Reservations are
serialised per budget period with a row lock on the period, so concurrent agents can never
jointly exceed a limit. All writes carry idempotency keys, so a retried task (e.g. after a
network failure) can never reserve or record spend twice.

Exposure model (per reservation r):
    held(r)     = reserved(r) - released(r)
    observed(r) = latest cumulative spend reported by the platform for r
    exposure(r) = max(held(r), observed(r))
Total exposure = sum(exposure(r)). Using max() enforces *projected* limits (holds) and
*observed* limits (actual spend, which can lag and exceed a hold) at the same time.
"""

from __future__ import annotations

import uuid
from dataclasses import dataclass
from datetime import UTC, date, datetime, timedelta

from sqlalchemy import select, text
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from factory.core.activity import record
from factory.core.settings_schema import EmergencyStop
from factory.core.settings_service import get_setting
from factory.db.models import (
    ActivityKind,
    BudgetPeriod,
    BudgetPeriodStatus,
    LedgerEntry,
    LedgerEntryKind,
    Severity,
)


class BudgetError(Exception):
    """Base class: spending was refused. Never retry blindly."""


class EmergencyStopActive(BudgetError):
    pass


class NoActivePeriod(BudgetError):
    pass


class LimitExceeded(BudgetError):
    def __init__(self, limit: str, requested: int, available: int) -> None:
        super().__init__(f"{limit} limit exceeded: requested {requested}, available {available}")
        self.limit = limit
        self.requested = requested
        self.available = available


class RealSpendDisabled(BudgetError):
    pass


@dataclass(frozen=True)
class Reservation:
    reservation_id: uuid.UUID
    period_id: uuid.UUID
    amount_minor: int
    simulated: bool
    created: bool  # False if this was an idempotent replay


@dataclass(frozen=True)
class PeriodBalance:
    period_id: uuid.UUID
    currency: str
    total_limit_minor: int
    exposure_minor: int
    held_minor: int
    observed_minor: int
    available_minor: int
    by_game: dict[str, int]
    by_day: dict[str, int]


_EXPOSURE_SQL = text(
    """
    WITH per_res AS (
        SELECT reservation_id,
               MAX(game_id::text) AS game_id,
               MAX(spend_date) AS spend_date,
               SUM(CASE WHEN kind = 'reserve' THEN amount_minor
                        WHEN kind = 'release' THEN -amount_minor ELSE 0 END) AS held,
               COALESCE(MAX(CASE WHEN kind = 'spend_observed' THEN amount_minor END), 0) AS observed
        FROM ledger_entries WHERE period_id = :pid
        GROUP BY reservation_id
    )
    SELECT reservation_id, game_id, spend_date, GREATEST(held, 0)::bigint AS held, observed::bigint AS observed,
           GREATEST(GREATEST(held, 0), observed)::bigint AS exposure
    FROM per_res
    """
)


async def _rows(session: AsyncSession, period_id: uuid.UUID) -> list:  # type: ignore[type-arg]
    return list((await session.execute(_EXPOSURE_SQL, {"pid": period_id})).all())


async def balance(session: AsyncSession, period: BudgetPeriod) -> PeriodBalance:
    rows = await _rows(session, period.id)
    exposure = sum(r.exposure for r in rows)
    by_game: dict[str, int] = {}
    by_day: dict[str, int] = {}
    for r in rows:
        if r.game_id:
            by_game[r.game_id] = by_game.get(r.game_id, 0) + r.exposure
        if r.spend_date:
            by_day[r.spend_date.isoformat()] = by_day.get(r.spend_date.isoformat(), 0) + r.exposure
    return PeriodBalance(
        period_id=period.id,
        currency=period.currency,
        total_limit_minor=period.total_limit_minor,
        exposure_minor=exposure,
        held_minor=sum(r.held for r in rows),
        observed_minor=sum(r.observed for r in rows),
        available_minor=max(period.total_limit_minor - exposure, 0),
        by_game=by_game,
        by_day=by_day,
    )


async def active_period(session: AsyncSession, *, now: datetime | None = None, lock: bool = False) -> BudgetPeriod:
    now = now or datetime.now(UTC)
    stmt = (
        select(BudgetPeriod)
        .where(
            BudgetPeriod.status == BudgetPeriodStatus.ACTIVE,
            BudgetPeriod.starts_at <= now,
            BudgetPeriod.ends_at > now,
        )
        .order_by(BudgetPeriod.starts_at.desc())
        .limit(1)
    )
    if lock:
        stmt = stmt.with_for_update()
    period = (await session.execute(stmt)).scalar_one_or_none()
    if period is None:
        raise NoActivePeriod("No active budget period: the owner has not authorised any spending window.")
    return period


async def _existing(session: AsyncSession, key: str) -> LedgerEntry | None:
    return (await session.execute(select(LedgerEntry).where(LedgerEntry.idempotency_key == key))).scalar_one_or_none()


async def reserve(
    session: AsyncSession,
    *,
    amount_minor: int,
    idempotency_key: str,
    actor: str,
    game_id: uuid.UUID | None = None,
    campaign_id: uuid.UUID | None = None,
    spend_date: date | None = None,
    real_money: bool = False,
    note: str | None = None,
    now: datetime | None = None,
) -> Reservation:
    """Atomically check every limit and place a hold. Raises BudgetError on refusal."""
    if amount_minor <= 0:
        raise ValueError("amount_minor must be positive")

    replay = await _existing(session, idempotency_key)
    if replay is not None:
        return Reservation(replay.reservation_id, replay.period_id, replay.amount_minor, replay.simulated, False)

    if (await get_setting(session, EmergencyStop)).active:
        raise EmergencyStopActive("Emergency stop is active; all spending is frozen.")

    period = await active_period(session, now=now, lock=True)  # serialises all reservations in period
    # Re-check idempotency under the lock (a concurrent replay may have won the race).
    replay = await _existing(session, idempotency_key)
    if replay is not None:
        return Reservation(replay.reservation_id, replay.period_id, replay.amount_minor, replay.simulated, False)

    if real_money and not period.real_spend_enabled:
        raise RealSpendDisabled("Real spending is disabled for this period (simulation mode).")

    bal = await balance(session, period)
    if amount_minor > bal.available_minor:
        raise LimitExceeded("total", amount_minor, bal.available_minor)
    if period.max_per_game_minor is not None and game_id is not None:
        used = bal.by_game.get(str(game_id), 0)
        if used + amount_minor > period.max_per_game_minor:
            raise LimitExceeded("per_game", amount_minor, max(period.max_per_game_minor - used, 0))
    if period.max_daily_minor is not None:
        day = spend_date or (now or datetime.now(UTC)).date()
        used = bal.by_day.get(day.isoformat(), 0)
        if used + amount_minor > period.max_daily_minor:
            raise LimitExceeded("daily", amount_minor, max(period.max_daily_minor - used, 0))
        spend_date = day

    reservation_id = uuid.uuid4()
    session.add(
        LedgerEntry(
            period_id=period.id,
            reservation_id=reservation_id,
            kind=LedgerEntryKind.RESERVE,
            amount_minor=amount_minor,
            game_id=game_id,
            campaign_id=campaign_id,
            spend_date=spend_date,
            simulated=not real_money,
            idempotency_key=idempotency_key,
            actor=actor,
            note=note,
        )
    )
    await session.flush()
    await record(
        session,
        agent=actor,
        kind=ActivityKind.SPEND,
        summary=f"Reserved {amount_minor / 100:.2f} {period.currency}" + (" (simulation)" if not real_money else ""),
        detail={"reservation_id": str(reservation_id), "available_after": bal.available_minor - amount_minor},
        game_id=game_id,
    )
    return Reservation(reservation_id, period.id, amount_minor, not real_money, True)


async def release(
    session: AsyncSession, *, reservation_id: uuid.UUID, amount_minor: int, idempotency_key: str, actor: str
) -> None:
    if await _existing(session, idempotency_key):
        return
    first = (
        await session.execute(
            select(LedgerEntry).where(
                LedgerEntry.reservation_id == reservation_id, LedgerEntry.kind == LedgerEntryKind.RESERVE
            )
        )
    ).scalar_one()
    session.add(
        LedgerEntry(
            period_id=first.period_id,
            reservation_id=reservation_id,
            kind=LedgerEntryKind.RELEASE,
            amount_minor=amount_minor,
            game_id=first.game_id,
            campaign_id=first.campaign_id,
            spend_date=first.spend_date,
            simulated=first.simulated,
            idempotency_key=idempotency_key,
            actor=actor,
        )
    )
    await session.flush()


async def record_observed_spend(
    session: AsyncSession,
    *,
    reservation_id: uuid.UUID,
    cumulative_minor: int,
    idempotency_key: str,
    actor: str,
) -> bool:
    """Record the platform-reported cumulative spend. Returns True if spend now exceeds the hold,
    i.e. the campaign must be paused immediately (delayed reporting overran the reservation)."""
    first = (
        await session.execute(
            select(LedgerEntry).where(
                LedgerEntry.reservation_id == reservation_id, LedgerEntry.kind == LedgerEntryKind.RESERVE
            )
        )
    ).scalar_one()
    stmt = (
        insert(LedgerEntry)
        .values(
            period_id=first.period_id,
            reservation_id=reservation_id,
            kind=LedgerEntryKind.SPEND_OBSERVED.value,
            amount_minor=cumulative_minor,
            game_id=first.game_id,
            campaign_id=first.campaign_id,
            spend_date=first.spend_date,
            simulated=first.simulated,
            idempotency_key=idempotency_key,
            actor=actor,
        )
        .on_conflict_do_nothing(index_elements=["idempotency_key"])
    )
    await session.execute(stmt)
    held = sum(
        e.amount_minor if e.kind == LedgerEntryKind.RESERVE else -e.amount_minor
        for e in (
            await session.execute(
                select(LedgerEntry).where(
                    LedgerEntry.reservation_id == reservation_id,
                    LedgerEntry.kind.in_([LedgerEntryKind.RESERVE, LedgerEntryKind.RELEASE]),
                )
            )
        ).scalars()
    )
    overrun = cumulative_minor > held
    if overrun:
        await record(
            session,
            agent=actor,
            kind=ActivityKind.SPEND,
            severity=Severity.CRITICAL,
            summary="Observed spend exceeds reservation; campaign must be paused",
            detail={"reservation_id": str(reservation_id), "observed": cumulative_minor, "held": held},
            game_id=first.game_id,
        )
    return overrun


async def roll_periods(session: AsyncSession, *, now: datetime | None = None, actor: str = "orchestrator") -> list[str]:
    """Activate scheduled periods, close ended ones and create the next recurring period."""
    now = now or datetime.now(UTC)
    changes: list[str] = []
    periods = (
        (
            await session.execute(
                select(BudgetPeriod).where(BudgetPeriod.status != BudgetPeriodStatus.CLOSED).with_for_update()
            )
        )
        .scalars()
        .all()
    )
    for p in periods:
        if p.status == BudgetPeriodStatus.SCHEDULED and p.starts_at <= now < p.ends_at:
            p.status = BudgetPeriodStatus.ACTIVE
            changes.append(f"activated {p.name}")
        elif p.ends_at <= now:
            p.status = BudgetPeriodStatus.CLOSED
            changes.append(f"closed {p.name}")
            if p.recurring:
                length = p.ends_at - p.starts_at
                starts = p.ends_at
                while starts + length <= now:  # skip windows missed while the system was down
                    starts += length
                successor_exists = (
                    await session.execute(select(BudgetPeriod.id).where(BudgetPeriod.starts_at == starts).limit(1))
                ).first()
                if not successor_exists:
                    session.add(
                        BudgetPeriod(
                            name=f"{p.name.split(' · ')[0]} · {starts:%Y-%m-%d}",
                            currency=p.currency,
                            total_limit_minor=p.total_limit_minor,
                            max_daily_minor=p.max_daily_minor,
                            max_per_game_minor=p.max_per_game_minor,
                            max_active_campaigns=p.max_active_campaigns,
                            max_concurrent_games=p.max_concurrent_games,
                            starts_at=starts,
                            ends_at=starts + length,
                            status=BudgetPeriodStatus.ACTIVE if starts <= now else BudgetPeriodStatus.SCHEDULED,
                            recurring=True,
                            real_spend_enabled=p.real_spend_enabled,
                            pause_rules=p.pause_rules,
                            created_by=actor,
                        )
                    )
                    changes.append(f"created next period starting {starts:%Y-%m-%d}")
    await session.flush()
    return changes


def default_week(now: datetime | None = None) -> tuple[datetime, datetime]:
    now = now or datetime.now(UTC)
    start = now.replace(minute=0, second=0, microsecond=0)
    return start, start + timedelta(days=7)
