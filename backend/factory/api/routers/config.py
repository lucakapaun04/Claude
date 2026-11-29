"""Settings, credentials, permissions, Roblox integration, AI provider and approvals."""

from __future__ import annotations

import uuid
from datetime import UTC, datetime
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field, ValidationError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from factory.agents.catalog import AGENT_BY_NAME
from factory.api.deps import client_ip, current_user, db_session, owner_user
from factory.api.serializers import approval_out, slot_out
from factory.core.activity import record
from factory.core.audit import audit
from factory.core.settings_schema import LlmSettings
from factory.core.settings_service import UnknownSettingKey, all_settings, get_setting, update_setting
from factory.db.models import (
    ActivityKind,
    AgentPermission,
    Approval,
    ApprovalStatus,
    ExperienceSlot,
    RobloxIntegration,
    Secret,
    SecretKind,
    User,
)
from factory.llm.provider import LlmRefused, LlmTransientError, LlmUnavailable
from factory.queue import engine
from factory.security import crypto
from factory.security.secrets_store import delete_secret, describe, put_secret

router = APIRouter(prefix="/api", tags=["config"])


# ------------------------------------------------------------------------------ settings


@router.get("/settings")
async def get_settings_all(_: User = Depends(current_user), session: AsyncSession = Depends(db_session)) -> dict:
    return await all_settings(session)


@router.patch("/settings/{key}")
async def patch_setting(
    key: str,
    patch: dict[str, Any],
    request: Request,
    user: User = Depends(owner_user),
    session: AsyncSession = Depends(db_session),
) -> dict:
    if key == "emergency_stop":
        raise HTTPException(400, "use POST /api/emergency-stop")
    try:
        value = await update_setting(session, key, patch, actor=user.email, ip=client_ip(request))
    except UnknownSettingKey as exc:
        raise HTTPException(404, f"unknown setting {key}") from exc
    except ValidationError as exc:
        raise HTTPException(422, exc.errors(include_url=False, include_context=False)) from exc
    return value.model_dump(mode="json")


# ------------------------------------------------------------------------------ secrets


class SecretBody(BaseModel):
    value: str = Field(min_length=8, max_length=10_000)


def _require_master_key() -> None:
    try:
        crypto.encrypt("probe")
    except crypto.MasterKeyMissing as exc:
        raise HTTPException(503, str(exc)) from exc


@router.get("/secrets")
async def list_secrets(_: User = Depends(owner_user), session: AsyncSession = Depends(db_session)) -> list[dict]:
    return [describe(s) for s in (await session.execute(select(Secret).order_by(Secret.name))).scalars()]


# ------------------------------------------------------------------------------ permissions


class PermissionPatch(BaseModel):
    agent: str
    action: str = Field(min_length=1, max_length=80)
    allowed: bool
    requires_approval: bool = False


@router.get("/permissions")
async def list_permissions(_: User = Depends(current_user), session: AsyncSession = Depends(db_session)) -> list[dict]:
    rows = (
        await session.execute(select(AgentPermission).order_by(AgentPermission.agent, AgentPermission.action))
    ).scalars()
    return [
        {"agent": r.agent, "action": r.action, "allowed": r.allowed, "requires_approval": r.requires_approval}
        for r in rows
    ]


@router.put("/permissions")
async def set_permission(
    body: PermissionPatch,
    request: Request,
    user: User = Depends(owner_user),
    session: AsyncSession = Depends(db_session),
) -> dict:
    if body.agent not in AGENT_BY_NAME:
        raise HTTPException(404, "unknown agent")
    row = await session.get(AgentPermission, (body.agent, body.action), with_for_update=True)
    before = None if row is None else {"allowed": row.allowed, "requires_approval": row.requires_approval}
    if row is None:
        row = AgentPermission(agent=body.agent, action=body.action)
        session.add(row)
    row.allowed, row.requires_approval = body.allowed, body.requires_approval
    await audit(
        session,
        actor=user.email,
        action="permissions.update",
        target=f"{body.agent}:{body.action}",
        before=before,
        after=body.model_dump(),
        ip=client_ip(request),
    )
    await record(
        session,
        agent="owner",
        kind=ActivityKind.SYSTEM,
        summary=f"Permission {body.agent}:{body.action} → {'allowed' if body.allowed else 'denied'}",
    )
    return body.model_dump()


# ------------------------------------------------------------------------------ Roblox


class CommunityBody(BaseModel):
    group_id: int = Field(gt=0)
    group_name: str | None = Field(default=None, max_length=200)


class SlotBody(BaseModel):
    universe_id: int = Field(gt=0)
    root_place_id: int = Field(gt=0)
    label: str | None = Field(default=None, max_length=200)
    environment: str = Field(default="production", pattern="^(production|testing)$")


