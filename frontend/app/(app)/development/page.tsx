"use client";

import { useState } from "react";
import { ActivityList } from "@/components/feed";
import { Badge, Button, Card, CardHeader, Drawer, Empty, KeyValue, PageHeader, StatusBadge, Tabs, cx } from "@/components/ui";
import { api, useApi } from "@/lib/api";
import { dateTime, relTime } from "@/lib/format";
import type { AgentInfo, Task, TaskDetail } from "@/lib/types";

const FILTERS = [
  { id: "active", label: "Active", q: "running,pending,waiting,awaiting_approval" },
  { id: "failed", label: "Failed", q: "failed" },
  { id: "done", label: "Completed", q: "succeeded,cancelled" },
  { id: "all", label: "All", q: "" },
] as const;
type FilterId = (typeof FILTERS)[number]["id"];

function TaskDrawer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const { data: t, mutate } = useApi<TaskDetail>(id ? `/api/tasks/${id}` : null, { refreshInterval: 5000 });
  const [busy, setBusy] = useState(false);
  const act = async (verb: "cancel" | "retry") => {
    setBusy(true);
    try {
      await api(`/api/tasks/${id}/${verb}`, { method: "POST" });
      await mutate();
    } finally {
      setBusy(false);
    }
  };
  return (
    <Drawer open={!!id} onClose={onClose} title={t?.title ?? "Task"}>
      {t && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={t.status} />
            <Badge>{t.kind}</Badge>
            <div className="ml-auto flex gap-2">
              {["failed", "cancelled"].includes(t.status) && (
                <Button size="sm" loading={busy} onClick={() => act("retry")}>Retry</Button>
              )}
              {!["succeeded", "failed", "cancelled"].includes(t.status) && (
                <Button size="sm" variant="danger" loading={busy} onClick={() => act("cancel")}>Cancel</Button>
              )}
            </div>
          </div>
          <KeyValue
            items={[
              ["Agent", t.agent],
              ["Attempts", `${t.attempts} / ${t.max_attempts}`],
              ["Created", `${dateTime(t.created_at)} by ${t.created_by}`],
              ["Started", dateTime(t.started_at)],
              ["Finished", dateTime(t.finished_at)],
              ["Next run", t.status === "pending" || t.status === "waiting" ? dateTime(t.run_after) : "—"],
              ["Depends on", t.depends_on.length ? t.depends_on.map((d) => d.slice(0, 8)).join(", ") : "—"],
            ]}
          />
          {t.waiting_reason && (
            <div className="rounded-lg border border-warn/30 bg-warn-soft p-3 text-[13px] text-warn">
              <div className="font-medium">Waiting for a precondition</div>
              <div className="mt-0.5">{t.waiting_reason}</div>
            </div>
          )}
          {t.error_full && (
            <div>
              <div className="mb-1.5 text-[12.5px] font-medium">Error</div>
              <pre className="num max-h-60 overflow-auto rounded-lg bg-surface-2 p-3 text-[11.5px] whitespace-pre-wrap text-danger">{t.error_full}</pre>
            </div>
          )}
          {t.result && (
            <div>
              <div className="mb-1.5 text-[12.5px] font-medium">Result</div>
              <pre className="num max-h-72 overflow-auto rounded-lg bg-surface-2 p-3 text-[11.5px] whitespace-pre-wrap text-muted">{JSON.stringify(t.result, null, 2)}</pre>
            </div>
          )}
          <div>
            <div className="mb-1.5 text-[12.5px] font-medium">Events</div>
            <div className="-mx-5"><ActivityList items={t.events} empty="No events recorded for this task." /></div>
          </div>
        </div>
      )}
    </Drawer>
  );
}

function AgentCard({ a }: { a: AgentInfo }) {
  return (
    <div className={cx("rounded-xl border border-line p-4 transition-colors", a.operational ? "bg-surface" : "bg-surface-2/40")}>
      <div className="flex items-start justify-between gap-2">
        <div className="text-[13.5px] font-medium">{a.title}</div>
        {a.operational ? <Badge tone="ok">operational</Badge> : <Badge>phase {a.phase}</Badge>}
      </div>
      <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{a.description}</p>
      <div className="num mt-3 flex gap-4 text-[12px] text-muted">
        <span><span className={cx(a.running > 0 && "text-accent")}>{a.running}</span> running</span>
        <span>{a.pending} queued</span>
        <span className={cx(a.failed > 0 && "text-danger")}>{a.failed} failed</span>
        <span>{a.succeeded} done</span>
      </div>
    </div>
  );
}

export default function DevelopmentPage() {
  const [filter, setFilter] = useState<FilterId>("active");
  const [open, setOpen] = useState<string | null>(null);
  const q = FILTERS.find((f) => f.id === filter)!.q;
  const { data: tasks } = useApi<Task[]>(`/api/tasks?limit=200${q ? `&status=${q}` : ""}`, { refreshInterval: 10000 });
  const { data: agents } = useApi<AgentInfo[]>("/api/agents", { refreshInterval: 15000 });

  return (
    <>
      <PageHeader
        title="Autonomous development"
        description="Every agent, every queued task, and why it is (or is not) running. Agents marked by phase are designed but not yet deployed — the factory never pretends they work."
      />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {agents?.map((a) => <AgentCard key={a.name} a={a} />)}
      </div>

      <Card className="mt-6">
        <div className="px-5 pt-3">
          <Tabs tabs={FILTERS.map(({ id, label }) => ({ id, label }))} value={filter} onChange={setFilter} />
        </div>
        {tasks && tasks.length === 0 ? (
          <Empty title="No tasks in this view">
            Tasks appear here as the orchestrator schedules work. Nothing is invented when there is nothing useful to do.
          </Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-[13px]">
              <thead>
                <tr className="text-left text-[12px] text-muted">
                  <th className="px-5 py-2.5 font-normal">Task</th>
                  <th className="px-3 py-2.5 font-normal">Agent</th>
                  <th className="px-3 py-2.5 font-normal">Status</th>
                  <th className="px-3 py-2.5 font-normal">Attempts</th>
                  <th className="px-5 py-2.5 text-right font-normal">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line/70 border-t border-line/70">
                {tasks?.map((t) => (
                  <tr key={t.id} onClick={() => setOpen(t.id)} className="cursor-pointer transition-colors hover:bg-surface-2/50">
                    <td className="max-w-[360px] px-5 py-2.5">
                      <div className="truncate text-ink">{t.title}</div>
                      <div className="truncate text-[12px] text-muted">{t.waiting_reason ?? t.error ?? t.kind}</div>
                    </td>
                    <td className="px-3 py-2.5 text-muted">{t.agent}</td>
                    <td className="px-3 py-2.5"><StatusBadge status={t.status} /></td>
                    <td className="num px-3 py-2.5 text-muted">{t.attempts}/{t.max_attempts}</td>
                    <td className="px-5 py-2.5 text-right text-muted">{relTime(t.finished_at ?? t.started_at ?? t.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <TaskDrawer id={open} onClose={() => setOpen(null)} />
    </>
  );
}
