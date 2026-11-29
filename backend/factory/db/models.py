"""Database schema for the Roblox Game Factory.

Design notes
------------
* Money is always stored as integer minor units (e.g. euro cents) plus an ISO currency.
* Append-only tables (activity, audit, ledger) use bigint identity keys so ordering is cheap
  and rows are never updated (ledger) or only ever inserted (activity/audit).
* Tables for later phases (concepts, releases, metrics, campaigns, knowledge) are defined now
  so the schema is stable; their workflows are implemented milestone by milestone.
"""

from __future__ import annotations

import enum
import uuid
from datetime import date, datetime
from typing import Any

from sqlalchemy import (
    JSON,
    BigInteger,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    Enum,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

JsonType = JSONB().with_variant(JSON(), "sqlite")


def _enum(e: type[enum.Enum], name: str) -> Enum:
    return Enum(e, name=name, native_enum=False, length=40, values_callable=lambda x: [m.value for m in x])


class Base(DeclarativeBase):
    type_annotation_map = {dict[str, Any]: JsonType, list[Any]: JsonType}


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


def uuid_pk() -> Mapped[uuid.UUID]:
    return mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)


# --------------------------------------------------------------------------------------
# Identity & access
# --------------------------------------------------------------------------------------


class UserRole(enum.StrEnum):
    OWNER = "owner"
    VIEWER = "viewer"


class User(TimestampMixin, Base):
    __tablename__ = "users"
    id: Mapped[uuid.UUID] = uuid_pk()
    email: Mapped[str] = mapped_column(String(320), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[UserRole] = mapped_column(_enum(UserRole, "user_role"), default=UserRole.OWNER)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class AuthSession(Base):
    """Server-side record of issued session tokens so they can be revoked."""

    __tablename__ = "auth_sessions"
    id: Mapped[uuid.UUID] = uuid_pk()  # == JWT jti
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    user_agent: Mapped[str | None] = mapped_column(String(512))
    ip: Mapped[str | None] = mapped_column(String(64))


# --------------------------------------------------------------------------------------
# Settings, secrets, permissions
# --------------------------------------------------------------------------------------


class SystemSetting(Base):
    """Typed key/value settings (validated by `factory.core.settings_schema`)."""

    __tablename__ = "system_settings"
    key: Mapped[str] = mapped_column(String(100), primary_key=True)
    value: Mapped[dict[str, Any]] = mapped_column(JsonType)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
    updated_by: Mapped[str | None] = mapped_column(String(320))


class SecretKind(enum.StrEnum):
    ROBLOX_API_KEY = "roblox_api_key"
    ROBLOX_OAUTH_TOKEN = "roblox_oauth_token"  # noqa: S105 - enum label, not a secret
    LLM_API_KEY = "llm_api_key"
    GENERIC = "generic"


class Secret(TimestampMixin, Base):
    """Encrypted credential. Plaintext never leaves `factory.security.secrets`."""

    __tablename__ = "secrets"
    id: Mapped[uuid.UUID] = uuid_pk()
    name: Mapped[str] = mapped_column(String(120), unique=True)
    kind: Mapped[SecretKind] = mapped_column(_enum(SecretKind, "secret_kind"))
    ciphertext: Mapped[bytes] = mapped_column()
    # Non-reversible fingerprint (first 12 hex of sha256) + last 4 chars, for display only.
    fingerprint: Mapped[str] = mapped_column(String(64))
    hint: Mapped[str] = mapped_column(String(16))
    meta: Mapped[dict[str, Any]] = mapped_column(JsonType, default=dict)
    rotated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class AgentPermission(Base):
    """Permission matrix. Default-deny: an agent may perform an action only if a row allows it."""

    __tablename__ = "agent_permissions"
    agent: Mapped[str] = mapped_column(String(60), primary_key=True)
    action: Mapped[str] = mapped_column(String(80), primary_key=True)
    allowed: Mapped[bool] = mapped_column(Boolean, default=False)
    requires_approval: Mapped[bool] = mapped_column(Boolean, default=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


# --------------------------------------------------------------------------------------
# Durable task queue & workflows
# --------------------------------------------------------------------------------------


class TaskStatus(enum.StrEnum):
    PENDING = "pending"  # ready once run_after passed and deps finished
    RUNNING = "running"  # leased by a worker
    WAITING = "waiting"  # precondition not met (e.g. reference project missing); retried later
    AWAITING_APPROVAL = "awaiting_approval"
    SUCCEEDED = "succeeded"
    FAILED = "failed"  # terminal after max attempts
    CANCELLED = "cancelled"


TERMINAL_TASK_STATUSES = {TaskStatus.SUCCEEDED, TaskStatus.FAILED, TaskStatus.CANCELLED}


class Task(Base):
    __tablename__ = "tasks"
    id: Mapped[uuid.UUID] = uuid_pk()
    kind: Mapped[str] = mapped_column(String(80), index=True)
    agent: Mapped[str] = mapped_column(String(60), index=True)
    status: Mapped[TaskStatus] = mapped_column(_enum(TaskStatus, "task_status"), default=TaskStatus.PENDING)
    priority: Mapped[int] = mapped_column(Integer, default=100)
    title: Mapped[str] = mapped_column(String(300))
    payload: Mapped[dict[str, Any]] = mapped_column(JsonType, default=dict)
    result: Mapped[dict[str, Any] | None] = mapped_column(JsonType)
    error: Mapped[str | None] = mapped_column(Text)
    waiting_reason: Mapped[str | None] = mapped_column(Text)
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    max_attempts: Mapped[int] = mapped_column(Integer, default=5)
    run_after: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    lease_owner: Mapped[str | None] = mapped_column(String(120))
    lease_expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    idempotency_key: Mapped[str | None] = mapped_column(String(200), unique=True)
    parent_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("tasks.id", ondelete="SET NULL"))
    workflow_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("workflows.id", ondelete="SET NULL"))
    game_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("games.id", ondelete="SET NULL"))
    created_by: Mapped[str] = mapped_column(String(80), default="system")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    __table_args__ = (
        Index("ix_tasks_claimable", "status", "run_after", "priority"),
        CheckConstraint("attempts >= 0", name="ck_tasks_attempts_nonneg"),
    )


