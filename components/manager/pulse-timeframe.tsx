"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { monthLabel } from "@/lib/period";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

export interface PulseTimeframeProps {
  /** Review months that exist, newest first. */
  months: string[];
  /** Selected snapshot month, or null for all time. */
  selected: string | null;
}

/**
 * Timeframe switch for the Team Pulse: all recorded history, or a snapshot
 * as of one reviewed month. Selection lives in the URL (?period=YYYY-MM) so
 * the page stays shareable and server-rendered.
 */
export function PulseTimeframe({ months, selected }: PulseTimeframeProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  function go(value: string) {
    const params = new URLSearchParams(searchParams.toString());
    if (value === "all") params.delete("period");
    else params.set("period", value);
    const query = params.toString();
    router.push(`/manager/insights${query ? `?${query}` : ""}`);
  }

  const latestMonth = months[0];
  const mode = selected ? "monthly" : "all";

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Tabs
        value={mode}
        onValueChange={(value) =>
          go(value === "all" ? "all" : (selected ?? latestMonth))
        }
      >
        <TabsList aria-label="Team Pulse timeframe">
          <TabsTrigger value="all">All time</TabsTrigger>
          <TabsTrigger value="monthly" disabled={!latestMonth}>
            Monthly
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {selected ? (
        <label className="flex items-center gap-2 text-xs text-muted-foreground">
          <span className="sr-only sm:not-sr-only">As of</span>
          <select
            value={selected}
            onChange={(event) => go(event.target.value)}
            className="h-8 rounded-md border border-border bg-background px-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Snapshot month"
          >
            {months.map((month) => (
              <option key={month} value={month}>
                {monthLabel(month)}
              </option>
            ))}
          </select>
        </label>
      ) : null}

      <p className="text-xs text-muted-foreground">
        {selected
          ? `Snapshot: everything up to and including ${monthLabel(selected)}.`
          : "Every review ever recorded."}
      </p>
    </div>
  );
}
