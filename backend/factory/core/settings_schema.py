"""Owner-controlled runtime settings, stored in `system_settings` and validated here.

Each top-level key is an independent document so updates are small and individually audited.
"""

from __future__ import annotations

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator

# Genres with a long track record of successful Roblox experiences. Concepts must map to one of
# these (owner requirement: no exotic ideas, only clearly researched formats that already work).
PROVEN_GENRES: tuple[str, ...] = (
    "simulator",
    "incremental_clicker",
    "tycoon",
    "obby",
    "tower_defense",
    "pet_collection",
    "rng_collection",
    "loot_and_upgrade",
    "shooting_gallery_sniper",
    "sword_fighting",
    "round_based_minigames",
    "coop_horror",
    "survival",
    "roleplay",
    "racing",
)


class AutonomySettings(BaseModel):
    """Owner instruction: full permissions, bounded only by the (weekly) budget.

    Hard safety rails are NOT configurable here: budget limits, emergency stop, quality gates,
    community-ownership check and the style-reference guard always apply.
    """

    mode: Literal["full_within_budget", "supervised"] = "full_within_budget"
    auto_publish_releases: bool = True  # only releases that passed every mandatory gate
    auto_fund_campaigns: bool = True  # within the active budget period only
    approval_required_for: list[str] = Field(
        default_factory=lambda: ["destructive_action", "permission_change", "credential_change"]
    )


class ConceptPolicy(BaseModel):
    require_proven_genre: bool = True
    allowed_genres: list[str] = Field(default_factory=lambda: list(PROVEN_GENRES))
    # A concept needs at least this many verifiable, currently successful comparable experiences.
    min_comparable_experiences: int = Field(default=3, ge=1)
    # 0 = pure clone, 1 = completely novel. Owner wants familiar formats with a fresh twist.
    max_novelty: float = Field(default=0.35, ge=0.0, le=1.0)
    min_novelty: float = Field(default=0.1, ge=0.0, le=1.0)


class PortfolioSettings(BaseModel):
    max_concurrent_games: int = Field(default=2, ge=1, le=50)
    preferred_genres: list[str] = Field(default_factory=list)
    excluded_genres: list[str] = Field(default_factory=list)
    concept_policy: ConceptPolicy = Field(default_factory=ConceptPolicy)


class EmergencyStop(BaseModel):
    active: bool = False
    reason: str | None = None
    changed_at: datetime | None = None
    changed_by: str | None = None


class LlmSettings(BaseModel):
    # claude_cli: the local Claude Code CLI on the owner's subscription quota (no API credit needed).
    # anthropic: pay-as-you-go Claude API key.
    provider: Literal["claude_cli", "anthropic", "none"] = "claude_cli"
    model: str = "claude-opus-5-5"
    effort: Literal["low", "medium", "high", "xhigh", "max"] = "high"
    api_key_secret: str | None = "anthropic_api_key"  # noqa: S105 - name of the stored secret
    cli_path: str = "claude"
    # Optional token from `claude setup-token`; without it the CLI uses its own login on the host.
    cli_token_secret: str | None = "claude_code_oauth_token"  # noqa: S105 - name of the stored secret
    server_side_fallbacks: bool = True
    max_output_tokens: int = Field(default=32000, ge=1024, le=128000)
    # Hard cap per agentic coding session (turns), so a stuck session cannot burn the quota.
    max_agent_turns: int = Field(default=60, ge=5, le=400)


class StyleSettings(BaseModel):
    enforce: bool = True
    # A reference snapshot older than this is considered stale and blocks style-dependent work.
    max_snapshot_age_hours: int = Field(default=24 * 14, ge=1)
    color_tolerance_delta_e: float = Field(default=12.0, ge=0)
    min_conformance_score: float = Field(default=0.8, ge=0, le=1)


class RobloxSettings(BaseModel):
    # Everything is published under the owner's Community (group), never a personal account.
    require_group_ownership: bool = True
    open_cloud_base_url: str = "https://apis.roblox.com"
    # auto: API key if one is stored, otherwise Roblox Studio's built-in MCP server (no key needed).
    access_mode: Literal["auto", "studio_mcp", "api_key"] = "auto"
    # Override the Studio MCP launch command (default: per-OS path documented by Roblox).
    studio_mcp_command: list[str] | None = None
    # Path to the Roblox Studio executable, used to open generated places (`--task EditFile`).
    studio_exe: str | None = None

    @field_validator("require_group_ownership")
    @classmethod
    def _must_be_true(cls, v: bool) -> bool:
        if not v:
            raise ValueError("Publishing outside the owner's community is not permitted.")
        return v


SETTINGS_MODELS: dict[str, type[BaseModel]] = {
    "autonomy": AutonomySettings,
    "portfolio": PortfolioSettings,
    "emergency_stop": EmergencyStop,
    "llm": LlmSettings,
    "style": StyleSettings,
    "roblox": RobloxSettings,
}
