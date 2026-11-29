"""Redaction of credentials from logs, activity events and LLM prompts.

Two layers:
1. Key-based: any mapping key that looks like a credential is replaced.
2. Value-based: any string containing a currently loaded secret value (registered at decrypt
   time) or a well-known token pattern is scrubbed.
"""

from __future__ import annotations

import re
import threading
from typing import Any

REDACTED = "[REDACTED]"

_SENSITIVE_KEY = re.compile(
    r"(pass(word)?|secret|token|api[_-]?key|authorization|cookie|credential|private[_-]?key|x-api-key)",
    re.IGNORECASE,
)
_PATTERNS = [
    re.compile(r"sk-ant-[A-Za-z0-9_\-]{10,}"),  # Anthropic keys
    re.compile(r"_\|WARNING:-DO-NOT-SHARE-THIS[^\s\"']*"),  # .ROBLOSECURITY cookies
    re.compile(r"(?i)bearer\s+[A-Za-z0-9._\-]{16,}"),
    re.compile(r"eyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}"),  # JWTs
]

_known_values: set[str] = set()
_lock = threading.Lock()


def register_secret_value(value: str) -> None:
    if value and len(value) >= 8:
        with _lock:
            _known_values.add(value)


def scrub_text(text: str) -> str:
    for value in list(_known_values):
        if value in text:
            text = text.replace(value, REDACTED)
    for pattern in _PATTERNS:
        text = pattern.sub(REDACTED, text)
    return text


def scrub(obj: Any) -> Any:
    if isinstance(obj, str):
        return scrub_text(obj)
    if isinstance(obj, dict):
        return {
            k: (REDACTED if isinstance(k, str) and _SENSITIVE_KEY.search(k) and v not in (None, "") else scrub(v))
            for k, v in obj.items()
        }
    if isinstance(obj, list | tuple):
        return type(obj)(scrub(v) for v in obj)
    return obj


def structlog_processor(_logger: Any, _method: str, event_dict: dict[str, Any]) -> dict[str, Any]:
    return scrub(event_dict)
