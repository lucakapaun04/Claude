"""Worker process: claims tasks, runs agent handlers, heartbeats leases, records outcomes."""

from __future__ import annotations

import asyncio
import os
import signal
import socket
import traceback
import uuid
from datetime import UTC, datetime

import structlog

from factory import agents as _agents  # noqa: F401  (registers handlers)
from factory.agents.base import NeedsApproval, PermanentError, PreconditionNotMet, TaskContext, registry
from factory.config import get_settings
from factory.core.activity import record
from factory.core.settings_schema import EmergencyStop
from factory.core.settings_service import get_setting
from factory.db.models import ActivityKind, Severity
from factory.db.session import get_sessionmaker
from factory.llm.provider import LlmTransientError, LlmUnavailable
from factory.queue import engine
from factory.queue.engine import ClaimedTask
from factory.roblox.opencloud import OwnershipViolation

log = structlog.get_logger(__name__)


class Worker:
    def __init__(self, *, concurrency: int | None = None, worker_id: str | None = None) -> None:
        s = get_settings()
        self.concurrency = concurrency or s.worker_concurrency
        self.lease_seconds = s.task_lease_seconds
        self.worker_id = worker_id or f"{socket.gethostname()}:{os.getpid()}:{uuid.uuid4().hex[:6]}"
        self.sm = get_sessionmaker()
        self._stopping = asyncio.Event()

    def stop(self) -> None:
        self._stopping.set()

    async def _claim(self) -> ClaimedTask | None:
        async with self.sm() as session:
            stop = await get_setting(session, EmergencyStop)
            kinds = None
            if stop.active:
                kinds = registry.safe_kinds()
            # During an emergency stop only explicitly safe task kinds may run.
            claimed = await engine.claim(
                session, worker_id=self.worker_id, lease_seconds=self.lease_seconds, kinds=kinds
            )
            await session.commit()
            return claimed

    async def _heartbeat(self, task_id: uuid.UUID) -> None:
        interval = max(self.lease_seconds // 3, 5)
        while True:
            await asyncio.sleep(interval)
            async with self.sm() as session:
                ok = await engine.heartbeat(session, task_id, self.worker_id, self.lease_seconds)
                await session.commit()
            if not ok:
                log.warning("worker.lease_lost", task_id=str(task_id))
                return

    async def run_one(self, task: ClaimedTask) -> str:
        spec = registry.get(task.kind)
        hb = asyncio.create_task(self._heartbeat(task.id))
        outcome = "failed"
        try:
            if spec is None:
                raise PermanentError(f"No handler registered for task kind '{task.kind}'.")
            if spec.agent != task.agent:
                raise PermanentError(f"Task agent '{task.agent}' does not own kind '{task.kind}'.")
            ctx = TaskContext(task=task, sessionmaker=self.sm, worker_id=self.worker_id)
            result = await spec.handler(ctx)
            async with self.sm() as session:
                await engine.complete(session, task.id, self.worker_id, result)
                await session.commit()
            outcome = "succeeded"
        except PreconditionNotMet as exc:
            async with self.sm() as session:
                await engine.wait(session, task.id, self.worker_id, exc.reason, retry_in_seconds=exc.retry_in_seconds)
                await session.commit()
            outcome = "waiting"
        except LlmUnavailable as exc:
            async with self.sm() as session:
                await engine.wait(session, task.id, self.worker_id, str(exc), retry_in_seconds=900)
                await session.commit()
            outcome = "waiting"
        except NeedsApproval:
            async with self.sm() as session:
                await engine.park_for_approval(session, task.id, self.worker_id)
                await session.commit()
            outcome = "awaiting_approval"
        except (PermanentError, OwnershipViolation) as exc:
            await self._fail(task, f"{type(exc).__name__}: {exc}", retryable=False)
        except (LlmTransientError, Exception) as exc:  # noqa: BLE001 - every failure must be recorded
            retryable = getattr(exc, "retryable", True)
            await self._fail(task, f"{type(exc).__name__}: {exc}\n{traceback.format_exc(limit=8)}", retryable=retryable)
        finally:
            hb.cancel()
        log.info("worker.task_done", task_id=str(task.id), kind=task.kind, outcome=outcome)
        return outcome

    async def _fail(self, task: ClaimedTask, error: str, *, retryable: bool) -> None:
        async with self.sm() as session:
            status = await engine.fail(session, task.id, self.worker_id, error, retryable=retryable)
            await record(
                session,
                agent=task.agent,
                kind=ActivityKind.ERROR,
                severity=Severity.ERROR if status and status.value == "failed" else Severity.WARNING,
                summary=f"Task {'failed' if status and status.value == 'failed' else 'will retry'}: {task.title}",
                detail={"error": error.splitlines()[0][:500], "attempt": task.attempts},
                task_id=task.id,
                game_id=task.game_id,
            )
            await session.commit()

    async def _slot(self) -> None:
        idle = 0.5
        while not self._stopping.is_set():
            try:
                task = await self._claim()
            except Exception as exc:  # database down: back off, keep the process alive
                log.error("worker.claim_failed", error=str(exc))
                await asyncio.sleep(5)
                continue
            if task is None:
                try:
                    await asyncio.wait_for(self._stopping.wait(), timeout=idle)
                except TimeoutError:
                    pass
                idle = min(idle * 1.5, 5.0)
                continue
            idle = 0.5
            await self.run_one(task)

    async def run(self) -> None:
        # Idempotent: ensures default permissions exist even if the worker starts before the API.
        from factory.agents.catalog import seed_permissions

        async with self.sm() as session:
            await seed_permissions(session)
            await session.commit()
        log.info(
            "worker.start",
            worker_id=self.worker_id,
            concurrency=self.concurrency,
            started=datetime.now(UTC).isoformat(),
        )
        loop = asyncio.get_running_loop()
        for sig in (signal.SIGINT, signal.SIGTERM):
            try:
                loop.add_signal_handler(sig, self.stop)
            except NotImplementedError:
                pass
        await asyncio.gather(*(self._slot() for _ in range(self.concurrency)))
        log.info("worker.stopped", worker_id=self.worker_id)

    async def drain(self, max_tasks: int = 100) -> list[str]:
        """Run until the queue has no claimable work (used by tests and `factory run-once`)."""
        outcomes = []
        for _ in range(max_tasks):
            task = await self._claim()
            if task is None:
                break
            outcomes.append(await self.run_one(task))
        return outcomes
