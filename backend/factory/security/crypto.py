"""Symmetric encryption for stored credentials (Fernet = AES-128-CBC + HMAC-SHA256)."""

from __future__ import annotations

import hashlib

from cryptography.fernet import Fernet, InvalidToken

from factory.config import get_settings


class MasterKeyMissing(RuntimeError):
    pass


class SecretDecryptError(RuntimeError):
    pass


def generate_master_key() -> str:
    return Fernet.generate_key().decode()


def _fernet() -> Fernet:
    key = get_settings().resolved_master_key()
    if not key:
        raise MasterKeyMissing(
            "FACTORY_MASTER_KEY (or FACTORY_MASTER_KEY_FILE) is not configured; secrets cannot be stored."
        )
    return Fernet(key)


def encrypt(plaintext: str) -> bytes:
    return _fernet().encrypt(plaintext.encode())


def decrypt(ciphertext: bytes) -> str:
    try:
        return _fernet().decrypt(ciphertext).decode()
    except InvalidToken as exc:  # wrong master key or tampered data
        raise SecretDecryptError("Stored secret could not be decrypted with the current master key.") from exc


def fingerprint(plaintext: str) -> str:
    return hashlib.sha256(plaintext.encode()).hexdigest()[:12]


def hint(plaintext: str) -> str:
    return "…" + plaintext[-4:] if len(plaintext) >= 8 else "…"
