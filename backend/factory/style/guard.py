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


LINKED = "linked"
REFERENCE_SUFFIXES = {".rbxl", ".rbxlx", ".rbxm", ".rbxmx", ".json"}


def resolve_reference_path(location: str, source_type: str | None = None) -> Path:
    """Uploaded snapshots live inside reference_dir. A *linked* reference points at the owner's
    own file (e.g. ~/Downloads/Loot to Enchant.rbxl) so edits there are picked up automatically."""
    if source_type == LINKED:
        path = Path(location).expanduser().resolve()
        if path.suffix.lower() not in REFERENCE_SUFFIXES:
            raise ValueError("Linked reference must be a Roblox place/model file or exporter JSON.")
        return path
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
        path = resolve_reference_path(ref.location, ref.source_type)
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
    path = resolve_reference_path(ref.location, ref.source_type)
    profile = extract_from_file(path)
    ref.style_profile = profile
    ref.checksum = file_sha256(path)
    ref.profile_extracted_at = datetime.now(UTC)
    ref.last_verified_at = ref.profile_extracted_at
    problems = validate_profile(profile)
    ref.last_error = "; ".join(problems) or None
    await session.flush()
    return problems


async def refresh_active_reference(session: AsyncSession) -> str | None:
    """Called by the orchestrator: keeps the active reference current without owner action.

    Unchanged file -> mark verified (fresh). Changed file -> re-extract the profile right away.
    Returns a short description of what happened (None if nothing to do)."""
    ref = (
        await session.execute(select(ReferenceProject).where(ReferenceProject.is_active.is_(True)).limit(1))
    ).scalar_one_or_none()
    if ref is None:
        return None
    try:
        path = resolve_reference_path(ref.location, ref.source_type)
    except ValueError:
        return None
    if not path.is_file():
        return None
    if ref.checksum and file_sha256(path) == ref.checksum:
        if ref.source_type == LINKED:
            ref.last_verified_at = datetime.now(UTC)  # the owner's file is accessible and unchanged
        return None
    problems = await import_reference(session, ref)
    return f"re-imported '{ref.name}' after the file changed" + (
        f" (problems: {'; '.join(problems)})" if problems else ""
    )
