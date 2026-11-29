from __future__ import annotations

from typing import Any, TypeVar

from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from factory.core.audit import audit
from factory.core.settings_schema import SETTINGS_MODELS
from factory.db.models import SystemSetting

M = TypeVar("M", bound=BaseModel)


class UnknownSettingKey(KeyError):
    pass


def _model_for(key: str) -> type[BaseModel]:
    try:
        return SETTINGS_MODELS[key]
    except KeyError as exc:
        raise UnknownSettingKey(key) from exc


async def get_setting(session: AsyncSession, model: type[M]) -> M:
    key = next(k for k, v in SETTINGS_MODELS.items() if v is model)
    row = await session.get(SystemSetting, key)
    return model.model_validate(row.value) if row else model()


async def get_setting_by_key(session: AsyncSession, key: str) -> BaseModel:
    model = _model_for(key)
    row = await session.get(SystemSetting, key)
    return model.model_validate(row.value) if row else model()


async def update_setting(
    session: AsyncSession, key: str, patch: dict[str, Any], *, actor: str, ip: str | None = None
) -> BaseModel:
    model = _model_for(key)
    row = await session.get(SystemSetting, key, with_for_update=True)
    before = model.model_validate(row.value) if row else model()
    merged = {**before.model_dump(mode="json"), **patch}
    after = model.model_validate(merged)
    value = after.model_dump(mode="json")
    if row is None:
        session.add(SystemSetting(key=key, value=value, updated_by=actor))
    else:
        row.value = value
        row.updated_by = actor
    await audit(
        session,
        actor=actor,
        action=f"settings.update.{key}",
        target=key,
        before=before.model_dump(mode="json"),
        after=value,
        ip=ip,
    )
    await session.flush()
    return after


async def all_settings(session: AsyncSession) -> dict[str, dict[str, Any]]:
    rows = {r.key: r.value for r in (await session.execute(select(SystemSetting))).scalars()}
    return {k: m.model_validate(rows.get(k, {})).model_dump(mode="json") for k, m in SETTINGS_MODELS.items()}
