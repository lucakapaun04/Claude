"use client";

import { useEffect, useState } from "react";
import { Badge, Button, Card, CardHeader, Empty, ErrorNote, Field, Input, PageHeader, Stat, StatusBadge, Toggle } from "@/components/ui";
import { api, useApi } from "@/lib/api";
import { dateTime, money } from "@/lib/format";
import type { BudgetPeriod } from "@/lib/types";

interface LedgerRow {
  id: number;
  reservation_id: string;
  kind: string;
  amount_minor: number;
  simulated: boolean;
  actor: string;
  note: string | null;
  created_at: string;
}

function DailyChart({ p }: { p: BudgetPeriod }) {
  const start = new Date(p.starts_at);
  const days = Math.max(1, Math.round((new Date(p.ends_at).getTime() - start.getTime()) / 86400000));
  const series = Array.from({ length: Math.min(days, 31) }, (_, i) => {
    const d = new Date(start.getTime() + i * 86400000).toISOString().slice(0, 10);
    return { d, v: p.balance.by_day[d] ?? 0 };
  });
  const cap = p.max_daily_minor ?? Math.max(...series.map((s) => s.v), 1);
  const max = Math.max(cap, ...series.map((s) => s.v), 1);
  const W = 100 / series.length;
  return (
    <div className="px-5 pb-5">
      <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="h-28 w-full" role="img" aria-label="Exposure per day">
        {p.max_daily_minor && (
          <line x1="0" x2="100" y1={40 - (p.max_daily_minor / max) * 38} y2={40 - (p.max_daily_minor / max) * 38} stroke="var(--danger)" strokeDasharray="1 1" strokeWidth="0.25" />
        )}
        {series.map((s, i) => {
          const h = (s.v / max) * 38;
          return <rect key={s.d} x={i * W + W * 0.18} width={W * 0.64} y={40 - Math.max(h, 0.4)} height={Math.max(h, 0.4)} rx="0.6" fill={s.v ? "var(--accent)" : "var(--border)"}><title>{`${s.d}: ${money(s.v, p.currency)}`}</title></rect>;
        })}
      </svg>
      <div className="mt-1.5 flex justify-between text-[11.5px] text-muted">
        <span>{series[0]?.d}</span>
        {p.max_daily_minor && <span className="text-danger">daily cap {money(p.max_daily_minor, p.currency)}</span>}
        <span>{series[series.length - 1]?.d}</span>
      </div>
    </div>
  );
}

function NewPeriod({ onDone }: { onDone: () => void }) {
  const [f, setF] = useState({ total: "100", days: "7", daily: "20", perGame: "60", campaigns: "2", games: "2", recurring: true, real: false });
  const [err, setErr] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await api("/api/budget/periods", {
        method: "POST",
        json: {
          total_limit: Number(f.total),
          duration_days: Number(f.days),
          max_daily: f.daily ? Number(f.daily) : null,
          max_per_game: f.perGame ? Number(f.perGame) : null,
          max_active_campaigns: Number(f.campaigns),
          max_concurrent_games: Number(f.games),
          recurring: f.recurring,
          real_spend_enabled: f.real,
        },
      });
      onDone();
    } catch (e2) {
      setErr(e2);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form onSubmit={submit} className="space-y-4 px-5 pb-5">
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Total budget (EUR)"><Input inputMode="decimal" required value={f.total} onChange={set("total")} /></Field>
        <Field label="Period (days)"><Input inputMode="numeric" required value={f.days} onChange={set("days")} /></Field>
        <Field label="Max per day (EUR)"><Input inputMode="decimal" value={f.daily} onChange={set("daily")} /></Field>
        <Field label="Max per game (EUR)"><Input inputMode="decimal" value={f.perGame} onChange={set("perGame")} /></Field>
        <Field label="Max active campaigns"><Input inputMode="numeric" value={f.campaigns} onChange={set("campaigns")} /></Field>
        <Field label="Max simultaneous games"><Input inputMode="numeric" value={f.games} onChange={set("games")} /></Field>
      </div>
      <div className="flex flex-col gap-3 rounded-lg bg-surface-2 p-3.5">
        <label className="flex items-center justify-between gap-4 text-[13px]">
          <span>
            <span className="font-medium">Repeat weekly</span>
            <span className="block text-[12px] text-muted">A new period with the same limits starts automatically when this one ends.</span>
          </span>
          <Toggle label="Repeat" checked={f.recurring} onChange={(v) => setF({ ...f, recurring: v })} />
        </label>
        <label className="flex items-center justify-between gap-4 text-[13px]">
          <span>
            <span className="font-medium">Allow real spending</span>
            <span className="block text-[12px] text-muted">Off = simulation: campaigns are planned and booked against the ledger, but no money moves.</span>
          </span>
          <Toggle label="Real spend" checked={f.real} onChange={(v) => setF({ ...f, real: v })} />
        </label>
      </div>
      <ErrorNote error={err} />
      <Button variant="primary" type="submit" loading={busy}>Authorise budget</Button>
    </form>
  );
}

