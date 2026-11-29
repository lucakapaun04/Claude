"use client";

import { useState } from "react";
import { relTime, titleCase } from "@/lib/format";
import type { ActivityEvent, ReadinessCheck } from "@/lib/types";
import { Badge, cx, Dot } from "./ui";

const SEV_TONE = { debug: "neutral", info: "neutral", warning: "warn", error: "danger", critical: "danger" } as const;
const KIND_LABEL: Record<string, string> = {
  decision: "Decision",
  task: "Task",
  api_call: "API",
  file_change: "Files",
  test: "Test",
  release: "Release",
  spend: "Spend",
  error: "Error",
  system: "System",
};

export function ActivityRow({ e, expandable = true }: { e: ActivityEvent; expandable?: boolean }) {
  const [open, setOpen] = useState(false);
  const hasMore = expandable && (e.reasoning || Object.keys(e.detail ?? {}).length > 0);
  return (
    <li className="enter group">
      <button
        disabled={!hasMore}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-start gap-3 px-5 py-2.5 text-left transition-colors hover:bg-surface-2/50 disabled:cursor-default"
      >
        <span className="mt-[7px]">
          <Dot tone={e.severity === "info" || e.severity === "debug" ? (e.kind === "decision" ? "accent" : "neutral") : SEV_TONE[e.severity]} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[13.5px] leading-snug text-ink">{e.summary}</span>
          <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[12px] text-muted">
            <span>{titleCase(e.agent)}</span>
            <span className="text-faint">·</span>
            <span>{KIND_LABEL[e.kind] ?? e.kind}</span>
            <span className="text-faint">·</span>
            <time dateTime={e.ts} title={new Date(e.ts).toLocaleString()}>
              {relTime(e.ts)}
            </time>
          </span>
        </span>
        {e.severity !== "info" && e.severity !== "debug" && <Badge tone={SEV_TONE[e.severity]}>{e.severity}</Badge>}
      </button>
      {open && (
        <div className="mx-5 mb-3 ml-[34px] space-y-2 rounded-lg bg-surface-2 p-3 text-[12.5px]">
          {e.reasoning && <p className="leading-relaxed text-muted">{e.reasoning}</p>}
          {Object.keys(e.detail ?? {}).length > 0 && (
            <pre className="num overflow-x-auto whitespace-pre-wrap break-all text-[11.5px] text-muted">
              {JSON.stringify(e.detail, null, 2)}
            </pre>
          )}
        </div>
      )}
    </li>
  );
}

export function ActivityList({ items, empty }: { items: ActivityEvent[]; empty?: string }) {
  if (!items.length) return <p className="px-5 py-8 text-center text-[13px] text-muted">{empty ?? "No activity yet."}</p>;
  return <ul className="divide-y divide-line/70">{items.map((e) => <ActivityRow key={e.id} e={e} />)}</ul>;
}

export function ReadinessList({ checks, compact }: { checks: ReadinessCheck[]; compact?: boolean }) {
  return (
    <ul className="divide-y divide-line/70">
      {checks.map((c) => (
        <li key={c.id} className={cx("flex items-start gap-3 px-5", compact ? "py-2" : "py-2.5")}>
          <span
            className={cx(
              "mt-0.5 grid size-4 shrink-0 place-items-center rounded-full text-[10px] font-bold",
              c.ok ? "bg-ok-soft text-ok" : "bg-warn-soft text-warn",
            )}
            aria-label={c.ok ? "ok" : "blocked"}
          >
            {c.ok ? "✓" : "!"}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-medium text-ink">{c.label}</span>
            <span className="block truncate text-[12px] text-muted" title={c.detail}>
              {c.detail}
            </span>
          </span>
          {!c.ok && !compact && <span className="hidden text-[11.5px] text-faint sm:block">blocks {c.blocks.join(", ")}</span>}
        </li>
      ))}
    </ul>
  );
}
