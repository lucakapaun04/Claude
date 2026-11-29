"""Durable, Postgres-backed task queue.

Why not Temporal (yet): the factory runs on one owner machine/server, and the budget ledger,
approvals and tasks must change atomically in one database. A Postgres queue with
`FOR UPDATE SKIP LOCKED`, leases, fencing and idempotency keys gives durable, resumable,
exactly-once-*effect* execution (with idempotent handlers) without another cluster. The
`TaskQueue` surface is small so it can be swapped for Temporal later.

Semantics
* At-least-once delivery. A worker holds a lease; if it dies, the lease expires and the task
  is retried. Completion is fenced by (lease_owner, status=running) so a stale worker cannot
  overwrite the result of a newer attempt.
* `idempotency_key` deduplicates enqueues (e.g. the orchestrator tick for a time bucket).
* Dependencies: a task is claimable only when every dependency SUCCEEDED; if one fails or is
  cancelled the dependent task is cancelled.
* WAITING: a precondition is unmet (reference project not open, credentials missing). The
  attempt is not counted; the task is re-checked after `run_after`.
"""

from __future__ import annotations

import uuid
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

from sqlalchemy import select, text, update
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from factory.core.activity import queue_broadcast
from factory.db.models import TERMINAL_TASK_STATUSES, Task, TaskDependency, TaskStatus


def _now() -> datetime:
    return datetime.now(UTC)


@dataclass(frozen=True)
class ClaimedTask:
    id: uuid.UUID
    kind: str
    agent: str
    payload: dict[str, Any]
    attempts: int
    max_attempts: int
    game_id: uuid.UUID | None
    workflow_id: uuid.UUID | None
    title: str


def backoff_seconds(attempts: int) -> int:
    return int(min(10 * (2 ** max(attempts - 1, 0)), 3600))


async def enqueue(
    session: AsyncSession,
    *,
    kind: str,
    agent: str,
    title: str,
    payload: dict[str, Any] | None = None,
    priority: int = 100,
    idempotency_key: str | None = None,
    depends_on: Sequence[uuid.UUID] = (),
    run_after: datetime | None = None,
    game_id: uuid.UUID | None = None,
    workflow_id: uuid.UUID | None = None,
    parent_id: uuid.UUID | None = None,
    max_attempts: int = 5,
    created_by: str = "system",
) -> tuple[Task, bool]:
    """Insert a task. Returns (task, created). Duplicate idempotency keys return the existing task."""
    task_id = uuid.uuid4()
    values: dict[str, Any] = dict(
        id=task_id,
        kind=kind,
        agent=agent,
        title=title[:300],
        payload=payload or {},
        priority=priority,
        idempotency_key=idempotency_key,
        run_after=run_after or _now(),
        game_id=game_id,
        workflow_id=workflow_id,
        parent_id=parent_id,
        max_attempts=max_attempts,
        created_by=created_by,
        status=TaskStatus.PENDING.value,
        attempts=0,
    )
    stmt = insert(Task).values(**values)
    if idempotency_key is not None:
        stmt = stmt.on_conflict_do_nothing(index_elements=["idempotency_key"])
    inserted = (await session.execute(stmt.returning(Task.id))).scalar_one_or_none()
    if inserted is None:
        existing = (await session.execute(select(Task).where(Task.idempotency_key == idempotency_key))).scalar_one()
        return existing, False
    for dep in depends_on:
        session.add(TaskDependency(task_id=task_id, depends_on_id=dep))
    await session.flush()
    task = await session.get(Task, task_id)
    assert task is not None
    queue_broadcast(session, {"type": "task", "id": str(task_id), "status": "pending", "kind": kind})
    return task, True