export default function BudgetPage() {
  const { data, mutate } = useApi<{ periods: BudgetPeriod[] }>("/api/budget");
  const current = data?.periods.find((p) => p.status === "active");
  const { data: ledger } = useApi<LedgerRow[]>(current ? `/api/budget/ledger?period_id=${current.id}` : null);
  const [showNew, setShowNew] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<unknown>(null);
  useEffect(() => {
    if (data && !current) setShowNew(true);
  }, [data, current]);

  const patch = async (body: Record<string, unknown>) => {
    if (!current) return;
    setBusy(true);
    setErr(null);
    try {
      await api(`/api/budget/periods/${current.id}`, { method: "PATCH", json: body });
      await mutate();
    } catch (e) {
      setErr(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Budget control"
        description="One ledger for every agent. Each spending action must reserve funds here first; reservations are atomic, idempotent and checked against total, daily and per-game limits. Observed spend that overtakes a reservation pauses the campaign."
        action={!showNew && <Button size="sm" onClick={() => setShowNew(true)}>New period</Button>}
      />

      {current && (
        <>
          <Card className="grid grid-cols-2 max-md:[&>*:nth-child(n+3)]:border-t max-md:[&>*:nth-child(n+3)]:border-line md:grid-cols-4 md:divide-x divide-line">
            <Stat label="Limit" value={money(current.total_limit_minor, current.currency)} sub={current.name} />
            <Stat label="Spent (observed)" value={money(current.balance.observed_minor, current.currency)} />
            <Stat label="Reserved" value={money(Math.max(current.balance.exposure_minor - current.balance.observed_minor, 0), current.currency)} />
            <Stat label="Available" value={money(current.balance.available_minor, current.currency)} sub={`until ${dateTime(current.ends_at)}`} />
          </Card>
          <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_360px]">
            <Card>
              <CardHeader title="Exposure per day" hint="Reservations and observed spend, by the day they may be spent." />
              <DailyChart p={current} />
            </Card>
            <Card>
              <CardHeader title="Controls" hint="Changes apply immediately and are audited." />
              <div className="space-y-3 px-5 pb-5 text-[13px]">
                <div className="flex items-center justify-between">
                  <span>Mode</span>
                  {current.real_spend_enabled ? <Badge tone="warn">real spending</Badge> : <Badge tone="accent">simulation</Badge>}
                </div>
                <div className="flex items-center justify-between">
                  <span>Real spending allowed</span>
                  <Toggle label="Real spend" checked={current.real_spend_enabled} disabled={busy} onChange={(v) => patch({ real_spend_enabled: v })} />
                </div>
                <div className="flex items-center justify-between">
                  <span>Repeat weekly</span>
                  <Toggle label="Recurring" checked={current.recurring} disabled={busy} onChange={(v) => patch({ recurring: v })} />
                </div>
                <div className="flex items-center justify-between text-muted"><span>Max per day</span><span className="num text-ink">{money(current.max_daily_minor, current.currency)}</span></div>
                <div className="flex items-center justify-between text-muted"><span>Max per game</span><span className="num text-ink">{money(current.max_per_game_minor, current.currency)}</span></div>
                <div className="flex items-center justify-between text-muted"><span>Active campaigns</span><span className="num text-ink">≤ {current.max_active_campaigns}</span></div>
                <div className="flex items-center justify-between text-muted"><span>Simultaneous games</span><span className="num text-ink">≤ {current.max_concurrent_games}</span></div>
                <ErrorNote error={err} />
                <Button variant="danger" size="sm" className="w-full" loading={busy} onClick={() => confirm("Close this period now? No further reservations will be possible.") && patch({ close: true })}>
                  Close period now
                </Button>
              </div>
            </Card>
          </div>
        </>
      )}

      {showNew && (
        <Card className="mt-5">
          <CardHeader
            title={current ? "Schedule a new period" : "Authorise a spending window"}
            hint="Example: €100 over 7 days, at most 2 games. Ad campaigns in Roblox are billed in USD ad credit; the advertising agent converts with a safety margin before reserving."
            action={current && <Button size="sm" variant="ghost" onClick={() => setShowNew(false)}>Cancel</Button>}
          />
          <NewPeriod onDone={() => { setShowNew(false); mutate(); }} />
        </Card>
      )}

      <Card className="mt-5">
        <CardHeader title="Ledger" hint="Append-only. Balances are always derived from these entries." />
        {!ledger?.length ? (
          <Empty title="No ledger entries">Nothing has been reserved or spent in this period.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-[13px]">
              <thead><tr className="text-left text-[12px] text-muted"><th className="px-5 py-2 font-normal">When</th><th className="px-3 py-2 font-normal">Type</th><th className="px-3 py-2 font-normal">Actor</th><th className="px-3 py-2 font-normal">Reservation</th><th className="px-5 py-2 text-right font-normal">Amount</th></tr></thead>
              <tbody className="divide-y divide-line/70 border-t border-line/70">
                {ledger.map((r) => (
                  <tr key={r.id}>
                    <td className="px-5 py-2 text-muted">{dateTime(r.created_at)}</td>
                    <td className="px-3 py-2"><StatusBadge status={r.kind} /> {r.simulated && <Badge tone="accent">sim</Badge>}</td>
                    <td className="px-3 py-2 text-muted">{r.actor}</td>
                    <td className="num px-3 py-2 text-muted">{r.reservation_id.slice(0, 8)}</td>
                    <td className="num px-5 py-2 text-right">{money(r.amount_minor, current?.currency)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {data && data.periods.filter((p) => p.status !== "active").length > 0 && (
        <Card className="mt-5">
          <CardHeader title="Other periods" />
          <ul className="divide-y divide-line/70 border-t border-line/70">
            {data.periods.filter((p) => p.status !== "active").map((p) => (
              <li key={p.id} className="flex items-center gap-3 px-5 py-2.5 text-[13px]">
                <StatusBadge status={p.status} />
                <span>{p.name}</span>
                <span className="ml-auto num text-muted">{money(p.balance.observed_minor, p.currency)} / {money(p.total_limit_minor, p.currency)}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}
