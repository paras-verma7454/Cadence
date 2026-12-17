import { ArrowDown, ArrowUp, Minus } from "lucide-react";
import { cn } from "cn";
import { formatDelta, round2 } from "@/lib/types";

export interface DeltaBadgeProps {
  /** Signed change, e.g. 0.33 or -0.5. */
  value: number;
  className?: string;
}

/**
 * Signed score delta. Direction is encoded by an arrow icon, a sign and a
 * screen-reader word - colour is only reinforcement.
 */
export function DeltaBadge({ value, className }: DeltaBadgeProps) {
  const rounded = round2(value);
  const direction = rounded > 0 ? "up" : rounded < 0 ? "down" : "flat";
  const Icon =
    direction === "up" ? ArrowUp : direction === "down" ? ArrowDown : Minus;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[11px] font-medium tabular-nums",
        direction === "up" && "bg-chart-1/10 text-chart-1",
        direction === "down" && "bg-primary/10 text-primary",
        direction === "flat" && "bg-muted text-muted-foreground",
        className,
      )}
    >
      <Icon className="size-3" aria-hidden="true" />
      <span className="sr-only">
        {direction === "up" ? "Up" : direction === "down" ? "Down" : "No change"}
      </span>
      {formatDelta(rounded)}
    </span>
  );
}
