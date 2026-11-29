"use client";

import { use } from "react";
import { Card, CardHeader, Empty, KeyValue, PageHeader, StatusBadge } from "@/components/ui";
import { useApi } from "@/lib/api";
import { dateTime, titleCase } from "@/lib/format";
import type { Game, Task } from "@/lib/types";

type GameDetail = Game & { tasks: Task[]; releases: unknown[]; metrics: unknown[]; campaigns: unknown[] };

export default function GamePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data: g } = useApi<GameDetail>(`/api/games/${id}`);
  if (!g) return null;
  return (
    <>
      <PageHeader title={g.name} description={g.description} action={<StatusBadge status={g.status} />} />
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title="Status" />
          <div className="px-5 pb-5">
            <KeyValue items={[["Genre", titleCase(g.genre)], ["Version", g.current_version ?? "unreleased"], ["Created", dateTime(g.created_at)]]} />
          </div>
        </Card>
        <Card>
          <CardHeader title="Analytics" />
          <Empty title="No verified metrics">Metrics appear once the game is live and the analytics connector (Phase 4) has collected data.</Empty>
        </Card>
        <Card>
          <CardHeader title="Releases" />
          <Empty title="No releases">Release candidates appear after passing quality gates A–D.</Empty>
        </Card>
        <Card>
          <CardHeader title="Recent tasks" />
          <ul className="divide-y divide-line/70 border-t border-line/70">
            {g.tasks.map((t) => (
              <li key={t.id} className="flex items-center gap-3 px-5 py-2 text-[13px]"><StatusBadge status={t.status} /><span className="truncate">{t.title}</span></li>
            ))}
          </ul>
        </Card>
      </div>
    </>
  );
}