@router.get("/roblox")
async def get_roblox(_: User = Depends(current_user), session: AsyncSession = Depends(db_session)) -> dict:
    integ = (await session.execute(select(RobloxIntegration).limit(1))).scalar_one_or_none()
    slots = (await session.execute(select(ExperienceSlot).order_by(ExperienceSlot.created_at))).scalars()
    key = await session.get(Secret, integ.api_key_secret_id) if integ and integ.api_key_secret_id else None
    return {
        "community": None
        if integ is None
        else {
            "group_id": integ.group_id,
            "group_name": integ.group_name,
            "status": integ.status,
            "last_verified_at": integ.last_verified_at.isoformat() if integ.last_verified_at else None,
            "last_error": integ.last_error,
            "scopes": integ.verified_scopes,
        },
        "api_key": describe(key) if key else None,
        "slots": [slot_out(s) for s in slots],
    }


@router.put("/roblox/community")
async def set_community(
    body: CommunityBody, request: Request, user: User = Depends(owner_user), session: AsyncSession = Depends(db_session)
) -> dict:
    integ = (await session.execute(select(RobloxIntegration).limit(1).with_for_update())).scalar_one_or_none()
    before = None
    if integ is None:
        integ = RobloxIntegration(group_id=body.group_id, group_name=body.group_name)
        session.add(integ)
    else:
        before = {"group_id": integ.group_id, "group_name": integ.group_name}
        if integ.group_id != body.group_id:
            # Changing the community invalidates every ownership verification.
            integ.status = "unverified"
            for slot in (await session.execute(select(ExperienceSlot))).scalars():
                slot.ownership_ok = False
        integ.group_id, integ.group_name = body.group_id, body.group_name
    await audit(
        session,
        actor=user.email,
        action="roblox.community_set",
        before=before,
        after=body.model_dump(),
        ip=client_ip(request),
    )
    return {"ok": True}


@router.put("/roblox/api-key")
async def set_roblox_key(
    body: SecretBody, request: Request, user: User = Depends(owner_user), session: AsyncSession = Depends(db_session)
) -> dict:
    _require_master_key()
    integ = (await session.execute(select(RobloxIntegration).limit(1).with_for_update())).scalar_one_or_none()
    if integ is None:
        raise HTTPException(409, "configure the community (group id) first")
    secret = await put_secret(session, name="roblox_open_cloud_key", kind=SecretKind.ROBLOX_API_KEY, value=body.value)
    integ.api_key_secret_id = secret.id
    integ.status = "unverified"
    await audit(
        session,
        actor=user.email,
        action="credentials.roblox_key_set",
        target=secret.name,
        after={"fingerprint": secret.fingerprint},
        ip=client_ip(request),
    )
    task, _ = await engine.enqueue(
        session,
        kind="roblox.verify_integration",
        agent="roblox_ops",
        title="Verify new Roblox API key",
        priority=150,
        created_by=user.email,
    )
    return {"secret": describe(secret), "verify_task_id": str(task.id)}


@router.post("/roblox/verify")
async def verify_roblox(user: User = Depends(owner_user), session: AsyncSession = Depends(db_session)) -> dict:
    task, _ = await engine.enqueue(
        session,
        kind="roblox.verify_integration",
        agent="roblox_ops",
        title="Verify Roblox integration (manual)",
        priority=150,
        created_by=user.email,
    )
    return {"task_id": str(task.id)}


@router.post("/roblox/slots")
async def add_slot(
    body: SlotBody, request: Request, user: User = Depends(owner_user), session: AsyncSession = Depends(db_session)
) -> dict:
    exists = (
        await session.execute(select(ExperienceSlot).where(ExperienceSlot.universe_id == body.universe_id))
    ).first()
    if exists:
        raise HTTPException(409, "slot already registered")
    slot = ExperienceSlot(**body.model_dump())
    session.add(slot)
    await session.flush()
    await audit(
        session,
        actor=user.email,
        action="roblox.slot_added",
        target=str(body.universe_id),
        after=body.model_dump(),
        ip=client_ip(request),
    )
    await engine.enqueue(
        session,
        kind="roblox.verify_integration",
        agent="roblox_ops",
        title=f"Verify ownership of universe {body.universe_id}",
        priority=150,
        created_by=user.email,
    )
    return slot_out(slot)


@router.delete("/roblox/slots/{slot_id}")
async def remove_slot(
    slot_id: uuid.UUID, request: Request, user: User = Depends(owner_user), session: AsyncSession = Depends(db_session)
) -> dict:
    slot = await session.get(ExperienceSlot, slot_id)
    if slot is None:
        raise HTTPException(404, "slot not found")
    if slot.game_id is not None:
        raise HTTPException(409, "slot is assigned to a game")
    await session.delete(slot)
    await audit(
        session, actor=user.email, action="roblox.slot_removed", target=str(slot.universe_id), ip=client_ip(request)
    )
    return {"ok": True}


# ------------------------------------------------------------------------------ AI provider


