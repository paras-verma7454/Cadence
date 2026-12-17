import type { Metadata } from "next";
import { FileText } from "lucide-react";
import { DeltaBadge } from "@/components/delta-badge";
import { EmployeeScoreChart } from "@/components/employee-score-chart";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { ReviewHistoryList } from "@/components/review-history-list";
import { SignOutButton } from "@/components/sign-out-button";
import { StatCard } from "@/components/stat-card";
import { getReviewsByEmployee } from "@/lib/db/queries";
import { monthLabel } from "@/lib/period";
import { requireEmployee } from "@/lib/session";
import { DIMENSIONS, overallScore, round2 } from "@/lib/types";

export const metadata: Metadata = {
  title: "My check-ins · Cadence",
};

export default async function MePage() {
  const user = await requireEmployee();
  const reviews = await getReviewsByEmployee(user.id);
  const firstName = user.name.split(/\s+/)[0] ?? user.name;

  const header = (
    <PageHeader
      title={`Hi, ${firstName}`}
      subtitle="Your monthly check-ins"
      right={<SignOutButton />}
    />
  );

  if (reviews.length === 0) {
    return (
      <main className="mx-auto w-full max-w-5xl px-5 py-10 sm:px-6 sm:py-14">
        {header}
        <EmptyState
          className="mt-10"
          icon={FileText}
          title="Your first check-in is coming"
          description="Once your manager completes your first monthly review, it will appear here with your scores, their notes and your trend over time."
        />
      </main>
    );
  }

  const latest = reviews[reviews.length - 1];
  const previous = reviews.length > 1 ? reviews[reviews.length - 2] : null;
  const latestOverall = overallScore(latest);
  const delta = previous ? latestOverall - overallScore(previous) : null;
  const strongest = DIMENSIONS.reduce(
    (best, dimension) =>
      latest[dimension.key] > latest[best.key] ? dimension : best,
    DIMENSIONS[0],
  );
  const firstPeriod = reviews[0].period;

  return (
    <main className="mx-auto w-full max-w-5xl px-5 py-10 sm:px-6 sm:py-14">
      {header}

      <section aria-label="Summary" className="mt-8 grid gap-3 sm:grid-cols-3">
        <StatCard
          label="Latest overall"
          hint={previous ? `vs ${monthLabel(previous.period)}` : "First check-in"}
        >
          <div className="flex items-baseline gap-2">
            <span className="font-display text-4xl leading-none tabular-nums">
              {round2(latestOverall).toFixed(2)}
            </span>
            {delta !== null ? <DeltaBadge value={delta} /> : null}
          </div>
        </StatCard>
        <StatCard
          label="Strongest area"
          hint={`${monthLabel(latest.period)} · ${latest[strongest.key]} of 5`}
        >
          <p className="font-display text-2xl leading-none">{strongest.label}</p>
        </StatCard>
        <StatCard label="Check-ins" hint={`since ${monthLabel(firstPeriod)}`}>
          <p className="font-display text-4xl leading-none tabular-nums">
            {reviews.length}
          </p>
        </StatCard>
      </section>

      <section
        aria-label="Trend"
        className="mt-10 rounded-lg border border-border bg-card p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-xl">Trend</h2>
          <p className="text-xs text-muted-foreground tabular-nums">
            {monthLabel(firstPeriod)} – {monthLabel(latest.period)}
          </p>
        </div>
        {reviews.length < 3 ? (
          <p className="mt-1 text-xs text-muted-foreground">
            Trend available after 3 reviews.
          </p>
        ) : null}
        <EmployeeScoreChart reviews={reviews} className="mt-5" />
      </section>

      <section aria-label="Check-in history" className="mt-10">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-display text-xl">History</h2>
          <p className="text-xs text-muted-foreground tabular-nums">
            {reviews.length} check-ins
          </p>
        </div>
        <div className="mt-6">
          <ReviewHistoryList reviews={reviews} />
        </div>
      </section>
    </main>
  );
}
