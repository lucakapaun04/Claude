"use client";

import { Card, CardHeader, Empty, PageHeader } from "@/components/ui";
import { useApi } from "@/lib/api";
import type { ReadinessCheck } from "@/lib/types";

const PLANNED = [
  ["Growth", "Daily and monthly active users, new players, peak concurrent players"],
  ["Engagement", "Average playtime per DAU, session length, total playtime"],
  ["Retention", "First-session, D1, D7 and D30 forward retention, cohort curves"],
  ["Monetization", "Daily revenue, ARPDAU, ARPPU, paying users, conversion"],
  ["Funnels", "Onboarding and progression funnels from AnalyticsService events"],
  ["Advertising", "Sponsored-ad impressions, clicks and spend, cost per new player"],
];

export default function AnalyticsPage() {
  const { data: checks } = useApi<ReadinessCheck[]>("/api/readiness");
  const roblox = checks?.find((c) => c.id === "roblox_verified");
  return (
    <>
      <PageHeader
        title="Analytics"
        description="Only metrics actually delivered by a supported source are shown. Nothing on this page is estimated or simulated."
      />
      <Card>
        <Empty title="No verified analytics source yet">
          Roblox exposes experience metrics through the Open Cloud Analytics Query API (scope <code className="num">universe.analytics:read</code>).
          The connector ships in Phase 4 and needs a verified Open Cloud key{roblox ? ` — currently: ${roblox.ok ? "verified" : roblox.detail}` : ""} and at least one live game.
        </Empty>
      </Card>
      <Card className="mt-5">
        <CardHeader title="What will appear here" hint="Stored as daily time series with source and collection time." />
        <ul className="divide-y divide-line/70 border-t border-line/70">
          {PLANNED.map(([k, v]) => (
            <li key={k} className="flex gap-4 px-5 py-2.5 text-[13px]">
              <span className="w-28 shrink-0 font-medium">{k}</span>
              <span className="text-muted">{v}</span>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
