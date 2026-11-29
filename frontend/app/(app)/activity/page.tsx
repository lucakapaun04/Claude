"use client";

import { useState } from "react";
import { ActivityList } from "@/components/feed";
import { Button, Card, PageHeader, Tabs } from "@/components/ui";
import { api, useApi } from "@/lib/api";
import type { ActivityEvent } from "@/lib/types";

const KINDS = [
  { id: "", label: "Everything" },
  { id: "decision", label: "Decisions" },
  { id: "task", label: "Tasks" },
  { id: "api_call", label: "API actions" },
  { id: "file_change", label: "Files" },
  { id: "test", label: "Tests" },
  { id: "release", label: "Releases" },
  { id: "spend", label: "Spending" },
  { id: "error", label: "Errors" },
] as const;
type KindId = (typeof KINDS)[number]["id"];

export default function ActivityPage() {
  const [kind, setKind] = useState<KindId>("");
  const { data } = useApi<{ items: ActivityEvent[]; next_before_id: number | null }>(
    `/api/activity?limit=100${kind ? `&kind=${kind}` : ""}`,
  );
  const [older, setOlder] = useState<ActivityEvent[]>([]);
  const [cursor, setCursor] = useState<number | null | undefined>(undefined);
  const next = cursor === undefined ? data?.next_before_id : cursor;

  const loadMore = async () => {
    if (!next) return;
    const page = await api<{ items: ActivityEvent[]; next_before_id: number | null }>(
      `/api/activity?limit=100&before_id=${next}${kind ? `&kind=${kind}` : ""}`,
    );
    setOlder((o) => [...o, ...page.items]);
    setCursor(page.next_before_id);
  };

  return (
    <>
      <PageHeader
        title="AI activity"
        description="A transparent, append-only record of every decision, task, API action, file change, test, release, expense and error. Credentials are redacted before anything is written."
      />
      <Card>
        <div className="px-5 pt-3">
          <Tabs
            tabs={KINDS.map((k) => ({ id: k.id, label: k.label }))}
            value={kind}
            onChange={(k) => {
              setKind(k);
              setOlder([]);
              setCursor(undefined);
            }}
          />
        </div>
        <ActivityList items={[...(data?.items ?? []), ...older]} empty="Nothing recorded in this category yet." />
        {next ? (
          <div className="border-t border-line/70 p-3 text-center">
            <Button size="sm" variant="ghost" onClick={loadMore}>Load older</Button>
          </div>
        ) : null}
      </Card>
    </>
  );
}
