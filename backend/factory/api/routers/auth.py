from __future__ import annotations

import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from factory.api.deps import COOKIE_NAME, client_ip, csrf_check, current_user, db_session, issue_token
from factory.config import get_settings
from factory.core.audit import audit
from factory.db.models import AuthSession, User, UserRole
from factory.security.passwords import DUMMY_HASH, MIN_PASSWORD_LENGTH, hash_password, verify_password

router = APIRouter(prefix="/api/auth", tags=["auth"])


class Credentials(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=512)


class SetupRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=MIN_PASSWORD_LENGTH, max_length=512)


def _user_out(u: User) -> dict:
    return {"id": str(u.id), "email": u.email, "role": u.role.value}


async def _start_session(session: AsyncSession, user: User, request: Request, response: Response) -> None:
    sid = uuid.uuid4()
    token, expires = issue_token(sid, user)
    session.add(
        AuthSession(
            id=sid,
            user_id=user.id,
            expires_at=expires,
            user_agent=(request.headers.get("user-agent") or "")[:512],
            ip=client_ip(request),
        )
    )
    user.last_login_at = datetime.now(UTC)
    response.set_cookie(
        COOKIE_NAME,
        token,
        httponly=True,
        secure=get_settings().cookie_secure,
        samesite="strict",
        expires=expires,
        path="/",
    )


@router.get("/status")
async def auth_status(session: AsyncSession = Depends(db_session)) -> dict:
    users = (await session.execute(select(func.count()).select_from(User))).scalar_one()
    return {"setup_required": users == 0}


@router.post("/setup", dependencies=[Depends(csrf_check)])
async def setup(
    body: SetupRequest, request: Request, response: Response, session: AsyncSession = Depends(db_session)
) -> dict:
    """First-run owner creation. Disabled permanently once any user exists."""
    # Serialise concurrent first-run requests.
    await session.execute(select(func.pg_advisory_xact_lock(0x0F0C70)))
    if (await session.execute(select(func.count()).select_from(User))).scalar_one() > 0:
        raise HTTPException(status.HTTP_409_CONFLICT, "owner already exists")
    user = User(email=body.email.lower(), password_hash=hash_password(body.password), role=UserRole.OWNER)
    session.add(user)
    await session.flush()
    await audit(session, actor=user.email, action="auth.owner_created", target=str(user.id), ip=client_ip(request))
    await _start_session(session, user, request, response)
    return _user_out(user)


@router.post("/login", dependencies=[Depends(csrf_check)])
async def login(
    body: Credentials, request: Request, response: Response, session: AsyncSession = Depends(db_session)
) -> dict:
    user = (await session.execute(select(User).where(User.email == body.email.lower()))).scalar_one_or_none()
    valid = verify_password(user.password_hash if user else DUMMY_HASH, body.password)
    if user is None or not valid or not user.is_active:
        await audit(session, actor=body.email.lower(), action="auth.login_failed", ip=client_ip(request))
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "invalid credentials")
    await _start_session(session, user, request, response)
    await audit(session, actor=user.email, action="auth.login", ip=client_ip(request))
    return _user_out(user)


@router.post("/logout")
async def logout(
    request: Request,
    response: Response,
    user: User = Depends(current_user),
    session: AsyncSession = Depends(db_session),
) -> dict:
    import jwt

    token = request.cookies.get(COOKIE_NAME, "")
    claims = jwt.decode(token, options={"verify_signature": False})
    auth = await session.get(AuthSession, uuid.UUID(claims["jti"]))
    if auth:
        auth.revoked_at = datetime.now(UTC)
    response.delete_cookie(COOKIE_NAME, path="/")
    return {"ok": True}


@router.get("/me")
async def me(user: User = Depends(current_user)) -> dict:
    return _user_out(user)
