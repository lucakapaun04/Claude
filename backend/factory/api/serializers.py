from __future__ import annotations

import enum
import uuid
from datetime import date, datetime
from typing import Any

from factory.db.models import ActivityEvent, Approval, BudgetPeriod, ExperienceSlot, Game, ReferenceProject, Task


def _v(x: Any) -> Any:
    if isinstance(x, enum.Enum):
        return x.value
    if isinstance(x, uuid.UUID):
        return str(x)
    if isinstance(x, datetime | date):
        return x.isoformat()
    return x


def task_out(t: Task, *, full: bool = False) -> dict[str, Any]:
    d = {
        "id": _v(t.id),
        "kind": t.kind,
        "agent": t.agent,
        "status": _v(t.status),
        "priority": t.priority,
        "title": t.title,
        "attempts": t.attempts,
        "max_attempts": t.max_attempts,
        "waiting_reason": t.waiting_reason,
        "error": (t.error or "").splitlines()[0][:300] if t.error else None,
        "run_after": _v(t.run_after),
        "game_id": _v(t.game_id),
        "parent_id": _v(t.parent_id),
        "created_by": t.created_by,
        "created_at": _v(t.created_at),
        "started_at": _v(t.started_at),
        "finished_at": _v(t.finished_at),
    }
    if full:
        d.update(payload=t.payload, result=t.result, error_full=t.error)
    return d


def activity_out(e: ActivityEvent) -> dict[str, Any]:
    return {
        "id": e.id,
        "ts": _v(e.ts),
        "agent": e.agent,
        "kind": _v(e.kind),
        "severity": _v(e.severity),
        "summary": e.summary,
        "reasoning": e.reasoning,
        "detail": e.detail,
        "task_id": _v(e.task_id),
        "game_id": _v(e.game_id),
    }


def period_out(p: BudgetPeriod) -> dict[str, Any]:
    return {
        "id": _v(p.id),
        "name": p.name,
        "currency": p.currency,
        "total_limit_minor": p.total_limit_minor,
        "max_daily_minor": p.max_daily_minor,
        "max_per_game_minor": p.max_per_game_minor,
        "max_active_campaigns": p.max_active_campaigns,
        "max_concurrent_games": p.max_concurrent_games,
        "starts_at": _v(p.starts_at),
        "ends_at": _v(p.ends_at),
        "status": _v(p.status),
        "recurring": p.recurring,
        "real_spend_enabled": p.real_spend_enabled,
        "pause_rules": p.pause_rules,
    }


def approval_out(a: Approval) -> dict[str, Any]:
    return {
        "id": _v(a.id),
        "kind": a.kind,
        "title": a.title,
        "summary": a.summary,
        "payload": a.payload,
        "status": _v(a.status),
        "requested_by": a.requested_by,
        "task_id": _v(a.task_id),
        "game_id": _v(a.game_id),
        "decided_by": a.decided_by,
        "decision_note": a.decision_note,
        "created_at": _v(a.created_at),
        "decided_at": _v(a.decided_at),
    }


def slot_out(s: ExperienceSlot) -> dict[str, Any]:
    return {
        "id": _v(s.id),
        "universe_id": s.universe_id,
        "root_place_id": s.root_place_id,
        "label": s.label,
        "game_id": _v(s.game_id),
        "owner_type": s.owner_type,
        "owner_id": s.owner_id,
        "ownership_ok": s.ownership_ok,
        "ownership_verified_at": _v(s.ownership_verified_at),
        "environment": s.environment,
    }


def reference_out(r: ReferenceProject, *, with_profile: bool = False) -> dict[str, Any]:
    prof = r.style_profile or {}
    d = {
        "id": _v(r.id),
        "name": r.name,
        "source_type": r.source_type,
        "location": r.location,
        "is_active": r.is_active,
        "checksum": r.checksum,
        "profile_extracted_at": _v(r.profile_extracted_at),
        "last_verified_at": _v(r.last_verified_at),
        "last_error": r.last_error,
        "notes": r.notes,
        "summary": {
            "gui_objects": prof.get("counts", {}).get("gui_objects"),
            "palette": [p["hex"] for p in prof.get("palette", [])[:10]],
            "fonts": list(dict.fromkeys(f["family"] for f in prof.get("fonts", [])))[:5],
            "tweens": prof.get("tweens", {}).get("count"),
        }
        if prof
        else None,
    }
    if with_profile:
        d["profile"] = prof
    return d


def game_out(g: Game) -> dict[str, Any]:
    return {
        "id": _v(g.id),
        "slug": g.slug,
        "name": g.name,
        "genre": g.genre,
        "status": _v(g.status),
        "description": g.description,
        "current_version": g.current_version,
        "created_at": _v(g.created_at),
        "updated_at": _v(g.updated_at),
    }
