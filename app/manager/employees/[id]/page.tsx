import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ClipboardList } from "lucide-react";
import { z } from "zod";
import { DeltaBadge } from "@/components/delta-badge";
import { EmployeeScoreChart } from "@/components/employee-score-chart";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { ReviewHistoryList } from "@/components/review-history-list";
import { StatCard } from "@/components/stat-card";
import { StatusFlag } from "@/components/status-flag";
import { Button } from "@/components/ui/button";
import { analyzeEmployeeStats } from "@/lib/ai/facts";
import { getEmployeeById, getReviewsByEmployee } from "@/lib/db/queries";
import { currentPeriod, monthLabel } from "@/lib/period";
import { requireManager } from "@/lib/session";
import { DIMENSIONS } from "@/lib/types";

export const metadata: Metadata = {
  title: "Employee · Cadence",
};

export default async function EmployeeDetailPage({
  params,
}: PageProps<"/manager/employees/[id]">) {
  await requireManager();
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const [employee, reviews] = await Promise.all([
    getEmployeeById(id),
    getReviewsByEmployee(id),
  ]);
  if (!employee) notFound();
  const stats = analyzeEmployeeStats(reviews);
  const openPeriod = currentPeriod();
  const currentReview = reviews.find((review) => review.period === openPeriod);
  const latestPeriod = reviews[reviews.length - 1]?.period;
  const firstPeriod = reviews[0]?.period;

  const strongest = stats.strongest
    ? DIMENSIONS.find((dimension) => dimension.key === stats.strongest)
    : undefined;
  const weakest = stats.weakest
    ? DIMENSIONS.find((dimension) => dimension.key === stats.weakest)
    : undefined;

  // With no distinct weak area (all dimensions equal) we still have a
  // review, so say the areas are level instead of asking for one.
  const weakestLabel = weakest?.label ?? (stats.latest ? "Even" : "–");
  const weakestHint = !stats.latest
    ? "Needs a review"
    : weakest
      ? `${stats.latest[weakest.key]} of 5`
      : "All areas level";

  const reviewHref = `/manager/employees/${id}/review/${openPeriod}`;

  return (
    <main className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-6 sm:py-14">
      <Link
        href="/manager"
        className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
      >
        ← Team
      </Link>

      <PageHeader
        className="mt-6"
        overline={employee.title}
        title={employee.name}
        subtitle={
          reviews.length > 0 && firstPeriod && latestPeriod
            ? `${reviews.length} check-in${reviews.length === 1 ? "" : "s"} · ${monthLabel(firstPeriod)}–${monthLabel(latestPeriod)}`
            : "No check-ins yet"
        }
        right={
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              asChild
              variant={currentReview ? "outline" : "default"}
              size="sm"
            >
              <Link href={reviewHref}>
                {currentReview
                  ? `Edit ${monthLabel(openPeriod)}`
                  : `Review ${monthLabel(openPeriod)}`}
              </Link>
            </Button>
          </div>
        }
      />

      {reviews.length === 0 ? (
        <EmptyState
          className="mt-10"
          icon={ClipboardList}
          title="No check-ins yet"
          description="Start the first monthly review for this employee - scores, a short comment and it appears here straight away."
        >
          <Button asChild>
            <Link href={reviewHref}>Review {monthLabel(openPeriod)}</Link>
          </Button>
        </EmptyState>
      ) : (
        <>
          {stats.flags.length > 0 ? (
            <div className="mt-6 flex flex-wrap items-center gap-2">
              {stats.flags.map((flag) => (
                <StatusFlag key={flag} flag={flag} />
              ))}
            </div>
          ) : null}

          <section
            aria-label="Summary"
            className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
          >
            <StatCard
              label="Latest overall"
              hint={
                stats.previous
                  ? `vs ${monthLabel(stats.previous.period)}`
                  : "First check-in"
              }
            >
              {stats.latestOverall !== null ? (
                <div className="flex items-baseline gap-2">
                  <span className="font-display text-4xl leading-none tabular-nums">
                    {stats.latestOverall.toFixed(2)}
                  </span>
                  {stats.overallDelta !== null ? (
                    <DeltaBadge value={stats.overallDelta} />
                  ) : null}
                </div>
              ) : (
                <span className="font-display text-4xl leading-none text-muted-foreground">
                  –
                </span>
              )}
            </StatCard>

            <StatCard label="3-month average" hint="last up to three check-ins">
              <p className="font-display text-4xl leading-none tabular-nums">
                {stats.threeMonthAverage !== null
                  ? stats.threeMonthAverage.toFixed(2)
                  : "–"}
              </p>
            </StatCard>

            <StatCard
              label="Strongest"
              hint={
                strongest && stats.latest
                  ? `${stats.latest[strongest.key]} of 5`
                  : "Needs a review"
              }
            >
              <p className="font-display text-2xl leading-none">
                {strongest?.label ?? "–"}
              </p>
            </StatCard>

            <StatCard label="Weakest" hint={weakestHint}>
              <p className="font-display text-2xl leading-none">
                {weakestLabel}
              </p>
            </StatCard>

            <StatCard
              label="Check-ins"
              hint={firstPeriod ? `since ${monthLabel(firstPeriod)}` : undefined}
            >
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
              {firstPeriod && latestPeriod ? (
                <p className="text-xs text-muted-foreground tabular-nums">
                  {monthLabel(firstPeriod)} – {monthLabel(latestPeriod)}
                </p>
              ) : null}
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
                {reviews.length} check-in{reviews.length === 1 ? "" : "s"}
              </p>
            </div>
            <div className="mt-6">
              <ReviewHistoryList employeeId={id} reviews={reviews} />
            </div>
          </section>
        </>
      )}
    </main>
  );
}