_CLAIM_SQL = text(
    """
    WITH candidate AS (
        SELECT t.id FROM tasks t
        WHERE t.status IN ('pending', 'waiting')
          AND t.run_after <= now()
          AND (CAST(:agents AS text[]) IS NULL OR t.agent = ANY(CAST(:agents AS text[])))
          AND (CAST(:kinds AS text[]) IS NULL OR t.kind = ANY(CAST(:kinds AS text[])))
          AND NOT EXISTS (
              SELECT 1 FROM task_dependencies d JOIN tasks dt ON dt.id = d.depends_on_id
              WHERE d.task_id = t.id AND dt.status <> 'succeeded'
          )
        ORDER BY t.priority DESC, t.run_after, t.created_at
        FOR UPDATE OF t SKIP LOCKED
        LIMIT 1
    )
    UPDATE tasks SET
        status = 'running',
        lease_owner = :worker,
        lease_expires_at = now() + make_interval(secs => :lease),
        attempts = tasks.attempts + 1,
        started_at = COALESCE(tasks.started_at, now()),
        waiting_reason = NULL,
        updated_at = now()
    FROM candidate WHERE tasks.id = candidate.id
    RETURNING tasks.id, tasks.kind, tasks.agent, tasks.payload, tasks.attempts, tasks.max_attempts,
              tasks.game_id, tasks.workflow_id, tasks.title
    """
)


async def claim(
    session: AsyncSession,
    *,
    worker_id: str,
    lease_seconds: int,
    agents: Sequence[str] | None = None,
    kinds: Sequence[str] | None = None,
) -> ClaimedTask | None:
    row = (
        await session.execute(
            _CLAIM_SQL,
            {
                "worker": worker_id,
                "lease": lease_seconds,
                "agents": list(agents) if agents else None,
                "kinds": list(kinds) if kinds is not None else None,
            },
        )
    ).first()
    if row is None:
        return None
    queue_broadcast(session, {"type": "task", "id": str(row.id), "status": "running", "kind": row.kind})
    return ClaimedTask(
        id=row.id,
        kind=row.kind,
        agent=row.agent,
        payload=row.payload or {},
        attempts=row.attempts,
        max_attempts=row.max_attempts,
        game_id=row.game_id,
        workflow_id=row.workflow_id,
        title=row.title,
    )


def _fenced(task_id: uuid.UUID, worker_id: str):  # type: ignore[no-untyped-def]
    return (
        update(Task)
        .where(Task.id == task_id, Task.lease_owner == worker_id, Task.status == TaskStatus.RUNNING)
        .execution_options(synchronize_session=False)
    )


async def heartbeat(session: AsyncSession, task_id: uuid.UUID, worker_id: str, lease_seconds: int) -> bool:
    res = await session.execute(
        _fenced(task_id, worker_id).values(lease_expires_at=_now() + timedelta(seconds=lease_seconds))
    )
    return res.rowcount == 1  # type: ignore[attr-defined]


async def complete(session: AsyncSession, task_id: uuid.UUID, worker_id: str, result: dict[str, Any] | None) -> bool:
    res = await session.execute(
        _fenced(task_id, worker_id).values(
            status=TaskStatus.SUCCEEDED,
            result=result or {},
            error=None,
            finished_at=_now(),
            lease_owner=None,
            lease_expires_at=None,
        )
    )
    ok = res.rowcount == 1  # type: ignore[attr-defined]
    if ok:
        queue_broadcast(session, {"type": "task", "id": str(task_id), "status": "succeeded"})
    return ok


async def fail(
    session: AsyncSession, task_id: uuid.UUID, worker_id: str, error: str, *, retryable: bool = True
) -> TaskStatus | None:
    task = await session.get(Task, task_id, with_for_update=True)
    if task is None or task.lease_owner != worker_id or task.status != TaskStatus.RUNNING:
        return None
    task.error = error[:8000]
    task.lease_owner = None
    task.lease_expires_at = None
    if retryable and task.attempts < task.max_attempts:
        task.status = TaskStatus.PENDING
        task.run_after = _now() + timedelta(seconds=backoff_seconds(task.attempts))
    else:
        task.status = TaskStatus.FAILED
        task.finished_at = _now()
    queue_broadcast(session, {"type": "task", "id": str(task_id), "status": task.status.value})
    return task.status


