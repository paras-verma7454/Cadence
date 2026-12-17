import Link from "next/link";
import { ScorePips } from "@/components/score-pips";
import { monthLabel } from "@/lib/period";
import { DIMENSIONS, overallScore, type ReviewRecord } from "@/lib/types";

export interface ReviewHistoryListProps {
  /** When set, each entry links to the manager's edit form for that month. */
  employeeId?: string;
  /** Reviews, oldest first (as returned by the database). */
  reviews: ReviewRecord[];
}

/** Ledger-style check-in history, newest first, with an optional edit link per entry. */
export function ReviewHistoryList({
  employeeId,
  reviews,
}: ReviewHistoryListProps) {
  const newestFirst = [...reviews].reverse();

  return (
    <ol>
      {newestFirst.map((review) => (
        <li
          key={review.id}
          className="relative border-l border-border pb-10 pl-6 last:pb-0"
        >
          <span
            aria-hidden="true"
            className="absolute -left-[4.5px] top-1.5 size-2 rounded-full border border-border bg-background"
          />
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
            <h3 className="font-display text-lg">{monthLabel(review.period)}</h3>
            <div className="flex items-center gap-3 text-xs text-muted-foreground">
              <span>
                Overall
                <span className="ml-1.5 font-medium text-foreground tabular-nums">
                  {overallScore(review).toFixed(2)}
                </span>
              </span>
              {employeeId ? (
                <Link
                  href={`/manager/employees/${employeeId}/review/${review.period}`}
                  className="underline underline-offset-4 hover:text-foreground"
                >
                  Edit
                </Link>
              ) : null}
            </div>
          </div>
          <div className="mt-2.5 grid gap-1.5">
            {DIMENSIONS.map((dimension) => (
              <div key={dimension.key} className="flex items-center gap-3">
                <span className="w-24 shrink-0 text-xs text-muted-foreground">
                  {dimension.label}
                </span>
                <ScorePips score={review[dimension.key]} size="sm" />
              </div>
            ))}
          </div>
          <p className="mt-3 max-w-prose text-sm leading-relaxed whitespace-pre-line text-foreground/90">
            {review.comment}
          </p>
          {review.updatedAt ? (
            <p className="mt-2 text-xs italic text-muted-foreground">
              Edited after publication
            </p>
          ) : null}
        </li>
      ))}
    </ol>
  );
}
