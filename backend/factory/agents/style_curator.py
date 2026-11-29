from __future__ import annotations

import uuid
from typing import Any

from factory.agents.base import PermanentError, PreconditionNotMet, TaskContext, registry
from factory.db.models import ActivityKind, ReferenceProject, Severity
from factory.style.extract import StyleSourceError
from factory.style.guard import import_reference

AGENT = "style_curator"


@registry.register(
    "style.import_reference",
    agent=AGENT,
    description="Extract the style profile (palette, fonts, radii, tweens) from a reference project snapshot.",
)
async def import_reference_task(ctx: TaskContext) -> dict[str, Any]:
    ref_id = uuid.UUID(ctx.task.payload["reference_id"])
    async with ctx.sessionmaker() as session:
        await ctx.require(session, "reference.import")
        ref = await session.get(ReferenceProject, ref_id, with_for_update=True)
        if ref is None:
            raise PermanentError(f"reference project {ref_id} not found")
        try:
            problems = await import_reference(session, ref)
        except FileNotFoundError as exc:
            ref.last_error = "snapshot file not found"
            await session.commit()
            raise PreconditionNotMet(f"Reference snapshot '{ref.location}' not found on disk.", 600) from exc
        except StyleSourceError as exc:
            ref.last_error = str(exc)
            await ctx.log(session, ActivityKind.ERROR, f"Reference import failed: {exc}", severity=Severity.ERROR)
            await session.commit()
            raise PermanentError(str(exc)) from exc
        profile = ref.style_profile or {}
        summary = {
            "gui_objects": profile.get("counts", {}).get("gui_objects"),
            "palette": [p["hex"] for p in profile.get("palette", [])[:8]],
            "fonts": [f["family"] for f in profile.get("fonts", [])[:4]],
            "tweens": profile.get("tweens", {}).get("count"),
            "problems": problems,
        }
        await ctx.log(
            session,
            ActivityKind.SYSTEM if not problems else ActivityKind.ERROR,
            f"Style profile extracted from '{ref.name}'" + (" (with problems)" if problems else ""),
            detail=summary,
            severity=Severity.INFO if not problems else Severity.WARNING,
        )
        await session.commit()
        return summary
