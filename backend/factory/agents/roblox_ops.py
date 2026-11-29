"""Roblox integration agent: verifies credentials and community ownership (no writes)."""

from __future__ import annotations

from datetime import UTC, datetime
from typing import Any

from sqlalchemy import select

from factory.agents.base import PermanentError, PreconditionNotMet, TaskContext, registry
from factory.db.models import ActivityKind, ExperienceSlot, Severity
from factory.roblox.opencloud import OpenCloudError
from factory.roblox.service import RobloxNotConfigured, get_client, get_integration

AGENT = "roblox_ops"


@registry.register(
    "roblox.verify_integration",
    agent=AGENT,
    description="Introspect the Open Cloud key and verify community ownership of every experience slot.",
    safe_during_stop=True,
)
async def verify_integration(ctx: TaskContext) -> dict[str, Any]:
    async with ctx.sessionmaker() as session:
        await ctx.require(session, "roblox.verify")
        try:
            integ = await get_integration(session)
        except RobloxNotConfigured as exc:
            raise PreconditionNotMet(str(exc), retry_in_seconds=900) from exc
        if integ.api_key_secret_id is None:
            return await _verify_via_studio(ctx, session, integ)
        client, integ = await get_client(session)

        result: dict[str, Any] = {"group_id": integ.group_id, "slots": []}
        async with client:
            try:
                info = await client.introspect_key()
                integ.verified_scopes = info.scopes
                result["key"] = {
                    "name": info.name,
                    "enabled": info.enabled,
                    "expires": info.expiration_time,
                    "scope_count": len(info.scopes),
                }
                await ctx.log(session, ActivityKind.API_CALL, "Open Cloud API key introspected", detail=result["key"])
                if info.enabled is False:
                    integ.status, integ.last_error = "error", "API key is disabled"
                    await session.commit()
                    raise PermanentError("API key is disabled in the Creator Dashboard.")
            except OpenCloudError as exc:
                integ.status, integ.last_error = "error", f"introspect failed: {exc.status} {exc.code}"
                await ctx.log(
                    session,
                    ActivityKind.ERROR,
                    f"API key check failed: {exc.code}",
                    severity=Severity.ERROR,
                    detail={"status": exc.status, "message": exc.message},
                )
                await session.commit()
                if exc.retryable:
                    raise
                raise PermanentError(str(exc)) from exc

            slots = (await session.execute(select(ExperienceSlot))).scalars().all()
            for slot in slots:
                try:
                    u = await client.get_universe(slot.universe_id)
                except OpenCloudError as exc:
                    slot.ownership_ok = False
                    result["slots"].append({"universe_id": slot.universe_id, "error": f"{exc.status} {exc.code}"})
                    continue
                slot.owner_type, slot.owner_id = u.owner_type, u.owner_id
                slot.ownership_ok = u.owner_type == "group" and u.owner_id == integ.group_id
                slot.ownership_verified_at = datetime.now(UTC)
                if u.root_place_id and u.root_place_id != slot.root_place_id:
                    slot.ownership_ok = False
                result["slots"].append(
                    {"universe_id": slot.universe_id, "owner": f"{u.owner_type}:{u.owner_id}", "ok": slot.ownership_ok}
                )
                if not slot.ownership_ok:
                    await ctx.log(
                        session,
                        ActivityKind.ERROR,
                        f"Experience {slot.universe_id} is NOT owned by "
                        f"community {integ.group_id}; it will never be published to.",
                        severity=Severity.WARNING,
                        detail={"owner": f"{u.owner_type}:{u.owner_id}"},
                    )

        integ.status = "verified"
        integ.last_error = None
        integ.last_verified_at = datetime.now(UTC)
        await ctx.log(
            session,
            ActivityKind.SYSTEM,
            "Roblox integration verified",
            detail={"slots_ok": sum(1 for s in result["slots"] if s.get("ok"))},
        )
        await session.commit()
        return result


async def _verify_via_studio(ctx: TaskContext, session: Any, integ: Any) -> dict[str, Any]:
    """No API key: confirm Roblox Studio's MCP server is reachable (the owner's own login)."""
    from factory.core.settings_schema import RobloxSettings
    from factory.core.settings_service import get_setting
    from factory.roblox import gateway as gw
    from factory.roblox.studio_mcp import StudioBridge, StudioUnavailable

    settings = await get_setting(session, RobloxSettings)
    try:
        async with StudioBridge(gw.studio_command_override or settings.studio_mcp_command) as studio:
            info = await studio.select_studio()
            ident = await studio.game_identity()
    except StudioUnavailable as exc:
        integ.status, integ.last_error = "studio_unavailable", str(exc)[:500]
        await session.commit()
        raise PreconditionNotMet(f"Roblox Studio MCP not reachable: {exc}", 900) from exc
    integ.status = "verified"
    integ.last_error = None
    integ.last_verified_at = datetime.now(UTC)
    integ.verified_scopes = [{"transport": "studio_mcp", "studio": info.name}]
    await ctx.log(
        session,
        ActivityKind.API_CALL,
        "Roblox access verified through Studio MCP (no API key)",
        detail={"open_place": ident},
    )
    await session.commit()
    return {"transport": "studio_mcp", "open_place": ident}