class TaskDependency(Base):
    __tablename__ = "task_dependencies"
    task_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("tasks.id", ondelete="CASCADE"), primary_key=True)
    depends_on_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("tasks.id", ondelete="CASCADE"), primary_key=True, index=True
    )


class WorkflowStatus(enum.StrEnum):
    ACTIVE = "active"
    PAUSED = "paused"
    COMPLETED = "completed"
    FAILED = "failed"
    CANCELLED = "cancelled"


class Workflow(TimestampMixin, Base):
    """A multi-step business process (e.g. "develop game X", "optimize D1 retention of Y")."""

    __tablename__ = "workflows"
    id: Mapped[uuid.UUID] = uuid_pk()
    kind: Mapped[str] = mapped_column(String(80), index=True)
    status: Mapped[WorkflowStatus] = mapped_column(
        _enum(WorkflowStatus, "workflow_status"), default=WorkflowStatus.ACTIVE
    )
    game_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("games.id", ondelete="SET NULL"))
    current_step: Mapped[str | None] = mapped_column(String(80))
    state: Mapped[dict[str, Any]] = mapped_column(JsonType, default=dict)
    objective: Mapped[str | None] = mapped_column(Text)


# --------------------------------------------------------------------------------------
# Approvals
# --------------------------------------------------------------------------------------


class ApprovalStatus(enum.StrEnum):
    PENDING = "pending"
    APPROVED = "approved"
    REJECTED = "rejected"
    EXPIRED = "expired"


class Approval(Base):
    __tablename__ = "approvals"
    id: Mapped[uuid.UUID] = uuid_pk()
    kind: Mapped[str] = mapped_column(String(60))  # release | campaign_funding | risky_change | ...
    title: Mapped[str] = mapped_column(String(300))
    summary: Mapped[str] = mapped_column(Text, default="")
    payload: Mapped[dict[str, Any]] = mapped_column(JsonType, default=dict)
    status: Mapped[ApprovalStatus] = mapped_column(
        _enum(ApprovalStatus, "approval_status"), default=ApprovalStatus.PENDING
    )
    requested_by: Mapped[str] = mapped_column(String(60))
    task_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("tasks.id", ondelete="SET NULL"))
    game_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("games.id", ondelete="SET NULL"))
    decided_by: Mapped[str | None] = mapped_column(String(320))
    decision_note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


