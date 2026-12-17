import type { Metadata } from "next";
import { Suspense } from "react";
import { PageHeader } from "@/components/page-header";
import { PulseTimeframe } from "@/components/manager/pulse-timeframe";
import {
  TeamPulse,
  TeamPulseSkeleton,
} from "@/components/manager/team-pulse";
import { listReviewPeriods } from "@/lib/db/queries";
import { isFuturePeriod } from "@/lib/period";
import { requireManager } from "@/lib/session";

export const metadata: Metadata = {
  title: "Team Pulse · Cadence",
};

export default async function InsightsPage({
  searchParams,
}: PageProps<"/manager/insights">) {
  await requireManager();
  const rawPeriod = (await searchParams).period;
  // searchParams values can repeat (?period=a&period=b): take the first.
  const period = Array.isArray(rawPeriod) ? rawPeriod[0] : rawPeriod;
  const months = await listReviewPeriods();
  // Only honour ?period= when the timeframe select can actually show it.
  const asOfPeriod =
    period && months.includes(period) && !isFuturePeriod(period)
      ? period
      : undefined;

  return (
    <main className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-6 sm:py-14">
      <PageHeader
        overline="AI briefing"
        title="Team Pulse"
        subtitle="Grounded in the team's scores and comments - every claim cites its evidence."
      />

      <div className="mt-6">
        <PulseTimeframe months={months} selected={asOfPeriod ?? null} />
      </div>

      <section aria-label="Team Pulse" className="mt-6">
        <Suspense key={asOfPeriod ?? "all"} fallback={<TeamPulseSkeleton />}>
          <TeamPulse asOfPeriod={asOfPeriod} />
        </Suspense>
      </section>

      <p className="mt-6 max-w-3xl text-xs leading-relaxed text-muted-foreground">
        Scores, deltas and flags are computed first; the model only selects and
        phrases them, and the output is validated against the facts before it
        renders. If the AI is unavailable, the same briefing is computed
        deterministically.
      </p>
    </main>
  );
}
