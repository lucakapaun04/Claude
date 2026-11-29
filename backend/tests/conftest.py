from __future__ import annotations

import os
import tempfile
from pathlib import Path

# Configure the process *before* factory modules read settings.
_TMP = Path(tempfile.mkdtemp(prefix="factory-test-"))
os.environ.setdefault("FACTORY_DATABASE_URL", "postgresql+asyncpg://factory:factory@localhost:5432/factory_test")
os.environ["FACTORY_ENV"] = "test"
os.environ["FACTORY_REDIS_URL"] = ""
os.environ["FACTORY_MASTER_KEY"] = "q2b9H4m1kYw0R3t5Zp7Lx8Vn6Jc2Fd0Ae4Gs1Hu9Ik8="
os.environ["FACTORY_JWT_SECRET"] = "test-jwt-secret-test-jwt-secret-0123"
os.environ["FACTORY_REFERENCE_DIR"] = str(_TMP / "reference")
os.environ["FACTORY_WORKSPACE_DIR"] = str(_TMP / "games")

import pytest  # noqa: E402
from sqlalchemy import text  # noqa: E402

from factory.config import get_settings  # noqa: E402
from factory.db.session import get_engine, get_sessionmaker  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
async def _schema():
    from alembic import command
    from alembic.config import Config

    get_settings.cache_clear()
    s = get_settings()
    s.reference_dir.mkdir(parents=True, exist_ok=True)
    engine = get_engine()
    async with engine.begin() as conn:
        await conn.execute(text("DROP SCHEMA public CASCADE"))
        await conn.execute(text("CREATE SCHEMA public"))
    cfg = Config(str(Path(__file__).resolve().parent.parent / "alembic.ini"))
    cfg.attributes["url"] = s.database_url

    import asyncio

    await asyncio.to_thread(command.upgrade, cfg, "head")
    yield


@pytest.fixture(autouse=True)
async def _clean(_schema):
    engine = get_engine()
    async with engine.begin() as conn:
        tables = (
            (
                await conn.execute(
                    text("SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename <> 'alembic_version'")
                )
            )
            .scalars()
            .all()
        )
        await conn.execute(text("TRUNCATE " + ", ".join(f'"{t}"' for t in tables) + " RESTART IDENTITY CASCADE"))
    from factory.agents.catalog import seed_permissions
    from factory.core.settings_service import update_setting

    async with get_sessionmaker()() as session:
        await seed_permissions(session)
        # Tests must never start a real Claude CLI (it would use the developer's quota).
        await update_setting(session, "llm", {"cli_path": "claude-cli-disabled-in-tests"}, actor="tests")
        await session.commit()
    yield


@pytest.fixture
def sm():
    return get_sessionmaker()


@pytest.fixture
def reference_dir() -> Path:
    return get_settings().reference_dir