# --------------------------------------------------------------------------------------
# Activity & audit
# --------------------------------------------------------------------------------------


class ActivityKind(enum.StrEnum):
    DECISION = "decision"
    TASK = "task"
    API_CALL = "api_call"
    FILE_CHANGE = "file_change"
    TEST = "test"
    RELEASE = "release"
    SPEND = "spend"
    ERROR = "error"
    SYSTEM = "system"


class Severity(enum.StrEnum):
    DEBUG = "debug"
    INFO = "info"
    WARNING = "warning"
    ERROR = "error"
    CRITICAL = "critical"


class ActivityEvent(Base):
    """Owner-facing transparency feed. Every agent decision/action lands here."""

    __tablename__ = "activity_events"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    ts: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), index=True)
    agent: Mapped[str] = mapped_column(String(60), index=True)
    kind: Mapped[ActivityKind] = mapped_column(_enum(ActivityKind, "activity_kind"))
    severity: Mapped[Severity] = mapped_column(_enum(Severity, "severity"), default=Severity.INFO)
    summary: Mapped[str] = mapped_column(String(500))
    reasoning: Mapped[str | None] = mapped_column(Text)
    detail: Mapped[dict[str, Any]] = mapped_column(JsonType, default=dict)
    task_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), index=True)
    game_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True), index=True)


class AuditLog(Base):
    """Security audit trail of owner/system changes to settings, secrets, permissions, money."""

    __tablename__ = "audit_log"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    ts: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now(), index=True)
    actor: Mapped[str] = mapped_column(String(320))
    action: Mapped[str] = mapped_column(String(120))
    target: Mapped[str | None] = mapped_column(String(300))
    before: Mapped[dict[str, Any] | None] = mapped_column(JsonType)
    after: Mapped[dict[str, Any] | None] = mapped_column(JsonType)
    ip: Mapped[str | None] = mapped_column(String(64))


# --------------------------------------------------------------------------------------
# Budget ledger
# --------------------------------------------------------------------------------------


class BudgetPeriodStatus(enum.StrEnum):
    SCHEDULED = "scheduled"
    ACTIVE = "active"
    CLOSED = "closed"


class BudgetPeriod(TimestampMixin, Base):
    __tablename__ = "budget_periods"
    id: Mapped[uuid.UUID] = uuid_pk()
    name: Mapped[str] = mapped_column(String(120))
    currency: Mapped[str] = mapped_column(String(3), default="EUR")
    total_limit_minor: Mapped[int] = mapped_column(BigInteger)
    max_daily_minor: Mapped[int | None] = mapped_column(BigInteger)
    max_per_game_minor: Mapped[int | None] = mapped_column(BigInteger)
    max_active_campaigns: Mapped[int] = mapped_column(Integer, default=2)
    max_concurrent_games: Mapped[int] = mapped_column(Integer, default=2)
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ends_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    status: Mapped[BudgetPeriodStatus] = mapped_column(
        _enum(BudgetPeriodStatus, "budget_period_status"), default=BudgetPeriodStatus.SCHEDULED
    )
    # Auto-create the next period with identical limits when this one ends (weekly budget).
    recurring: Mapped[bool] = mapped_column(Boolean, default=True)
    # Real money may only move when this is true. Off by default => simulation mode.
    real_spend_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    pause_rules: Mapped[dict[str, Any]] = mapped_column(JsonType, default=dict)
    created_by: Mapped[str] = mapped_column(String(320))

    __table_args__ = (
        CheckConstraint("total_limit_minor >= 0", name="ck_budget_total_nonneg"),
        CheckConstraint("ends_at > starts_at", name="ck_budget_period_order"),
    )


