import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PageHeader } from "@/components/page-header";
import { ScoreBars } from "@/components/score-bars";
import { ReviewForm } from "@/components/manager/review-form";
import { getEmployeeById, getReviewForPeriod, getReviewsByEmployee } from "@/lib/db/queries";
import { isFuturePeriod, isPeriodFormat, monthLabel } from "@/lib/period";
import { requireManager } from "@/lib/session";
import { overallScore, type ScoreSet } from "@/lib/types";

export const metadata: Metadata = {
  title: "Review · Cadence",
};

export default async function ReviewPage({
  params,
}: PageProps<"/manager/employees/[id]/review/[period]">) {
  await requireManager();
  const { id, period } = await params;
  if (!z.uuid().safeParse(id).success) notFound();

  const employee = await getEmployeeById(id);
  if (!employee) notFound();
  if (!isPeriodFormat(period) || isFuturePeriod(period)) notFound();

  const existing = await getReviewForPeriod(id, period);
  const reviews = await getReviewsByEmployee(id);
  const recent = reviews
    .filter((review) => review.period < period)
    .slice(-3)
    .reverse();

  const initialScores: ScoreSet | null = existing
    ? {
        outputQuality: existing.outputQuality,
        attendance: existing.attendance,
        teamwork: existing.teamwork,
      }
    : null;

  return (
    <main className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-6 sm:py-14">
      <Link
        href={`/manager/employees/${id}`}
        className="text-xs text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
      >
        ← {employee.name}
      </Link>

      <PageHeader
        className="mt-6"
        overline={employee.title}
        title={
          existing
            ? `Edit ${monthLabel(period)} review`
            : `Review ${monthLabel(period)}`
        }
        subtitle={employee.name}
      />

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start">
        <section aria-label="Review form">
          <ReviewForm
            employeeId={employee.id}
            employeeName={employee.name}
            period={period}
            initialScores={initialScores}
            existingComment={existing?.comment ?? ""}
          />
        </section>

        <aside className="grid content-start gap-4 lg:sticky lg:top-6">
          <div className="rounded-lg border border-border bg-card p-4">
            <h2 className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
              Context
            </h2>
            {recent.length === 0 ? (
              <div className="mt-4 rounded-md border border-dashed border-border px-4 py-6 text-center">
                <p className="text-sm text-muted-foreground">
                  No earlier reviews
                </p>
              </div>
            ) : (
              <ul className="mt-4 grid gap-5">
                {recent.map((review) => (
                  <li key={review.id}>
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-sm font-medium">
                        {monthLabel(review.period)}
                      </p>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {overallScore(review).toFixed(2)}
                      </span>
                    </div>
                    <ScoreBars scores={review} className="mt-2" />
                    <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-muted-foreground">
                      {review.comment}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-lg border border-border bg-card p-4 text-xs leading-relaxed text-muted-foreground">
            Scores are 1-5. The employee sees the comment exactly as written.
          </div>
        </aside>
      </div>
    </main>
  );
}
