"""Activity feed writer. Events are persisted in the caller's transaction and broadcast on commit."""

from __future__ import annotations

import asyncio
import uuid
from typing import Any

from sqlalchemy import event
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import Session

from factory.db.models import ActivityEvent, ActivityKind, Severity
from factory.events.bus import get_bus
from factory.security.redaction import scrub, scrub_text

_PENDING_KEY = "factory_pending_events"


async def record(
    session: AsyncSession,
    *,
    agent: str,
    kind: ActivityKind,
    summary: str,
    reasoning: str | None = None,
    detail: dict[str, Any] | None = None,
    severity: Severity = Severity.INFO,
    task_id: uuid.UUID | None = None,
    game_id: uuid.UUID | None = None,
) -> ActivityEvent:
    ev = ActivityEvent(
        agent=agent,
        kind=kind,
        severity=severity,
        summary=scrub_text(summary)[:500],
        reasoning=scrub_text(reasoning) if reasoning else None,
        detail=scrub(detail or {}),
        task_id=task_id,
        game_id=game_id,
    )
    session.add(ev)
    await session.flush()
    session.sync_session.info.setdefault(_PENDING_KEY, []).append(
        {
            "type": "activity",
            "id": ev.id,
            "agent": agent,
            "kind": kind.value,
            "severity": severity.value,
            "summary": ev.summary,
            "task_id": str(task_id) if task_id else None,
            "game_id": str(game_id) if game_id else None,
        }
    )
    return ev


def queue_broadcast(session: AsyncSession, payload: dict[str, Any]) -> None:
    """Broadcast an arbitrary event (e.g. task status change) once the transaction commits."""
    session.sync_session.info.setdefault(_PENDING_KEY, []).append(payload)


@event.listens_for(Session, "after_commit")
def _after_commit(sync_session: Session) -> None:
    pending = sync_session.info.pop(_PENDING_KEY, None)
    if not pending:
        return
    try:
        loop = asyncio.get_running_loop()
    except RuntimeError:
        return
    bus = get_bus()
    for payload in pending:
        loop.create_task(bus.publish(payload))


@event.listens_for(Session, "after_rollback")
def _after_rollback(sync_session: Session) -> None:
    sync_session.info.pop(_PENDING_KEY, None)
