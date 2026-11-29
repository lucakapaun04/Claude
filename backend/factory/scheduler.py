"""Scheduler process: enqueues one orchestrator tick per interval (idempotent per time bucket).

Running several schedulers is safe: the idempotency key collapses duplicates.
"""

from __future__ import annotations

import asyncio
import signal
from datetime import UTC, datetime

import structlog

from factory.config import get_settings
from factory.db.session import get_sessionmaker
from factory.queue import engine

log = structlog.get_logger(__name__)


async def enqueue_tick(now: datetime | None = None) -> bool:
    now = now or datetime.now(UTC)
    interval = get_settings().orchestrator_tick_seconds
    bucket = int(now.timestamp()) // interval
    async with get_sessionmaker()() as session:
        _, created = await engine.enqueue(
            session,
            kind="orchestrator.tick",
            agent="orchestrator",
            title="Orchestrator tick",
            idempotency_key=f"tick:{interval}:{bucket}",
            priority=200,
            max_attempts=1,
            created_by="scheduler",
        )
        await session.commit()
    return created


async def run_scheduler() -> None:
    stop = asyncio.Event()
    loop = asyncio.get_running_loop()
    for sig in (signal.SIGINT, signal.SIGTERM):
        try:
            loop.add_signal_handler(sig, stop.set)
        except NotImplementedError:
            pass
    interval = get_settings().orchestrator_tick_seconds
    log.info("scheduler.start", interval=interval)
    while not stop.is_set():
        try:
            await enqueue_tick()
        except Exception as exc:
            log.error("scheduler.enqueue_failed", error=str(exc))
        try:
            await asyncio.wait_for(stop.wait(), timeout=interval)
        except TimeoutError:
            pass
