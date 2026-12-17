import type { ComponentType } from "react";
import type { Flag } from "@/lib/ai/facts";
import {
  CircleMinus,
  Sparkles,
  Sprout,
  TrendingDown,
  TrendingUp,
  TriangleAlert,
} from "lucide-react";
import { cn } from "cn";
import { Badge } from "@/components/ui/badge";

interface FlagMeta {
  label: string;
  icon: ComponentType<{ className?: string }>;
  tone: string;
}

/**
 * Labels mirror lib/ai/facts FLAG_LABELS, duplicated here so this component
 * never pulls the facts module into a client bundle.
 */
export const FLAG_META: Record<Flag, FlagMeta> = {
  sudden_drop: {
    label: "Sudden drop",
    icon: TriangleAlert,
    tone: "border-primary/30 bg-primary/5 text-primary",
  },
  declining: {
    label: "Declining",
    icon: TrendingDown,
    tone: "border-chart-3/30 bg-chart-3/5 text-chart-3",
  },
  improving: {
    label: "Improving",
    icon: TrendingUp,
    tone: "border-chart-1/30 bg-chart-1/5 text-chart-1",
  },
  top_performer: {
    label: "Top performer",
    icon: Sparkles,
    tone: "border-chart-1/30 bg-chart-1/5 text-chart-1",
  },
  new_joiner: {
    label: "New joiner",
    icon: Sprout,
    tone: "border-chart-2/30 bg-chart-2/5 text-chart-2",
  },
  steady: {
    label: "Steady",
    icon: CircleMinus,
    tone: "border-border bg-transparent text-muted-foreground",
  },
};

export interface StatusFlagProps {
  flag: Flag;
  className?: string;
}

/** A single review flag as an icon + label badge (never colour alone). */
export function StatusFlag({ flag, className }: StatusFlagProps) {
  const { label, icon: Icon, tone } = FLAG_META[flag];

  return (
    <Badge
      variant="outline"
      className={cn(
        "gap-1 rounded-full px-2 py-0 text-[11px] font-medium",
        tone,
        className,
      )}
    >
      <Icon className="size-3" aria-hidden="true" />
      {label}
    </Badge>
  );
}
