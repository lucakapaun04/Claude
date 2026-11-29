"""Readiness checklist: what the factory needs before each capability can operate."""

from __future__ import annotations

from dataclasses import asdict, dataclass

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from factory.config import get_settings
from factory.core.settings_schema import EmergencyStop, LlmSettings
from factory.core.settings_service import get_setting
from factory.db.models import ExperienceSlot, RobloxIntegration, Secret, User
from factory.ledger.budget import NoActivePeriod, active_period
from factory.style.guard import check_style_reference


@dataclass
class Check:
    id: str
    label: str
    ok: bool
    detail: str
    blocks: list[str]


async def readiness(session: AsyncSession) -> list[Check]:
    checks: list[Check] = []

    owners = (await session.execute(select(func.count()).select_from(User))).scalar_one()
    checks.append(Check("owner", "Owner account", owners > 0, f"{owners} user(s)", ["dashboard"]))

    has_key = get_settings().resolved_master_key() is not None
    checks.append(
        Check(
            "master_key",
            "Secret encryption key",
            has_key,
            "configured" if has_key else "FACTORY_MASTER_KEY missing — credentials cannot be stored",
            ["credentials"],
        )
    )

    integ = (await session.execute(select(RobloxIntegration).limit(1))).scalar_one_or_none()
    checks.append(
        Check(
            "roblox_community",
            "Roblox community (group)",
            integ is not None,
            f"group {integ.group_id}" + (f" · {integ.group_name}" if integ and integ.group_name else "")
            if integ
            else "not configured",
            ["publishing", "analytics", "advertising"],
        )
    )
    checks.append(
        Check(
            "roblox_api_key",
            "Open Cloud API key",
            bool(integ and integ.api_key_secret_id),
            "stored (encrypted)" if integ and integ.api_key_secret_id else "not stored",
            ["publishing", "analytics", "advertising"],
        )
    )
    checks.append(
        Check(
            "roblox_verified",
            "Open Cloud key verified",
            bool(integ and integ.status == "verified"),
            (integ.last_error or integ.status) if integ else "—",
            ["publishing", "analytics", "advertising"],
        )
    )
    slots_ok = (
        await session.execute(select(func.count()).select_from(ExperienceSlot).where(ExperienceSlot.ownership_ok))
    ).scalar_one()
    checks.append(
        Check(
            "experience_slots",
            "Community-owned experience slots",
            slots_ok > 0,
            f"{slots_ok} verified slot(s)",
            ["publishing"],
        )
    )

    guard = await check_style_reference(session)
    checks.append(
        Check(
            "style_reference",
            "Style reference project",
            guard.ok,
            guard.reference_name + (" — " + "; ".join(guard.reasons) if guard.reasons else "")
            if guard.reference_name
            else "; ".join(guard.reasons),
            ["development", "assets"],
        )
    )

    llm = await get_setting(session, LlmSettings)
    llm_ok = llm.provider != "none" and bool(
        llm.api_key_secret
        and (await session.execute(select(Secret.id).where(Secret.name == llm.api_key_secret))).first()
    )
    checks.append(
        Check(
            "llm",
            "AI provider",
            llm_ok,
            f"{llm.provider} · {llm.model}" if llm_ok else "API key not stored",
            ["research", "development"],
        )
    )

    try:
        period = await active_period(session)
        checks.append(
            Check(
                "budget",
                "Active budget period",
                True,
                f"{period.name}: {period.total_limit_minor / 100:.2f} {period.currency}"
                + (" · real spend ON" if period.real_spend_enabled else " · simulation"),
                ["advertising"],
            )
        )
    except NoActivePeriod:
        checks.append(Check("budget", "Active budget period", False, "no active period", ["advertising"]))

    stop = await get_setting(session, EmergencyStop)
    checks.append(
        Check(
            "emergency_stop",
            "Emergency stop released",
            not stop.active,
            f"ACTIVE: {stop.reason}" if stop.active else "released",
            ["everything"],
        )
    )
    return checks


def as_dicts(checks: list[Check]) -> list[dict]:
    return [asdict(c) for c in checks]
