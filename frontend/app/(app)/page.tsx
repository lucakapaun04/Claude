"use client";

import Link from "next/link";
import { ActivityList, ReadinessList } from "@/components/feed";
import { Button, Card, CardHeader, Empty, PageHeader, Skeleton, Stat, StatusBadge } from "@/components/ui";
import { api, useApi } from "@/lib/api";
import { money, relTime } from "@/lib/format";
import type { Overview } from "@/lib/types";

function BudgetBar({ b }: { b: NonNullable<Overview["budget"]> }) {
  const pct = b.limit_minor ? Math.min(100, (b.exposure_minor / b.limit_minor) * 100) : 0;
  const obs = b.limit_minor ? Math.min(100, (b.observed_minor / b.limit_minor) * 100) : 0;
  return (
    <div className="px-5 pb-4">
      <div className="relative h-1.5 overflow-hidden rounded-full bg-surface-2">
        <div className="absolute inset-y-0 left-0 rounded-full bg-accent/35 transition-[width] duration-500" style={{ width: `${pct}%` }} />
        <div className="absolute inset-y-0 left-0 rounded-full bg-accent transition-[width] duration-500" style={{ width: `${obs}%` }} />
      </div>
      <div className="mt-2 flex justify-between text-[12px] text-muted">
        <span>
          <span className="num text-ink">{money(b.observed_minor, b.currency)}</span> spent ·{" "}
          <span className="num">{money(b.exposure_minor - b.observed_minor, b.currency)}</span> reserved
        </span>
        <span>ends {relTime(b.ends_at).replace("ago", "")}</span>
      </div>
    </div>
  );
}

export default function OverviewPage() {
  const { data: o, mutate } = useApi<Overview>("/api/overview", { refreshInterval: 15000 });
  const blocked = o?.readiness.filter((r) => !r.ok) ?? [];
  const running = o?.tasks.running ?? 0;
  const queued = (o?.tasks.pending ?? 0) + (o?.tasks.waiting ?? 0);

  return (
    <>
      <PageHeader
        title="Overview"
        description="What the factory is doing right now, what it has spent, and what is holding it back."
        action={
          <Button
            size="sm"
            onClick={async () => {
              await api("/api/orchestrator/tick", { method: "POST" });
              setTimeout(() => mutate(), 1500);
            }}
          >
            Run orchestrator now
          </Button>
        }
      />

      <Card className="grid grid-cols-2 divide-line max-md:[&>*:nth-child(n+3)]:border-t max-md:[&>*:nth-child(n+3)]:border-line max-md:[&>*:nth-child(even)]:border-l max-md:[&>*:nth-child(even)]:border-line md:grid-cols-4 md:divide-x">
        {o ? (
          <>
            <Stat label="Games" value={o.games.total} sub={o.games.total ? `${o.games.by_status.live ?? 0} live` : "none yet"} />
            <Stat
              label="Active players"
              value={o.players ?? "—"}
              muted={o.players === null}
              sub={o.players === null ? "no verified analytics source" : "concurrent"}
            />
            <Stat
              label="Revenue (est.)"
              value={o.revenue === null ? "—" : o.revenue}
              muted={o.revenue === null}
              sub={o.revenue === null ? "available with analytics (Phase 4)" : "last 7 days"}
            />
            <Stat
              label="Ad spend"
              value={o.budget ? money(o.budget.observed_minor, o.budget.currency) : "—"}
              muted={!o.budget}
              sub={o.budget ? `of ${money(o.budget.limit_minor, o.budget.currency)} · ${o.budget.real_spend_enabled ? "real" : "simulation"}` : "no budget authorised"}
            />
          </>
        ) : (
          Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="space-y-2 px-5 py-4">
              <Skeleton className="w-16" />
              <Skeleton className="h-6 w-20" />
            </div>
          ))
        )}
      </Card>

      <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_380px]">
        <div className="space-y-5">
          <Card>
            <CardHeader
              title="Agent activity"
              hint={`${running} running · ${queued} queued · ${o?.active_campaigns ?? 0} active campaigns`}
              action={
                <Link href="/activity" className="text-[12.5px] text-muted hover:text-ink">
                  Full feed →
                </Link>
              }
            />
            {o?.running.length ? (
              <ul className="mb-2 border-y border-line/70 bg-surface-2/40">
                {o.running.map((t) => (
                  <li key={t.id} className="flex items-center gap-3 px-5 py-2 text-[13px]">
                    <StatusBadge status={t.status} />
                    <span className="truncate">{t.title}</span>
                    <span className="ml-auto text-[12px] text-muted">{t.agent}</span>
                  </li>
                ))}
              </ul>
            ) : null}
            {o ? <ActivityList items={o.recent} empty="No agent activity yet. Start the worker and scheduler." /> : <div className="space-y-3 p-5"><Skeleton /><Skeleton className="w-2/3" /></div>}
          </Card>

          {o && Object.keys(o.orchestrator.decisions).length > 0 && (
            <Card>
              <CardHeader title="Current orchestrator stance" hint="Latest standing decisions from the control loop." />
              <ul className="space-y-1 px-5 pb-4 text-[13.5px]">
                {Object.entries(o.orchestrator.decisions).map(([k, v]) => (
                  <li key={k} className="flex gap-2">
                    <span className="w-20 shrink-0 text-[12px] capitalize text-muted">{k}</span>
                    <span>{v}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>

        <div className="space-y-5">
          <Card>
            <CardHeader title="Budget" hint={o?.budget ? o.budget.period : undefined} action={<Link href="/budget" className="text-[12.5px] text-muted hover:text-ink">Manage →</Link>} />
            {o?.budget ? (
              <>
                <div className="px-5 pb-3">
                  <div className="num text-[22px] font-semibold tracking-tight">{money(o.budget.available_minor, o.budget.currency)}</div>
                  <div className="text-[12px] text-muted">available this period</div>
                </div>
                <BudgetBar b={o.budget} />
              </>
            ) : (
              <Empty title="No spending authorised">
                Set a weekly budget so the advertising agent knows its hard limit.
              </Empty>
            )}
          </Card>

          <Card>
            <CardHeader
              title="Readiness"
              hint={blocked.length ? `${blocked.length} item${blocked.length > 1 ? "s" : ""} need your attention` : "Everything required is configured"}
              action={<Link href="/settings" className="text-[12.5px] text-muted hover:text-ink">Configure →</Link>}
            />
            {o ? <ReadinessList checks={o.readiness} compact /> : <div className="p-5"><Skeleton /></div>}
            <div className="h-2" />
          </Card>

          {o && o.alerts.length > 0 && (
            <Card>
              <CardHeader title="Critical alerts" hint="Errors from the last 48 hours." />
              <ActivityList items={o.alerts} />
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
