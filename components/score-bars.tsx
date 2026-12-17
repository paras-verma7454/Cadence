import { DIMENSIONS, type ScoreSet } from "@/lib/types";
import { cn } from "cn";

/** Bar tones follow the dimension order used by the trend chart. */
const BAR_TONES = ["bg-chart-1", "bg-chart-2", "bg-chart-3"] as const;

export interface ScoreBarsProps {
  scores: ScoreSet;
  className?: string;
}

/** Compact three-row readout of the dimension scores (1-5). */
export function ScoreBars({ scores, className }: ScoreBarsProps) {
  return (
    <dl className={cn("grid gap-2.5", className)}>
      {DIMENSIONS.map((dimension, index) => {
        const score = scores[dimension.key];
        return (
          <div key={dimension.key} className="flex items-center gap-3">
            <dt className="w-20 shrink-0 truncate text-xs text-muted-foreground">
              {dimension.short}
            </dt>
            <dd className="flex min-w-0 flex-1 items-center gap-2">
              <span
                aria-hidden="true"
                className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-secondary"
              >
                <span
                  className={cn(
                    "block h-full rounded-full",
                    BAR_TONES[index % BAR_TONES.length],
                  )}
                  style={{ width: `${(score / 5) * 100}%` }}
                />
              </span>
              <span className="w-3 text-right text-xs font-medium tabular-nums text-foreground">
                {score}
              </span>
              <span className="sr-only"> out of 5</span>
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
