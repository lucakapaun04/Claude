from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from factory import agents as _agents  # noqa: F401  (handler registry for /api/agents)
from factory.agents.catalog import seed_permissions
from factory.api.routers import auth, budget, config, references, system
from factory.config import get_settings
from factory.db.session import dispose_engine, session_scope
from factory.logging_setup import configure_logging


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    s = get_settings()
    configure_logging(json_logs=s.env == "production")
    async with session_scope() as session:
        await seed_permissions(session)
    yield
    await dispose_engine()


def create_app() -> FastAPI:
    s = get_settings()
    app = FastAPI(
        title="Roblox Game Factory",
        version="0.1.0",
        lifespan=lifespan,
        docs_url="/api/docs" if s.env != "production" else None,
        openapi_url="/api/openapi.json",
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=s.cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
        allow_headers=["content-type", "x-factory-csrf"],
    )
    for r in (auth.router, system.router, budget.router, config.router, references.router):
        app.include_router(r)
    return app


app = create_app()
