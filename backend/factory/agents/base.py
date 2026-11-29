"""Agent framework: handlers, context, permission checks and outcome signalling."""

from __future__ import annotations

import uuid
from collections.abc import Awaitable, Callable
from dataclasses import dataclass, field
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from factory.core import activity
from factory.db.models import ActivityKind, AgentPermission, Severity
from factory.queue import engine
from factory.queue.engine import ClaimedTask


class PreconditionNotMet(Exception):
    """Work cannot proceed yet (missing reference project, credentials, ...). Task goes WAITING."""

    def __init__(self, reason: str, retry_in_seconds: int = 300) -> None:
        super().__init__(reason)
        self.reason = reason
        self.retry_in_seconds = retry_in_seconds


class NeedsApproval(Exception):
    def __init__(self, approval_id: uuid.UUID) -> None:
        super().__init__(f"awaiting approval {approval_id}")
        self.approval_id = approval_id


class PermanentError(Exception):
    """Retrying cannot help (validation error, policy violation). Task fails immediately."""


class PermissionDenied(PermanentError):
    pass


@dataclass
class TaskContext:
    task: ClaimedTask
    sessionmaker: async_sessionmaker[AsyncSession]
    worker_id: str
    _permissions: dict[str, AgentPermission] | None = field(default=None, repr=False)

    @property
    def agent(self) -> str:
        return self.task.agent

    async def _load_permissions(self, session: AsyncSession) -> dict[str, AgentPermission]:
        if self._permissions is None:
            rows = (await session.execute(select(AgentPermission).where(AgentPermission.agent == self.agent))).scalars()
            self._permissions = {r.action: r for r in rows}
        return self._permissions

    async def require(self, session: AsyncSession, action: str) -> AgentPermission:
        perms = await self._load_permissions(session)
        perm = perms.get(action)
        if perm is None or not perm.allowed:
            await activity.record(
                session,
                agent=self.agent,
                kind=ActivityKind.ERROR,
                severity=Severity.WARNING,
                summary=f"Permission denied: {self.agent} attempted '{action}'",
                task_id=self.task.id,
            )
            raise PermissionDenied(f"Agent '{self.agent}' is not permitted to perform '{action}'.")
        return perm

    async def log(
        self,
        session: AsyncSession,
        kind: ActivityKind,
        summary: str,
        *,
        reasoning: str | None = None,
        detail: dict[str, Any] | None = None,
        severity: Severity = Severity.INFO,
        game_id: uuid.UUID | None = None,
    ) -> None:
        await activity.record(
            session,
            agent=self.agent,
            kind=kind,
            summary=summary,
            reasoning=reasoning,
            detail=detail,
            severity=severity,
            task_id=self.task.id,
            game_id=game_id or self.task.game_id,
        )

    async def enqueue_child(self, session: AsyncSession, **kwargs: Any) -> uuid.UUID:
        await self.require(session, "queue.enqueue")
        kwargs.setdefault("parent_id", self.task.id)
        kwargs.setdefault("created_by", self.agent)
        task, _ = await engine.enqueue(session, **kwargs)
        return task.id


Handler = Callable[[TaskContext], Awaitable[dict[str, Any] | None]]


@dataclass(frozen=True)
class HandlerSpec:
    kind: str
    agent: str
    handler: Handler
    description: str
    # May run while the emergency stop is active (e.g. pausing campaigns, health checks).
    safe_during_stop: bool = False


class Registry:
    def __init__(self) -> None:
        self._handlers: dict[str, HandlerSpec] = {}

    def register(
        self, kind: str, *, agent: str, description: str, safe_during_stop: bool = False
    ) -> Callable[[Handler], Handler]:
        def deco(fn: Handler) -> Handler:
            if kind in self._handlers:
                raise ValueError(f"duplicate handler for {kind}")
            self._handlers[kind] = HandlerSpec(kind, agent, fn, description, safe_during_stop)
            return fn

        return deco

    def get(self, kind: str) -> HandlerSpec | None:
        return self._handlers.get(kind)

    def all(self) -> list[HandlerSpec]:
        return sorted(self._handlers.values(), key=lambda h: h.kind)

    def safe_kinds(self) -> list[str]:
        return [h.kind for h in self._handlers.values() if h.safe_during_stop]


registry = Registry()
