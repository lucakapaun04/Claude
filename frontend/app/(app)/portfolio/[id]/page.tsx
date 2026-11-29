"use client";

import { use, useState } from "react";
import { Badge, Card, CardHeader, Empty, KeyValue, PageHeader, StatusBadge, cx } from "@/components/ui";
import { useApi } from "@/lib/api";
import { dateTime, money, relTime, titleCase } from "@/lib/format";
import type { Game, Task } from "@/lib/types";

interface ReleaseRow {
  id: string;
  version: string;
  status: string;
  commit: string | null;
  place_version: number | null;
  published_at: string | null;
  objective: string | null;
  changelog: string;
  success_metric: Record<string, unknown> | null;
  gates: Record<string, boolean>;
}

type GameDetail = Game & {
  repo_path: string | null;
  tasks: Task[];
  experience: { universe_id: number; place_id: number } | null;
  concept: { pitch: string; core_loop: string; evidence: { name: string; url: string; evidence: string }[]; total_score: number } | null;
  design: { version: number; sections: Record<string, string>; balance: { metrics: Record<string, number | null> } | null } | null;
  releases: ReleaseRow[];
  tests: { gate: string; status: string; report: Record<string, unknown>; created_at: string }[];
  metrics: { metric: string; day: string; value: number }[];
  campaigns: { mode: string; status: string; daily_budget_minor: number | null }[];
};