class LedgerEntryKind(enum.StrEnum):
    RESERVE = "reserve"  # hold funds before an external spending action
    RELEASE = "release"  # return (part of) a hold that will not be spent
    SPEND_OBSERVED = "spend_observed"  # spend reported by the platform (cumulative per reservation)


class LedgerEntry(Base):
    """Append-only. Balances are always derived, never stored."""

    __tablename__ = "ledger_entries"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    period_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("budget_periods.id"), index=True)
    reservation_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), index=True)
    kind: Mapped[LedgerEntryKind] = mapped_column(_enum(LedgerEntryKind, "ledger_entry_kind"))
    amount_minor: Mapped[int] = mapped_column(BigInteger)
    game_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("games.id"))
    campaign_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("campaigns.id"))
    spend_date: Mapped[date | None] = mapped_column(Date)
    simulated: Mapped[bool] = mapped_column(Boolean, default=True)
    idempotency_key: Mapped[str] = mapped_column(String(200), unique=True)
    actor: Mapped[str] = mapped_column(String(80))
    note: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    __table_args__ = (CheckConstraint("amount_minor >= 0", name="ck_ledger_amount_nonneg"),)


# --------------------------------------------------------------------------------------
# Roblox integration
# --------------------------------------------------------------------------------------


class RobloxIntegration(TimestampMixin, Base):
    """The owner's Roblox Community (group) that every experience must belong to."""

    __tablename__ = "roblox_integrations"
    id: Mapped[uuid.UUID] = uuid_pk()
    group_id: Mapped[int] = mapped_column(BigInteger, unique=True)
    group_name: Mapped[str | None] = mapped_column(String(200))
    api_key_secret_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("secrets.id", ondelete="SET NULL"))
    status: Mapped[str] = mapped_column(String(40), default="unverified")  # unverified|verified|error
    last_verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    last_error: Mapped[str | None] = mapped_column(Text)
    verified_scopes: Mapped[list[Any]] = mapped_column(JsonType, default=list)


class ExperienceSlot(TimestampMixin, Base):
    """A Roblox experience (universe + root place) owned by the community.

    Open Cloud cannot create new experiences, so the owner pre-creates empty experiences in the
    community and registers them here; the factory assigns a slot to a game when publishing.
    """

    __tablename__ = "experience_slots"
    id: Mapped[uuid.UUID] = uuid_pk()
    universe_id: Mapped[int] = mapped_column(BigInteger, unique=True)
    root_place_id: Mapped[int] = mapped_column(BigInteger)
    label: Mapped[str | None] = mapped_column(String(200))
    game_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("games.id", ondelete="SET NULL"), unique=True)
    owner_type: Mapped[str | None] = mapped_column(String(20))  # "group" | "user" (as reported by Roblox)
    owner_id: Mapped[int | None] = mapped_column(BigInteger)
    ownership_verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    ownership_ok: Mapped[bool] = mapped_column(Boolean, default=False)
    environment: Mapped[str] = mapped_column(String(20), default="production")  # production | testing


# --------------------------------------------------------------------------------------
# Style reference (owner's reference projects: e.g. "Loot to Enchant", "Snipe for Pets")
# --------------------------------------------------------------------------------------


class ReferenceProject(TimestampMixin, Base):
    __tablename__ = "reference_projects"
    id: Mapped[uuid.UUID] = uuid_pk()
    name: Mapped[str] = mapped_column(String(200))
    source_type: Mapped[str] = mapped_column(String(30))  # rbxlx | style_json | rojo
    location: Mapped[str] = mapped_column(String(1000))  # path relative to reference_dir
    checksum: Mapped[str | None] = mapped_column(String(64))
    is_active: Mapped[bool] = mapped_column(Boolean, default=False)
    style_profile: Mapped[dict[str, Any] | None] = mapped_column(JsonType)
    profile_extracted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    last_verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    last_error: Mapped[str | None] = mapped_column(Text)
    notes: Mapped[str | None] = mapped_column(Text)


# --------------------------------------------------------------------------------------
# Portfolio
# --------------------------------------------------------------------------------------


