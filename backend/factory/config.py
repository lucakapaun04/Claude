"""Process configuration.

Only *infrastructure* settings live here (database URL, master key location, ...).
Owner-facing settings (budgets, Roblox community, autonomy policy) live in the
database so the dashboard can change them at runtime and every change is audited.
"""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic import Field, SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="FACTORY_", env_file=".env", extra="ignore")

    env: str = Field(default="development", description="development | test | production")
    database_url: str = "postgresql+asyncpg://factory:factory@localhost:5432/factory"
    redis_url: str | None = "redis://localhost:6379/0"

    # 32-byte urlsafe-base64 Fernet key. Required to read/write stored secrets.
    master_key: SecretStr | None = None
    master_key_file: Path | None = None

    # Signing key for owner session tokens.
    jwt_secret: SecretStr = SecretStr("dev-only-change-me")
    session_ttl_minutes: int = 60 * 12
    cookie_secure: bool = False

    cors_origins: list[str] = ["http://localhost:3000"]

    # Workspace where generated game repositories live (one git repo per game).
    workspace_dir: Path = Path("../games")
    # Where reference-project snapshots (.rbxlx / exported style JSON) are stored.
    reference_dir: Path = Path("../reference")

    # Worker tuning
    worker_concurrency: int = 4
    task_lease_seconds: int = 120
    orchestrator_tick_seconds: int = 30

    # Optional bootstrap owner (used by `factory bootstrap-owner` when no args are given).
    bootstrap_owner_email: str | None = None
    bootstrap_owner_password: SecretStr | None = None

    def resolved_master_key(self) -> bytes | None:
        if self.master_key is not None:
            return self.master_key.get_secret_value().encode()
        if self.master_key_file and self.master_key_file.exists():
            return self.master_key_file.read_bytes().strip()
        return None


@lru_cache
def get_settings() -> Settings:
    return Settings()