@router.put("/llm/api-key")
async def set_llm_key(
    body: SecretBody, request: Request, user: User = Depends(owner_user), session: AsyncSession = Depends(db_session)
) -> dict:
    _require_master_key()
    settings = await get_setting(session, LlmSettings)
    name = settings.api_key_secret or "anthropic_api_key"
    secret = await put_secret(session, name=name, kind=SecretKind.LLM_API_KEY, value=body.value)
    if settings.api_key_secret != name:
        await update_setting(session, "llm", {"api_key_secret": name}, actor=user.email)
    await audit(
        session,
        actor=user.email,
        action="credentials.llm_key_set",
        target=name,
        after={"fingerprint": secret.fingerprint},
        ip=client_ip(request),
    )
    return describe(secret)


@router.put("/llm/cli-token")
async def set_cli_token(
    body: SecretBody, request: Request, user: User = Depends(owner_user), session: AsyncSession = Depends(db_session)
) -> dict:
    """Optional token from `claude setup-token` (subscription quota). Without it the CLI uses its own login."""
    _require_master_key()
    settings = await get_setting(session, LlmSettings)
    name = settings.cli_token_secret or "claude_code_oauth_token"
    secret = await put_secret(session, name=name, kind=SecretKind.LLM_API_KEY, value=body.value)
    await audit(
        session,
        actor=user.email,
        action="credentials.cli_token_set",
        target=name,
        after={"fingerprint": secret.fingerprint},
        ip=client_ip(request),
    )
    return describe(secret)


@router.post("/llm/test")
async def test_llm(user: User = Depends(owner_user), session: AsyncSession = Depends(db_session)) -> dict:
    from factory.llm.factory import get_provider

    try:
        provider = await get_provider(session)
        res = await provider.complete(
            system="You are a connectivity check.",
            prompt='Reply with JSON {"ok": true}.',
            json_schema={
                "type": "object",
                "properties": {"ok": {"type": "boolean"}},
                "required": ["ok"],
                "additionalProperties": False,
            },
            max_tokens=2048,
        )
        if res.data is None:
            raise LlmTransientError("no structured answer")
    except LlmUnavailable as exc:
        raise HTTPException(409, str(exc)) from exc
    except (LlmTransientError, LlmRefused) as exc:
        raise HTTPException(502, str(exc)) from exc
    await record(
        session,
        agent="owner",
        kind=ActivityKind.API_CALL,
        summary=f"AI provider test succeeded ({res.model})",
        detail={"input_tokens": res.input_tokens, "output_tokens": res.output_tokens},
    )
    return {"ok": bool(res.data and res.data.get("ok")), "model": res.model}


@router.delete("/secrets/{name}")
async def remove_secret(
    name: str, request: Request, user: User = Depends(owner_user), session: AsyncSession = Depends(db_session)
) -> dict:
    integ = (await session.execute(select(RobloxIntegration).limit(1))).scalar_one_or_none()
    secret = (await session.execute(select(Secret).where(Secret.name == name))).scalar_one_or_none()
    if secret and integ and integ.api_key_secret_id == secret.id:
        integ.api_key_secret_id = None
        integ.status = "unverified"
    if not await delete_secret(session, name):
        raise HTTPException(404, "secret not found")
    await audit(session, actor=user.email, action="credentials.deleted", target=name, ip=client_ip(request))
    return {"ok": True}


# ------------------------------------------------------------------------------ approvals


class Decision(BaseModel):
    decision: str = Field(pattern="^(approve|reject)$")
    note: str | None = Field(default=None, max_length=2000)


@router.get("/approvals")
async def list_approvals(
    status: str | None = None, _: User = Depends(current_user), session: AsyncSession = Depends(db_session)
) -> list[dict]:
    q = select(Approval).order_by(Approval.created_at.desc()).limit(200)
    if status:
        q = q.where(Approval.status == status)
    return [approval_out(a) for a in (await session.execute(q)).scalars()]


@router.post("/approvals/{approval_id}/decide")
async def decide(
    approval_id: uuid.UUID,
    body: Decision,
    request: Request,
    user: User = Depends(owner_user),
    session: AsyncSession = Depends(db_session),
) -> dict:
    a = await session.get(Approval, approval_id, with_for_update=True)
    if a is None:
        raise HTTPException(404, "approval not found")
    if a.status != ApprovalStatus.PENDING:
        raise HTTPException(409, f"approval already {a.status.value}")
    if a.expires_at and a.expires_at < datetime.now(UTC):
        a.status = ApprovalStatus.EXPIRED
        raise HTTPException(409, "approval expired")
    a.status = ApprovalStatus.APPROVED if body.decision == "approve" else ApprovalStatus.REJECTED
    a.decided_by, a.decided_at, a.decision_note = user.email, datetime.now(UTC), body.note
    if a.task_id:
        if a.status == ApprovalStatus.APPROVED:
            await engine.resume_after_approval(session, a.task_id)
        else:
            await engine.cancel(session, a.task_id, f"rejected by {user.email}")
    await audit(session, actor=user.email, action=f"approval.{body.decision}", target=str(a.id), ip=client_ip(request))
    await record(
        session,
        agent="owner",
        kind=ActivityKind.DECISION,
        summary=f"Owner {a.status.value} '{a.title}'",
        reasoning=body.note,
        task_id=a.task_id,
        game_id=a.game_id,
    )
    return approval_out(a)