class GameStatus(enum.StrEnum):
    CONCEPT = "concept"
    DESIGNING = "designing"
    DEVELOPING = "developing"
    TESTING = "testing"
    RELEASE_CANDIDATE = "release_candidate"
    LIVE = "live"
    PAUSED = "paused"
    RETIRED = "retired"


class Game(TimestampMixin, Base):
    __tablename__ = "games"
    id: Mapped[uuid.UUID] = uuid_pk()
    slug: Mapped[str] = mapped_column(String(80), unique=True)
    name: Mapped[str] = mapped_column(String(200))
    genre: Mapped[str] = mapped_column(String(80))
    status: Mapped[GameStatus] = mapped_column(_enum(GameStatus, "game_status"), default=GameStatus.CONCEPT)
    description: Mapped[str] = mapped_column(Text, default="")
    concept_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("game_concepts.id", ondelete="SET NULL"))
    reference_project_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("reference_projects.id"))
    repo_path: Mapped[str | None] = mapped_column(String(1000))
    current_version: Mapped[str | None] = mapped_column(String(40))
    live_release_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))

    releases: Mapped[list[Release]] = relationship(back_populates="game", foreign_keys="Release.game_id")


class GameConcept(TimestampMixin, Base):
    __tablename__ = "game_concepts"
    id: Mapped[uuid.UUID] = uuid_pk()
    title: Mapped[str] = mapped_column(String(200))
    genre: Mapped[str] = mapped_column(String(80))
    pitch: Mapped[str] = mapped_column(Text)
    core_loop: Mapped[str] = mapped_column(Text, default="")
    # Evidence that the genre/mechanics are proven: comparable successful experiences + sources.
    evidence: Mapped[list[Any]] = mapped_column(JsonType, default=list)
    scores: Mapped[dict[str, Any]] = mapped_column(JsonType, default=dict)
    total_score: Mapped[float | None] = mapped_column(Float)
    status: Mapped[str] = mapped_column(String(30), default="proposed")  # proposed|selected|rejected
    rejection_reason: Mapped[str | None] = mapped_column(Text)
    created_by_task: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))


class DesignDocument(TimestampMixin, Base):
    __tablename__ = "design_documents"
    id: Mapped[uuid.UUID] = uuid_pk()
    game_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("games.id", ondelete="CASCADE"), index=True)
    version: Mapped[int] = mapped_column(Integer, default=1)
    content: Mapped[dict[str, Any]] = mapped_column(JsonType)
    created_by_task: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    __table_args__ = (UniqueConstraint("game_id", "version"),)


class ReleaseStatus(enum.StrEnum):
    BUILDING = "building"
    TESTING = "testing"
    CANDIDATE = "candidate"
    AWAITING_APPROVAL = "awaiting_approval"
    PUBLISHING = "publishing"
    PUBLISHED = "published"
    VERIFIED = "verified"
    FAILED = "failed"
    ROLLED_BACK = "rolled_back"


class Release(TimestampMixin, Base):
    __tablename__ = "releases"
    id: Mapped[uuid.UUID] = uuid_pk()
    game_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("games.id", ondelete="CASCADE"), index=True)
    version_label: Mapped[str] = mapped_column(String(40))
    git_commit: Mapped[str | None] = mapped_column(String(64))
    artifact_sha256: Mapped[str | None] = mapped_column(String(64))
    status: Mapped[ReleaseStatus] = mapped_column(
        _enum(ReleaseStatus, "release_status"), default=ReleaseStatus.BUILDING
    )
    gate_results: Mapped[dict[str, Any]] = mapped_column(JsonType, default=dict)
    changelog: Mapped[str] = mapped_column(Text, default="")
    objective: Mapped[str | None] = mapped_column(Text)
    success_metric: Mapped[dict[str, Any] | None] = mapped_column(JsonType)
    universe_id: Mapped[int | None] = mapped_column(BigInteger)
    place_id: Mapped[int | None] = mapped_column(BigInteger)
    place_version_number: Mapped[int | None] = mapped_column(Integer)
    published_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    previous_release_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))

    game: Mapped[Game] = relationship(back_populates="releases", foreign_keys=[game_id])
    __table_args__ = (UniqueConstraint("game_id", "version_label"),)


