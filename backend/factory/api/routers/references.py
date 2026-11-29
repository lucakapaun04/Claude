from __future__ import annotations

import re
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from pydantic import BaseModel, Field
from sqlalchemy import select, update
from sqlalchemy.ext.asyncio import AsyncSession

from factory.api.deps import client_ip, current_user, db_session, owner_user
from factory.api.serializers import reference_out
from factory.config import get_settings
from factory.core.audit import audit
from factory.core.settings_schema import StyleSettings
from factory.core.settings_service import get_setting
from factory.db.models import ReferenceProject, User
from factory.queue import engine
from factory.style.conformance import check_conformance
from factory.style.extract import StyleSourceError, extract_from_bytes
from factory.style.guard import LINKED, check_style_reference, import_reference, resolve_reference_path

router = APIRouter(prefix="/api/references", tags=["style-reference"])

MAX_UPLOAD = 200 * 1024 * 1024
ALLOWED = {".rbxl": "rbxl", ".rbxm": "rbxl", ".rbxlx": "rbxlx", ".rbxmx": "rbxlx", ".json": "style_json"}


def _safe_name(name: str) -> str:
    stem = re.sub(r"[^A-Za-z0-9._-]+", "_", Path(name).name)[:120]
    return stem or "reference"


@router.get("")
async def list_refs(_: User = Depends(current_user), session: AsyncSession = Depends(db_session)) -> dict:
    refs = (await session.execute(select(ReferenceProject).order_by(ReferenceProject.created_at.desc()))).scalars()
    return {"references": [reference_out(r) for r in refs], "guard": (await check_style_reference(session)).to_dict()}


@router.get("/{ref_id}")
async def get_ref(
    ref_id: uuid.UUID, _: User = Depends(current_user), session: AsyncSession = Depends(db_session)
) -> dict:
    r = await session.get(ReferenceProject, ref_id)
    if r is None:
        raise HTTPException(404, "reference not found")
    return reference_out(r, with_profile=True)


@router.post("")
async def upload_ref(
    request: Request,
    name: str = Form(..., min_length=1, max_length=200),
    activate: bool = Form(True),
    file: UploadFile = File(...),
    user: User = Depends(owner_user),
    session: AsyncSession = Depends(db_session),
) -> dict:
    suffix = Path(file.filename or "").suffix.lower()
    if suffix not in ALLOWED:
        raise HTTPException(
            415, "Upload the reference as .rbxl/.rbxlx (as saved by Studio) or the JSON from export_style.luau."
        )
    data = await file.read(MAX_UPLOAD + 1)
    if len(data) > MAX_UPLOAD:
        raise HTTPException(413, "file too large")
    base = get_settings().reference_dir.resolve()
    base.mkdir(parents=True, exist_ok=True)
    rel = f"{uuid.uuid4().hex[:8]}-{_safe_name(file.filename or 'reference' + suffix)}"
    (base / rel).write_bytes(data)
    ref = ReferenceProject(name=name, source_type=ALLOWED[suffix], location=rel, is_active=False)
    session.add(ref)
    await session.flush()
    try:
        problems = await import_reference(session, ref)
    except StyleSourceError as exc:
        (base / rel).unlink(missing_ok=True)
        raise HTTPException(422, str(exc)) from exc
    if activate and not problems:
        await session.execute(update(ReferenceProject).where(ReferenceProject.id != ref.id).values(is_active=False))
        ref.is_active = True
    await audit(
        session,
        actor=user.email,
        action="reference.imported",
        target=str(ref.id),
        after={"name": name, "location": rel, "problems": problems},
        ip=client_ip(request),
    )
    return {**reference_out(ref), "problems": problems}


@router.post("/{ref_id}/activate")
async def activate_ref(
    ref_id: uuid.UUID, request: Request, user: User = Depends(owner_user), session: AsyncSession = Depends(db_session)
) -> dict:
    ref = await session.get(ReferenceProject, ref_id)
    if ref is None:
        raise HTTPException(404, "reference not found")
    if ref.last_error:
        raise HTTPException(409, f"reference has problems: {ref.last_error}")
    await session.execute(update(ReferenceProject).values(is_active=False))
    ref.is_active = True
    await audit(session, actor=user.email, action="reference.activated", target=str(ref.id), ip=client_ip(request))
    return reference_out(ref)


@router.post("/{ref_id}/reimport")
async def reimport_ref(
    ref_id: uuid.UUID, user: User = Depends(owner_user), session: AsyncSession = Depends(db_session)
) -> dict:
    ref = await session.get(ReferenceProject, ref_id)
    if ref is None:
        raise HTTPException(404, "reference not found")
    task, _ = await engine.enqueue(
        session,
        kind="style.import_reference",
        agent="style_curator",
        title=f"Re-import reference '{ref.name}'",
        payload={"reference_id": str(ref.id)},
        priority=150,
        created_by=user.email,
    )
    return {"task_id": str(task.id)}


@router.delete("/{ref_id}")
async def delete_ref(
    ref_id: uuid.UUID, request: Request, user: User = Depends(owner_user), session: AsyncSession = Depends(db_session)
) -> dict:
    ref = await session.get(ReferenceProject, ref_id)
    if ref is None:
        raise HTTPException(404, "reference not found")
    await session.delete(ref)
    await audit(session, actor=user.email, action="reference.deleted", target=str(ref_id), ip=client_ip(request))
    return {"ok": True}


@router.post("/check")
async def check_candidate(
    file: UploadFile = File(...), _: User = Depends(current_user), session: AsyncSession = Depends(db_session)
) -> dict:
    """Score any UI export against the active reference (same check Gate D runs)."""
    guard = await check_style_reference(session)
    if not guard.ok or guard.reference_id is None:
        raise HTTPException(409, "; ".join(guard.reasons))
    ref = await session.get(ReferenceProject, uuid.UUID(guard.reference_id))
    assert ref is not None and ref.style_profile is not None
    data = await file.read(MAX_UPLOAD)
    try:
        candidate = extract_from_bytes(data, source_name=file.filename or "candidate")
    except StyleSourceError as exc:
        raise HTTPException(422, str(exc)) from exc
    style = await get_setting(session, StyleSettings)
    report = check_conformance(
        ref.style_profile,
        candidate,
        color_tolerance=style.color_tolerance_delta_e,
        min_score=style.min_conformance_score,
    )
    return {"reference": ref.name, **report.to_dict()}


class LinkBody(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    path: str = Field(min_length=1, max_length=1000)
    activate: bool = True


@router.post("/link")
async def link_ref(
    body: LinkBody, request: Request, user: User = Depends(owner_user), session: AsyncSession = Depends(db_session)
) -> dict:
    """Link the owner's own file (e.g. ~/Downloads/Loot to Enchant.rbxl) instead of uploading a copy."""
    try:
        path = resolve_reference_path(body.path, LINKED)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    if not path.is_file():
        raise HTTPException(404, f"File not found on the factory host: {path}")
    ref = ReferenceProject(name=body.name, source_type=LINKED, location=str(path), is_active=False)
    session.add(ref)
    await session.flush()
    try:
        problems = await import_reference(session, ref)
    except StyleSourceError as exc:
        raise HTTPException(422, str(exc)) from exc
    if body.activate and not problems:
        await session.execute(update(ReferenceProject).where(ReferenceProject.id != ref.id).values(is_active=False))
        ref.is_active = True
    await audit(
        session,
        actor=user.email,
        action="reference.linked",
        target=str(ref.id),
        after={"name": body.name, "path": str(path), "problems": problems},
        ip=client_ip(request),
    )
    return {**reference_out(ref), "problems": problems}