async def wait(
    session: AsyncSession, task_id: uuid.UUID, worker_id: str, reason: str, *, retry_in_seconds: int = 300
) -> bool:
    res = await session.execute(
        _fenced(task_id, worker_id).values(
            status=TaskStatus.WAITING,
            waiting_reason=reason[:2000],
            attempts=Task.attempts - 1,  # a precondition wait is not a failed attempt
            run_after=_now() + timedelta(seconds=retry_in_seconds),
            lease_owner=None,
            lease_expires_at=None,
        )
    )
    ok = res.rowcount == 1  # type: ignore[attr-defined]
    if ok:
        queue_broadcast(session, {"type": "task", "id": str(task_id), "status": "waiting"})
    return ok


async def park_for_approval(session: AsyncSession, task_id: uuid.UUID, worker_id: str) -> bool:
    res = await session.execute(
        _fenced(task_id, worker_id).values(
            status=TaskStatus.AWAITING_APPROVAL,
            attempts=Task.attempts - 1,
            lease_owner=None,
            lease_expires_at=None,
        )
    )
    return res.rowcount == 1  # type: ignore[attr-defined]


async def resume_after_approval(session: AsyncSession, task_id: uuid.UUID) -> bool:
    res = await session.execute(
        update(Task)
        .where(Task.id == task_id, Task.status == TaskStatus.AWAITING_APPROVAL)
        .values(status=TaskStatus.PENDING, run_after=_now())
    )
    return res.rowcount == 1  # type: ignore[attr-defined]


async def cancel(session: AsyncSession, task_id: uuid.UUID, reason: str) -> bool:
    res = await session.execute(
        update(Task)
        .where(Task.id == task_id, Task.status.notin_([s.value for s in TERMINAL_TASK_STATUSES]))
        .values(
            status=TaskStatus.CANCELLED,
            error=reason,
            finished_at=_now(),
            lease_owner=None,
            lease_expires_at=None,
        )
    )
    ok = res.rowcount == 1  # type: ignore[attr-defined]
    if ok:
        queue_broadcast(session, {"type": "task", "id": str(task_id), "status": "cancelled"})
    return ok


async def retry(session: AsyncSession, task_id: uuid.UUID) -> bool:
    """Owner-initiated retry of a FAILED/CANCELLED task (resets the attempt budget)."""
    res = await session.execute(
        update(Task)
        .where(Task.id == task_id, Task.status.in_([TaskStatus.FAILED, TaskStatus.CANCELLED]))
        .values(status=TaskStatus.PENDING, attempts=0, run_after=_now(), finished_at=None)
    )
    return res.rowcount == 1  # type: ignore[attr-defined]


@dataclass
class MaintenanceReport:
    leases_recovered: int = 0
    leases_exhausted: int = 0
    cancelled_by_dependency: int = 0


async def maintenance(session: AsyncSession) -> MaintenanceReport:
    """Recover crashed workers' tasks and propagate dependency failures. Safe to run concurrently."""
    report = MaintenanceReport()
    recovered = await session.execute(
        text(
            """
            UPDATE tasks SET status = 'pending', lease_owner = NULL, lease_expires_at = NULL,
                   run_after = now(), error = 'lease expired (worker lost)', updated_at = now()
            WHERE status = 'running' AND lease_expires_at < now() AND attempts < max_attempts
            """
        )
    )
    report.leases_recovered = recovered.rowcount  # type: ignore[attr-defined]
    exhausted = await session.execute(
        text(
            """
            UPDATE tasks SET status = 'failed', lease_owner = NULL, lease_expires_at = NULL,
                   finished_at = now(), error = 'lease expired on final attempt', updated_at = now()
            WHERE status = 'running' AND lease_expires_at < now() AND attempts >= max_attempts
            """
        )
    )
    report.leases_exhausted = exhausted.rowcount  # type: ignore[attr-defined]
    cancelled = await session.execute(
        text(
            """
            UPDATE tasks t SET status = 'cancelled', finished_at = now(), updated_at = now(),
                   error = 'dependency failed or was cancelled'
            WHERE t.status IN ('pending', 'waiting') AND EXISTS (
                SELECT 1 FROM task_dependencies d JOIN tasks dt ON dt.id = d.depends_on_id
                WHERE d.task_id = t.id AND dt.status IN ('failed', 'cancelled'))
            """
        )
    )
    report.cancelled_by_dependency = cancelled.rowcount  # type: ignore[attr-defined]
    return report