class TestRun(Base):
    __tablename__ = "test_runs"
    id: Mapped[uuid.UUID] = uuid_pk()
    game_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("games.id", ondelete="CASCADE"), index=True)
    release_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("releases.id", ondelete="CASCADE"))
    gate: Mapped[str] = mapped_column(String(4))  # A | B | C | D
    status: Mapped[str] = mapped_column(String(20))  # passed | failed | error | skipped
    mandatory: Mapped[bool] = mapped_column(Boolean, default=True)
    report: Mapped[dict[str, Any]] = mapped_column(JsonType, default=dict)
    task_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


# --------------------------------------------------------------------------------------
# Advertising (Phase 5) & analytics (Phase 4)
# --------------------------------------------------------------------------------------


class Campaign(TimestampMixin, Base):
    __tablename__ = "campaigns"
    id: Mapped[uuid.UUID] = uuid_pk()
    game_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("games.id", ondelete="CASCADE"), index=True)
    period_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("budget_periods.id"))
    external_id: Mapped[str | None] = mapped_column(String(120), unique=True)
    mode: Mapped[str] = mapped_column(String(20), default="simulation")  # simulation | real | manual
    status: Mapped[str] = mapped_column(String(30), default="draft")
    daily_budget_minor: Mapped[int | None] = mapped_column(BigInteger)
    total_budget_minor: Mapped[int | None] = mapped_column(BigInteger)
    creative: Mapped[dict[str, Any]] = mapped_column(JsonType, default=dict)
    metrics: Mapped[dict[str, Any]] = mapped_column(JsonType, default=dict)
    creation_idempotency_key: Mapped[str] = mapped_column(String(200), unique=True)


class MetricPoint(Base):
    """Daily time series. Only values actually obtained from a supported source are stored."""

    __tablename__ = "metric_points"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    game_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("games.id", ondelete="CASCADE"))
    metric: Mapped[str] = mapped_column(String(80))
    day: Mapped[date] = mapped_column(Date)
    value: Mapped[float] = mapped_column(Float)
    source: Mapped[str] = mapped_column(String(80))
    collected_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    __table_args__ = (UniqueConstraint("game_id", "metric", "day", "source"),)


# --------------------------------------------------------------------------------------
# Memory / knowledge base
# --------------------------------------------------------------------------------------


class EvidenceLevel(enum.StrEnum):
    SPECULATION = "speculation"
    OBSERVED = "observed"  # seen in data, uncontrolled
    REPEATED = "repeated"  # seen across multiple games
    EXPERIMENT = "experiment"  # confirmed by a controlled experiment


class KnowledgeEntry(TimestampMixin, Base):
    __tablename__ = "knowledge_entries"
    id: Mapped[uuid.UUID] = uuid_pk()
    kind: Mapped[str] = mapped_column(String(40))  # mechanic | bug | experiment | advertising | preference
    title: Mapped[str] = mapped_column(String(300))
    body: Mapped[str] = mapped_column(Text)
    evidence_level: Mapped[EvidenceLevel] = mapped_column(
        _enum(EvidenceLevel, "evidence_level"), default=EvidenceLevel.SPECULATION
    )
    tags: Mapped[list[Any]] = mapped_column(JsonType, default=list)
    game_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("games.id", ondelete="SET NULL"))
    source_task_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))


class LlmUsage(Base):
    __tablename__ = "llm_usage"
    id: Mapped[int] = mapped_column(BigInteger, primary_key=True, autoincrement=True)
    ts: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
    provider: Mapped[str] = mapped_column(String(40))
    model: Mapped[str] = mapped_column(String(80))
    agent: Mapped[str] = mapped_column(String(60))
    task_id: Mapped[uuid.UUID | None] = mapped_column(UUID(as_uuid=True))
    input_tokens: Mapped[int] = mapped_column(Integer, default=0)
    output_tokens: Mapped[int] = mapped_column(Integer, default=0)
    cache_read_tokens: Mapped[int] = mapped_column(Integer, default=0)
    request_id: Mapped[str | None] = mapped_column(String(120))
    stop_reason: Mapped[str | None] = mapped_column(String(40))
