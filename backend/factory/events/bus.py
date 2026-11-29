"""Live event fan-out for the dashboard (server-sent events).

Redis pub/sub is used when configured so API, workers and orchestrator (separate processes)
share one stream. Without Redis, events are delivered in-process only (single-process dev).
The database remains the source of truth; the bus is best-effort notification.
"""

from __future__ import annotations

import asyncio
import json
from collections.abc import AsyncIterator
from typing import Any

import structlog

from factory.config import get_settings

log = structlog.get_logger(__name__)
CHANNEL = "factory:events"


class EventBus:
    def __init__(self, redis_url: str | None) -> None:
        self._redis_url = redis_url
        self._redis: Any = None
        self._local_subscribers: set[asyncio.Queue[dict[str, Any]]] = set()

    async def _client(self) -> Any:
        if self._redis is None and self._redis_url:
            import redis.asyncio as aioredis

            self._redis = aioredis.from_url(self._redis_url, decode_responses=True)
        return self._redis

    async def publish(self, event: dict[str, Any]) -> None:
        for q in list(self._local_subscribers):
            if q.qsize() < 1000:
                q.put_nowait(event)
        try:
            client = await self._client()
            if client is not None:
                await client.publish(CHANNEL, json.dumps(event, default=str))
        except Exception as exc:  # bus is best-effort; DB already holds the event
            log.warning("event_bus.publish_failed", error=str(exc))

    async def subscribe(self) -> AsyncIterator[dict[str, Any]]:
        client = None
        try:
            client = await self._client()
        except Exception as exc:
            log.warning("event_bus.redis_unavailable", error=str(exc))
        if client is not None:
            pubsub = client.pubsub()
            await pubsub.subscribe(CHANNEL)
            try:
                async for message in pubsub.listen():
                    if message.get("type") == "message":
                        yield json.loads(message["data"])
            finally:
                await pubsub.unsubscribe(CHANNEL)
                await pubsub.aclose()
        else:
            q: asyncio.Queue[dict[str, Any]] = asyncio.Queue()
            self._local_subscribers.add(q)
            try:
                while True:
                    yield await q.get()
            finally:
                self._local_subscribers.discard(q)

    async def ping(self) -> bool:
        try:
            client = await self._client()
            return bool(client and await client.ping())
        except Exception:
            return False


_bus: EventBus | None = None


def get_bus() -> EventBus:
    global _bus
    if _bus is None:
        _bus = EventBus(get_settings().redis_url)
    return _bus
