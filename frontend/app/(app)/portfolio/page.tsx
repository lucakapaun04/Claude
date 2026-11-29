"use client";

import Link from "next/link";
import { Card, Empty, PageHeader, StatusBadge } from "@/components/ui";
import { useApi } from "@/lib/api";
import { relTime, titleCase } from "@/lib/format";
import type { Game, SettingsDoc } from "@/lib/types";

export default function PortfolioPage() {
  const { data: games } = useApi<Game[]>("/api/games");
  const { data: settings } = useApi<SettingsDoc>("/api/settings");
  const portfolio = settings?.portfolio as { max_concurrent_games: number; concept_policy: { allowed_genres: string[]; min_comparable_experiences: number } } | undefined;

  return (
    <>
      <PageHeader
        title="Game portfolio"
        description={
          portfolio
            ? `Up to ${portfolio.max_concurrent_games} games in parallel. New concepts must belong to a proven genre and cite at least ${portfolio.concept_policy.min_comparable_experiences} currently successful comparable experiences.`
            : undefined
        }
      />
      {games && games.length === 0 ? (
        <Card>
          <Empty title="No games yet">
            As soon as an AI provider and a style reference are ready, the research agent proposes evidence-backed concepts from
            proven genres such as {portfolio?.concept_policy.allowed_genres.slice(0, 5).map(titleCase).join(", ")} and the factory builds
            the best one in the style of your reference project.
          </Empty>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {games?.map((g) => (
            <Link key={g.id} href={`/portfolio/${g.id}`} className="card enter block p-5 transition-colors hover:border-line-strong">
              <div className="flex items-start justify-between gap-2">
                <div className="text-[15px] font-semibold tracking-tight">{g.name}</div>
                <StatusBadge status={g.status} />
              </div>
              <div className="mt-1 text-[12.5px] text-muted">{titleCase(g.genre)} · {g.current_version ?? "unreleased"}</div>
              <p className="mt-3 line-clamp-3 text-[13px] leading-relaxed text-muted">{g.description || "No description yet."}</p>
              <div className="mt-4 text-[12px] text-faint">updated {relTime(g.updated_at)}</div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
