"""Style-reference guard.

Owner rule: one of the reference projects (e.g. "Loot to Enchant", "Snipe for Pets",
"Snipe for Animals") must always be open or otherwise accessible, so no style errors creep
in. Concretely, any work that produces UI, animation or assets is blocked unless:

1. exactly one reference project is marked active,
2. its snapshot file is present and readable on disk,
3. the file still matches the checksum the profile was extracted from (else re-import),
4. the profile is valid (enough UI to learn from), and
5. the snapshot is fresh (re-exported within `style.max_snapshot_age_hours`).

Phase 2 adds a live source: a connected Studio MCP session with the reference place open.
"""

from __future__ import annotations

import hashlib
from dataclasses import dataclass, field
from datetime import UTC, datetime, timedelta
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from factory.config import get_settings
from factory.core.settings_schema import StyleSettings
from factory.core.settings_service import get_setting
from factory.db.models import ReferenceProject
from factory.style.extract import extract_from_file, validate_profile


@dataclass
class GuardResult:
    ok: bool
    reasons: list[str] = field(default_factory=list)
    reference_id: str | None = None
    reference_name: str | None = None

    def to_dict(self) -> dict:
        return {
            "ok": self.ok,
            "reasons": self.reasons,
            "reference_id": self.reference_id,
            "reference_name": self.reference_name,
        }


def resolve_reference_path(location: str) -> Path:
    base = get_settings().reference_dir.resolve()
    path = (base / location).resolve()
    if not path.is_relative_to(base):
        raise ValueError("Reference location must be inside the reference directory.")
    return path


def file_sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


async def check_style_reference(session: AsyncSession, *, now: datetime | None = None) -> GuardResult:
    now = now or datetime.now(UTC)
    style = await get_setting(session, StyleSettings)
    if not style.enforce:
        return GuardResult(True, ["style enforcement disabled by owner"])
    active = (
        (await session.execute(select(ReferenceProject).where(ReferenceProject.is_active.is_(True)))).scalars().all()
    )
    if not active:
        return GuardResult(False, ["No active reference project. Import e.g. 'Loot to Enchant' or 'Snipe for Pets'."])
    if len(active) > 1:
        return GuardResult(False, ["More than one reference project is active; activate exactly one."])
    ref = active[0]
    result = GuardResult(False, reference_id=str(ref.id), reference_name=ref.name)
    try:
        path = resolve_reference_path(ref.location)
    except ValueError as exc:
        result.reasons.append(str(exc))
        return result
    if not path.is_file():
        result.reasons.append(f"Reference snapshot '{ref.location}' is not accessible on disk.")
        return result
    if ref.style_profile is None:
        result.reasons.append("Reference profile has not been extracted yet.")
        return result
    if ref.checksum and file_sha256(path) != ref.checksum:
        result.reasons.append("Reference snapshot changed on disk since import; re-import required.")
        return result
    problems = validate_profile(ref.style_profile)
    if problems:
        result.reasons.extend(problems)
        return result
    stamp = ref.last_verified_at or ref.profile_extracted_at
    if stamp is None or now - stamp > timedelta(hours=style.max_snapshot_age_hours):
        result.reasons.append(
            f"Reference snapshot is older than {style.max_snapshot_age_hours}h; re-export it from Studio."
        )
        return result
    result.ok = True
    return result


async def import_reference(session: AsyncSession, ref: ReferenceProject) -> list[str]:
    """(Re-)extract the profile from disk. Returns validation problems (empty == usable)."""
    path = resolve_reference_path(ref.location)
    profile = extract_from_file(path)
    ref.style_profile = profile
    ref.checksum = file_sha256(path)
    ref.profile_extracted_at = datetime.now(UTC)
    ref.last_verified_at = ref.profile_extracted_at
    problems = validate_profile(profile)
    ref.last_error = "; ".join(problems) or None
    await session.flush()
    return problems
