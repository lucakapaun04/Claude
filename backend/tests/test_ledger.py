from __future__ import annotations

import asyncio
import uuid
from datetime import UTC, date, datetime, timedelta

import pytest

from factory.core.settings_service import update_setting
from factory.db.models import BudgetPeriod, BudgetPeriodStatus, Game
from factory.ledger import budget


async def _period(sm, total=10_000, daily=None, per_game=None, real=False, start=None, days=7, recurring=True):
    start = start or datetime.now(UTC) - timedelta(minutes=1)
    async with sm() as s:
        p = BudgetPeriod(
            name="Weekly budget",
            total_limit_minor=total,
            max_daily_minor=daily,
            max_per_game_minor=per_game,
            starts_at=start,
            ends_at=start + timedelta(days=days),
            status=BudgetPeriodStatus.ACTIVE,
            real_spend_enabled=real,
            recurring=recurring,
            created_by="owner@test",
        )
        s.add(p)
        await s.commit()
        return p


async def _game(sm, slug="g1"):
    async with sm() as s:
        g = Game(slug=slug, name=slug, genre="simulator")
        s.add(g)
        await s.commit()
        return g.id


async def _reserve(sm, amount, key, **kw):
    async with sm() as s:
        r = await budget.reserve(s, amount_minor=amount, idempotency_key=key, actor="advertiser", **kw)
        await s.commit()
        return r


async def test_no_period_means_no_spending(sm):
    with pytest.raises(budget.NoActivePeriod):
        await _reserve(sm, 100, "a")


async def test_total_limit_and_idempotent_replay(sm):
    await _period(sm, total=10_000)
    r1 = await _reserve(sm, 6_000, "camp-1")
    r2 = await _reserve(sm, 6_000, "camp-1")  # network retry of the same action
    assert r1.reservation_id == r2.reservation_id and r1.created and not r2.created
    with pytest.raises(budget.LimitExceeded) as exc:
        await _reserve(sm, 5_000, "camp-2")
    assert exc.value.limit == "total" and exc.value.available == 4_000
    await _reserve(sm, 4_000, "camp-3")


async def test_concurrent_reservations_never_overspend(sm):
    await _period(sm, total=10_000)
    results = await asyncio.gather(*(_reserve(sm, 1_000, f"k{i}") for i in range(25)), return_exceptions=True)
    ok = [r for r in results if isinstance(r, budget.Reservation)]
    refused = [r for r in results if isinstance(r, budget.LimitExceeded)]
    assert len(ok) == 10 and len(refused) == 15
    async with sm() as s:
        bal = await budget.balance(s, await budget.active_period(s))
    assert bal.exposure_minor == 10_000 and bal.available_minor == 0


async def test_per_game_and_daily_limits(sm):
    await _period(sm, total=10_000, daily=3_000, per_game=5_000)
    g1, g2 = await _game(sm, "g1"), await _game(sm, "g2")
    today = date.today()
    await _reserve(sm, 3_000, "a", game_id=g1, spend_date=today)
    with pytest.raises(budget.LimitExceeded) as e:
        await _reserve(sm, 100, "b", game_id=g2, spend_date=today)
    assert e.value.limit == "daily"
    await _reserve(sm, 2_000, "c", game_id=g1, spend_date=today + timedelta(days=1))
    with pytest.raises(budget.LimitExceeded) as e:
        await _reserve(sm, 100, "d", game_id=g1, spend_date=today + timedelta(days=2))
    assert e.value.limit == "per_game"


async def test_emergency_stop_and_real_spend_switch(sm):
    await _period(sm, real=False)
    with pytest.raises(budget.RealSpendDisabled):
        await _reserve(sm, 100, "real", real_money=True)
    sim = await _reserve(sm, 100, "sim")
    assert sim.simulated
    async with sm() as s:
        await update_setting(s, "emergency_stop", {"active": True, "reason": "test"}, actor="owner")
        await s.commit()
    with pytest.raises(budget.EmergencyStopActive):
        await _reserve(sm, 100, "after-stop")


async def test_observed_spend_overrun_and_release(sm):
    await _period(sm, total=10_000)
    r = await _reserve(sm, 2_000, "camp")
    async with sm() as s:
        assert not await budget.record_observed_spend(
            s, reservation_id=r.reservation_id, cumulative_minor=1_500, idempotency_key="obs1", actor="advertiser"
        )
        # delayed platform reporting: actual spend overtook the hold
        assert await budget.record_observed_spend(
            s, reservation_id=r.reservation_id, cumulative_minor=2_300, idempotency_key="obs2", actor="advertiser"
        )
        await s.commit()
        bal = await budget.balance(s, await budget.active_period(s))
        assert bal.exposure_minor == 2_300  # observed spend counts even above the hold
        await budget.release(s, reservation_id=r.reservation_id, amount_minor=500, idempotency_key="rel", actor="a")
        await s.commit()
        bal = await budget.balance(s, await budget.active_period(s))
        assert bal.exposure_minor == 2_300  # release cannot hide spend that already happened


async def test_weekly_rollover_creates_next_period(sm):
    start = datetime.now(UTC) - timedelta(days=8)
    await _period(sm, start=start, days=7)
    async with sm() as s:
        changes = await budget.roll_periods(s)
        await s.commit()
        active = await budget.active_period(s)
    assert any("closed" in c for c in changes) and any("created" in c for c in changes)
    assert active.total_limit_minor == 10_000
    assert active.starts_at == start + timedelta(days=7)


async def test_unknown_reservation_cannot_record_spend(sm):
    await _period(sm)
    async with sm() as s:
        with pytest.raises(Exception):
            await budget.record_observed_spend(
                s, reservation_id=uuid.uuid4(), cumulative_minor=1, idempotency_key="x", actor="a"
            )
