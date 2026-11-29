"""The only module that turns stored ciphertext into plaintext.

Callers receive plaintext solely to pass it to an outbound HTTP client. Plaintext is registered
with the redactor so that it can never appear in logs, activity events or LLM prompts.
"""

from __future__ import annotations

from datetime import UTC, datetime

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from factory.db.models import Secret, SecretKind
from factory.security import crypto
from factory.security.redaction import register_secret_value


class SecretNotFound(LookupError):
    pass


async def put_secret(
    session: AsyncSession, *, name: str, kind: SecretKind, value: str, meta: dict | None = None
) -> Secret:
    value = value.strip()
    if not value:
        raise ValueError("Secret value must not be empty.")
    existing = (await session.execute(select(Secret).where(Secret.name == name))).scalar_one_or_none()
    ciphertext = crypto.encrypt(value)
    if existing is None:
        existing = Secret(
            name=name,
            kind=kind,
            ciphertext=ciphertext,
            fingerprint=crypto.fingerprint(value),
            hint=crypto.hint(value),
            meta=meta or {},
        )
        session.add(existing)
    else:
        existing.kind = kind
        existing.ciphertext = ciphertext
        existing.fingerprint = crypto.fingerprint(value)
        existing.hint = crypto.hint(value)
        existing.meta = meta or existing.meta
        existing.rotated_at = datetime.now(UTC)
    await session.flush()
    register_secret_value(value)
    return existing


async def get_secret_value(session: AsyncSession, name: str) -> str:
    secret = (await session.execute(select(Secret).where(Secret.name == name))).scalar_one_or_none()
    if secret is None:
        raise SecretNotFound(name)
    value = crypto.decrypt(secret.ciphertext)
    register_secret_value(value)
    return value


async def delete_secret(session: AsyncSession, name: str) -> bool:
    secret = (await session.execute(select(Secret).where(Secret.name == name))).scalar_one_or_none()
    if secret is None:
        return False
    await session.delete(secret)
    return True


def describe(secret: Secret) -> dict:
    """Safe, display-only representation."""
    return {
        "id": str(secret.id),
        "name": secret.name,
        "kind": secret.kind.value,
        "fingerprint": secret.fingerprint,
        "hint": secret.hint,
        "created_at": secret.created_at.isoformat() if secret.created_at else None,
        "rotated_at": secret.rotated_at.isoformat() if secret.rotated_at else None,
    }
