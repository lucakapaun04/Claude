export type Severity = "debug" | "info" | "warning" | "error" | "critical";

export interface ActivityEvent {
  id: number;
  ts: string;
  agent: string;
  kind: string;
  severity: Severity;
  summary: string;
  reasoning: string | null;
  detail: Record<string, unknown>;
  task_id: string | null;
  game_id: string | null;
}

export interface Task {
  id: string;
  kind: string;
  agent: string;
  status: string;
  priority: number;
  title: string;
  attempts: number;
  max_attempts: number;
  waiting_reason: string | null;
  error: string | null;
  run_after: string;
  game_id: string | null;
  parent_id: string | null;
  created_by: string;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
}

export interface TaskDetail extends Task {
  payload: Record<string, unknown>;
  result: Record<string, unknown> | null;
  error_full: string | null;
  depends_on: string[];
  children: Task[];
  events: ActivityEvent[];
}

export interface ReadinessCheck {
  id: string;
  label: string;
  ok: boolean;
  detail: string;
  blocks: string[];
}

export interface BudgetSnapshot {
  period: string;
  currency: string;
  limit_minor: number;
  exposure_minor: number;
  observed_minor: number;
  available_minor: number;
  real_spend_enabled: boolean;
  ends_at: string;
}

export interface Overview {
  games: { total: number; by_status: Record<string, number> };
  tasks: Record<string, number>;
  running: Task[];
  alerts: ActivityEvent[];
  recent: ActivityEvent[];
  pending_approvals: number;
  active_campaigns: number;
  budget: BudgetSnapshot | null;
  players: number | null;
  revenue: number | null;
  readiness: ReadinessCheck[];
  orchestrator: { last_tick: string | null; decisions: Record<string, string> };
}

export interface AgentInfo {
  name: string;
  title: string;
  phase: number;
  description: string;
  operational: boolean;
  task_kinds: { kind: string; description: string }[];
  running: number;
  pending: number;
  failed: number;
  succeeded: number;
}

export interface BudgetPeriod {
  id: string;
  name: string;
  currency: string;
  total_limit_minor: number;
  max_daily_minor: number | null;
  max_per_game_minor: number | null;
  max_active_campaigns: number;
  max_concurrent_games: number;
  starts_at: string;
  ends_at: string;
  status: string;
  recurring: boolean;
  real_spend_enabled: boolean;
  pause_rules: Record<string, number | null>;
  balance: {
    exposure_minor: number;
    held_minor: number;
    observed_minor: number;
    available_minor: number;
    by_game: Record<string, number>;
    by_day: Record<string, number>;
  };
}

export interface SecretInfo {
  id: string;
  name: string;
  kind: string;
  fingerprint: string;
  hint: string;
  created_at: string | null;
  rotated_at: string | null;
}

export interface ExperienceSlot {
  id: string;
  universe_id: number;
  root_place_id: number;
  label: string | null;
  game_id: string | null;
  owner_type: string | null;
  owner_id: number | null;
  ownership_ok: boolean;
  ownership_verified_at: string | null;
  environment: string;
}

export interface RobloxState {
  community: {
    group_id: number;
    group_name: string | null;
    status: string;
    last_verified_at: string | null;
    last_error: string | null;
    scopes: { name?: string; operations?: string[] }[];
  } | null;
  api_key: SecretInfo | null;
  slots: ExperienceSlot[];
}

export interface ReferenceProject {
  id: string;
  name: string;
  source_type: string;
  location: string;
  is_active: boolean;
  checksum: string | null;
  profile_extracted_at: string | null;
  last_verified_at: string | null;
  last_error: string | null;
  summary: { gui_objects: number; palette: string[]; fonts: string[]; tweens: number } | null;
  profile?: Record<string, unknown>;
}

export interface Approval {
  id: string;
  kind: string;
  title: string;
  summary: string;
  payload: Record<string, unknown>;
  status: string;
  requested_by: string;
  task_id: string | null;
  game_id: string | null;
  decided_by: string | null;
  decision_note: string | null;
  created_at: string;
  decided_at: string | null;
}

export interface Game {
  id: string;
  slug: string;
  name: string;
  genre: string;
  status: string;
  description: string;
  current_version: string | null;
  created_at: string;
  updated_at: string;
}

export interface Permission {
  agent: string;
  action: string;
  allowed: boolean;
  requires_approval: boolean;
}

export type SettingsDoc = Record<string, Record<string, unknown>>;