function Sparkline({ points }: { points: number[] }) {
  if (points.length < 2) return <span className="text-faint">—</span>;
  const max = Math.max(...points), min = Math.min(...points);
  const d = points.map((v, i) => `${(i / (points.length - 1)) * 100},${28 - ((v - min) / (max - min || 1)) * 26}`).join(" ");
  return (
    <svg viewBox="0 0 100 30" className="h-7 w-28" preserveAspectRatio="none" aria-hidden>
      <polyline points={d} fill="none" stroke="var(--accent)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export default function GamePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data: g } = useApi<GameDetail>(`/api/games/${id}`, { refreshInterval: 15000 });
  const [open, setOpen] = useState<string | null>(null);
  if (!g) return null;
  const series = new Map<string, { day: string; value: number }[]>();
  g.metrics.forEach((m) => series.set(m.metric, [...(series.get(m.metric) ?? []), m]));

  return (
    <>
      <PageHeader
        title={g.name}
        description={g.description}
        action={
          <div className="flex items-center gap-2">
            <Badge>{titleCase(g.genre)}</Badge>
            <StatusBadge status={g.status} />
          </div>
        }
      />
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Status" />
          <div className="px-5 pb-5">
            <KeyValue
              items={[
                ["Version", g.current_version ?? "unreleased"],
                ["Experience", g.experience ? <a key="x" className="text-accent hover:underline" href={`https://www.roblox.com/games/${g.experience.place_id}`} target="_blank" rel="noreferrer">place {g.experience.place_id} ↗</a> : "not published yet"],
                ["Repository", <span key="r" className="num break-all text-[12px]">{g.repo_path ?? "—"}</span>],
                ["Created", dateTime(g.created_at)],
              ]}
            />
          </div>
        </Card>

        <Card>
          <CardHeader title="Why this game" hint={g.concept ? `Concept score ${g.concept.total_score}` : undefined} />
          {g.concept ? (
            <div className="space-y-3 px-5 pb-5 text-[13px]">
              <p className="leading-relaxed">{g.concept.core_loop}</p>
              <div className="text-[12px] text-muted">Proven by comparable experiences:</div>
              <ul className="space-y-1">
                {g.concept.evidence.map((e) => (
                  <li key={e.url} className="text-[12.5px]">
                    <a className="text-accent hover:underline" href={e.url} target="_blank" rel="noreferrer">{e.name}</a>
                    <span className="text-muted"> — {e.evidence}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : <Empty title="No concept record" />}
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title="Releases" hint="Every release lists its gate results, objective and measured outcome." />
          {g.releases.length ? (
            <ul className="divide-y divide-line/70 border-t border-line/70">
              {g.releases.map((r) => (
                <li key={r.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-[13px]">
                  <span className="num w-10 font-medium">{r.version}</span>
                  <StatusBadge status={r.status} />
                  <span className="flex gap-1">
                    {["A", "B", "C", "D"].map((gate) => (
                      <Badge key={gate} tone={r.gates[gate] === undefined ? "neutral" : r.gates[gate] ? "ok" : "danger"}>{gate}</Badge>
                    ))}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-muted">{r.objective ?? r.changelog}</span>
                  {r.success_metric && "outcome" in r.success_metric && <Badge tone={r.success_metric.outcome === "improved" ? "ok" : r.success_metric.outcome === "worse" ? "danger" : "neutral"}>{String(r.success_metric.outcome)}</Badge>}
                  <span className="text-[12px] text-muted">{r.published_at ? `published ${relTime(r.published_at)}` : r.commit?.slice(0, 8)}</span>
                </li>
              ))}
            </ul>
          ) : <Empty title="No releases yet" />}
        </Card>

        <Card>
          <CardHeader title="Analytics" hint="Only values delivered by Roblox's Analytics Query API." />
          {series.size ? (
            <ul className="divide-y divide-line/70 border-t border-line/70">
              {[...series.entries()].map(([metric, pts]) => (
                <li key={metric} className="flex items-center gap-3 px-5 py-2 text-[13px]">
                  <span className="flex-1">{titleCase(metric.replace(/([a-z])([A-Z])/g, "$1 $2"))}</span>
                  <Sparkline points={pts.map((p) => p.value)} />
                  <span className="num w-16 text-right">{pts[pts.length - 1]!.value < 1 ? `${(pts[pts.length - 1]!.value * 100).toFixed(1)}%` : pts[pts.length - 1]!.value.toFixed(0)}</span>
                </li>
              ))}
            </ul>
          ) : <Empty title="No verified metrics yet">Collected daily once the game is live.</Empty>}
          {g.campaigns.length > 0 && (
            <div className="border-t border-line/70 px-5 py-3 text-[12.5px] text-muted">
              Advertising: {g.campaigns.map((c) => `${c.mode} · ${money(c.daily_budget_minor)}/day`).join(", ")}
            </div>
          )}
        </Card>

        <Card>
          <CardHeader title="Quality gates" hint="Latest reports" />
          {g.tests.length ? (
            <ul className="divide-y divide-line/70 border-t border-line/70">
              {g.tests.slice(0, 8).map((t, i) => (
                <li key={i} className="px-5 py-2 text-[13px]">
                  <button className="flex w-full items-center gap-3 text-left" onClick={() => setOpen(open === `t${i}` ? null : `t${i}`)}>
                    <Badge>Gate {t.gate}</Badge>
                    <StatusBadge status={t.status === "passed" ? "succeeded" : "failed"} />
                    <span className="ml-auto text-[12px] text-muted">{relTime(t.created_at)}</span>
                  </button>
                  {open === `t${i}` && <pre className="num mt-2 max-h-60 overflow-auto rounded-lg bg-surface-2 p-2 text-[11px] text-muted">{JSON.stringify(t.report, null, 2)}</pre>}
                </li>
              ))}
            </ul>
          ) : <Empty title="No test runs yet" />}
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title={g.design ? `Design document v${g.design.version}` : "Design document"} hint={g.design?.balance ? `Simulated: first chest ${g.design.balance.metrics.first_chest_s}s · first rebirth ${Math.round((g.design.balance.metrics.first_rebirth_s ?? 0) / 60)} min` : undefined} />
          {g.design ? (
            <ul className="divide-y divide-line/70 border-t border-line/70">
              {Object.entries(g.design.sections).map(([k, v]) => (
                <li key={k}>
                  <button className="flex w-full items-center justify-between px-5 py-2.5 text-left text-[13px] hover:bg-surface-2/50" onClick={() => setOpen(open === k ? null : k)}>
                    <span>{titleCase(k)}</span>
                    <span className={cx("text-muted transition-transform", open === k && "rotate-90")}>›</span>
                  </button>
                  {open === k && <p className="whitespace-pre-wrap px-5 pb-4 text-[13px] leading-relaxed text-muted">{v}</p>}
                </li>
              ))}
            </ul>
          ) : <Empty title="Not designed yet" />}
        </Card>
      </div>
    </>
  );
}
