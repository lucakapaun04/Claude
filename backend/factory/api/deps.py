from __future__ import annotations

import uuid
from collections.abc import AsyncIterator
from datetime import UTC, datetime, timedelta

import jwt
from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.ext.asyncio import AsyncSession

from factory.config import get_settings
from factory.db.models import AuthSession, User, UserRole
from factory.db.session import get_sessionmaker

COOKIE_NAME = "factory_session"
CSRF_HEADER = "x-factory-csrf"
SAFE_METHODS = {"GET", "HEAD", "OPTIONS"}


async def db_session() -> AsyncIterator[AsyncSession]:
    async with get_sessionmaker()() as session:
        try:
            yield session
            await session.commit()
        except BaseException:
            await session.rollback()
            raise


def issue_token(session_id: uuid.UUID, user: User) -> tuple[str, datetime]:
    s = get_settings()
    expires = datetime.now(UTC) + timedelta(minutes=s.session_ttl_minutes)
    token = jwt.encode(
        {"sub": str(user.id), "jti": str(session_id), "exp": expires, "role": user.role.value},
        s.jwt_secret.get_secret_value(),
        algorithm="HS256",
    )
    return token, expires


async def current_user(request: Request, session: AsyncSession = Depends(db_session)) -> User:
    token = request.cookies.get(COOKIE_NAME)
    if not token:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "not authenticated")
    try:
        claims = jwt.decode(token, get_settings().jwt_secret.get_secret_value(), algorithms=["HS256"])
        sid = uuid.UUID(claims["jti"])
        uid = uuid.UUID(claims["sub"])
    except (jwt.PyJWTError, KeyError, ValueError) as exc:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "invalid session") from exc
    auth = await session.get(AuthSession, sid)
    if auth is None or auth.revoked_at is not None or auth.expires_at < datetime.now(UTC) or auth.user_id != uid:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "session expired")
    user = await session.get(User, uid)
    if user is None or not user.is_active:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "user disabled")
    # CSRF defence for cookie auth: state-changing requests must carry a custom header,
    # which browsers do not send cross-origin without a CORS preflight we do not allow.
    if request.method not in SAFE_METHODS and request.headers.get(CSRF_HEADER) != "1":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "missing CSRF header")
    request.state.user = user
    return user


async def owner_user(user: User = Depends(current_user)) -> User:
    if user.role != UserRole.OWNER:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "owner role required")
    return user


def client_ip(request: Request) -> str | None:
    return request.client.host if request.client else None


def csrf_check(request: Request) -> None:
    if request.method not in SAFE_METHODS and request.headers.get(CSRF_HEADER) != "1":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "missing CSRF header")
