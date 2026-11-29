"use client";

import { useState } from "react";
import { Badge, Button, Card, CardHeader, Empty, ErrorNote, Input, PageHeader, StatusBadge } from "@/components/ui";
import { api, useApi } from "@/lib/api";
import { relTime, titleCase } from "@/lib/format";
import type { Approval, SettingsDoc } from "@/lib/types";

function ApprovalCard({ a, onDone }: { a: Approval; onDone: () => void }) {
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<unknown>(null);
  const decide = async (decision: "approve" | "reject") => {
    setBusy(decision);
    setErr(null);
    try {
      await api(`/api/approvals/${a.id}/decide`, { method: "POST", json: { decision, note: note || null } });
      onDone();
    } catch (e) {
      setErr(e);
    } finally {
      setBusy(null);
    }
  };
  return (
    <Card className="enter">
      <CardHeader
        title={a.title}
        hint={`${titleCase(a.kind)} · requested by ${a.requested_by} · ${relTime(a.created_at)}`}
        action={<StatusBadge status={a.status} />}
      />
      <div className="space-y-3 px-5 pb-5">
        {a.summary && <p className="text-[13.5px] leading-relaxed">{a.summary}</p>}
        {Object.keys(a.payload).length > 0 && (
          <pre className="num max-h-56 overflow-auto rounded-lg bg-surface-2 p-3 text-[11.5px] text-muted">{JSON.stringify(a.payload, null, 2)}</pre>
        )}
        {a.status === "pending" ? (
          <>
            <Input placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
            <ErrorNote error={err} />
            <div className="flex gap-2">
              <Button variant="primary" loading={busy === "approve"} onClick={() => decide("approve")}>Approve</Button>
              <Button variant="danger" loading={busy === "reject"} onClick={() => decide("reject")}>Reject</Button>
            </div>
          </>
        ) : (
          <p className="text-[12.5px] text-muted">
            {a.status} by {a.decided_by} {relTime(a.decided_at)}
            {a.decision_note ? ` — “${a.decision_note}”` : ""}
          </p>
        )}
      </div>
    </Card>
  );
}

export default function ApprovalsPage() {
  const { data: pending, mutate } = useApi<Approval[]>("/api/approvals?status=pending");
  const { data: history } = useApi<Approval[]>("/api/approvals");
  const { data: settings } = useApi<SettingsDoc>("/api/settings");
  const autonomy = settings?.autonomy as { mode: string; approval_required_for: string[] } | undefined;
  const decided = history?.filter((a) => a.status !== "pending") ?? [];

  return (
    <>
      <PageHeader
        title="Approval center"
        description="Actions outside the autonomy you granted wait here. Approval authorises an otherwise permitted action — it never overrides a failed quality gate, a budget limit or the community-ownership rule."
      />
      {autonomy && (
        <div className="mb-5 flex flex-wrap items-center gap-2 text-[13px] text-muted">
          Autonomy: <Badge tone="accent">{autonomy.mode === "full_within_budget" ? "full, within budget" : "supervised"}</Badge>
          · always asks for: {autonomy.approval_required_for.map((x) => <Badge key={x}>{titleCase(x)}</Badge>)}
        </div>
      )}
      <div className="space-y-4">
        {pending?.length ? (
          pending.map((a) => <ApprovalCard key={a.id} a={a} onDone={() => mutate()} />)
        ) : (
          <Card>
            <Empty title="Nothing waiting for you">
              With full autonomy, releases that pass every gate and campaigns within the weekly budget proceed on their own.
            </Empty>
          </Card>
        )}
      </div>
      {decided.length > 0 && (
        <div className="mt-8">
          <h2 className="mb-3 text-[13px] font-semibold">History</h2>
          <div className="space-y-3">{decided.map((a) => <ApprovalCard key={a.id} a={a} onDone={() => mutate()} />)}</div>
        </div>
      )}
    </>
  );
}
