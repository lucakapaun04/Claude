"""Agent roster and least-privilege default permissions.

Each agent may only perform the actions listed for it. The owner can change the matrix in
Settings → Agent permissions (changes are audited). Actions that move money or publish are
additionally guarded by the budget ledger, quality gates and ownership checks regardless of
the matrix.
"""

from __future__ import annotations

from dataclasses import dataclass

from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from factory.db.models import AgentPermission


@dataclass(frozen=True)
class AgentInfo:
    name: str
    title: str
    phase: int  # roadmap phase in which the agent's workflows become operational
    description: str
    default_actions: tuple[str, ...]
    approval_actions: tuple[str, ...] = ()


AGENTS: tuple[AgentInfo, ...] = (
    AgentInfo(
        "orchestrator",
        "Chief Executive / Orchestrator",
        1,
        "Portfolio decisions, scheduling, recovery of stalled work, budgets, daily summaries.",
        ("queue.enqueue", "queue.cancel", "system.read", "budget.read", "budget.roll_periods", "summary.write"),
    ),
    AgentInfo(
        "roblox_ops",
        "Roblox Integration",
        1,
        "Verifies credentials, community ownership of experience slots and API health.",
        ("roblox.read", "roblox.verify", "system.read"),
    ),
    AgentInfo(
        "style_curator",
        "Style Reference Curator",
        1,
        "Imports the owner's reference project and maintains the style profile used by all games.",
        ("reference.import", "system.read"),
    ),
    AgentInfo(
        "market_research",
        "Market Research & Ideas",
        2,
        "Researches proven Roblox genres and comparable games, scores concepts, writes design docs.",
        ("llm.call", "research.web", "concept.write", "design_doc.write", "queue.enqueue"),
    ),
    AgentInfo(
        "game_dev",
        "Game Development",
        2,
        "Generates Luau code in version-controlled Rojo projects and fixes QA findings.",
        ("llm.call", "workspace.write", "git.commit", "queue.enqueue"),
    ),
    AgentInfo(
        "asset_builder",
        "Environment & Assets",
        2,
        "Builds maps, procedural geometry, icons and thumbnails consistent with the reference style.",
        ("llm.call", "workspace.write", "roblox.asset_upload"),
    ),
    AgentInfo(
        "qa",
        "Quality Assurance",
        2,
        "Runs gates A–D: static checks, Luau tests, Studio playtests, production readiness.",
        ("workspace.read", "luau.execute", "studio.playtest", "test.write", "queue.enqueue"),
    ),
    AgentInfo(
        "publisher",
        "Publishing",
        3,
        "Publishes approved release candidates to community-owned experiences and verifies them.",
        ("roblox.read", "roblox.publish", "release.write"),
    ),
    AgentInfo(
        "analytics",
        "Analytics",
        4,
        "Collects official analytics, detects problems and ranks evidence-backed hypotheses.",
        ("roblox.analytics.read", "metrics.write", "llm.call", "queue.enqueue"),
    ),
    AgentInfo(
        "advertiser",
        "Advertising",
        5,
        "Runs campaigns within the shared budget ledger; simulation mode until real spend is enabled.",
        ("budget.read", "budget.reserve", "ads.write", "ads.read"),
    ),
    AgentInfo(
        "liveops",
        "Live Events",
        6,
        "Plans, schedules and evaluates server-authoritative live events with rollback plans.",
        ("llm.call", "workspace.write", "queue.enqueue"),
    ),
)

AGENT_BY_NAME = {a.name: a for a in AGENTS}


async def seed_permissions(session: AsyncSession) -> int:
    """Insert default permissions that do not yet exist (never overrides owner changes)."""
    count = 0
    for agent in AGENTS:
        for action in agent.default_actions:
            stmt = (
                insert(AgentPermission)
                .values(
                    agent=agent.name,
                    action=action,
                    allowed=True,
                    requires_approval=action in agent.approval_actions,
                )
                .on_conflict_do_nothing(index_elements=["agent", "action"])
            )
            res = await session.execute(stmt)
            count += res.rowcount  # type: ignore[attr-defined]
    return count
