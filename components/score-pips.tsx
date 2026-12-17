import { cn } from "cn";

export const MARKS = [1, 2, 3, 4, 5] as const;

export interface ScorePipsProps {
  /** Score from 1 to 5. */
  score: number;
  label?: string;
  size?: "sm" | "md";
  className?: string;
}

/**
 * Display-only 1-5 score. Filled marks are solid while empty marks are
 * outlined, so the value never depends on colour alone; the mark row is
 * labelled "n of 5" for assistive technology.
 *
 * Deliberately hook-free so it can render as a Server Component.
 */
export function ScorePips({
  score,
  label,
  size = "md",
  className,
}: ScorePipsProps) {
  const value = Math.min(5, Math.max(0, Math.round(score)));

  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      {label ? (
        <span className="text-xs text-muted-foreground">{label}</span>
      ) : null}
      <span
        role="img"
        aria-label={`${value} of 5`}
        className="inline-flex items-center gap-[3px]"
      >
        {MARKS.map((mark) => (
          <span
            key={mark}
            aria-hidden="true"
            className={cn(
              "rounded-[1px] border",
              size === "sm" ? "size-1.5" : "size-2",
              mark <= value
                ? "border-foreground bg-foreground"
                : "border-border bg-transparent",
            )}
          />
        ))}
      </span>
    </span>
  );
}
