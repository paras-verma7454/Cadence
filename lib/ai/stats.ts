import { monthDistance, monthLabel } from "@/lib/period";
import {
  DIMENSIONS,
  formatDelta,
  overallScore,
  round2,
  type DimensionKey,
  type ReviewRecord,
} from "@/lib/types";

export type Flag =
  | "sudden_drop"
  | "declining"
  | "improving"
  | "top_performer"
  | "new_joiner"
  | "steady";

export const FLAG_LABELS: Record<Flag, string> = {
  sudden_drop: "Sudden drop",
  declining: "Declining",
  improving: "Improving",
  top_performer: "Top performer",
  new_joiner: "New joiner",
  steady: "Steady",
};

export const ATTENTION_FLAGS: readonly Flag[] = ["sudden_drop", "declining"];

export interface EmployeeStats {
  latest: ReviewRecord | null;
  latestOverall: number | null;
  previous: ReviewRecord | null;
  previousOverall: number | null;
  /** Latest overall − previous overall. */
  overallDelta: number | null;
  /** Months between the previous and the latest review (1 = consecutive). */
  changeSpanMonths: number | null;
  /** Latest overall − overall three reviews earlier (requires ≥ 4 reviews). */
  threeMonthDelta: number | null;
  anchorPeriod: string | null;
  anchorOverall: number | null;
  /** Mean overall of the latest up to three reviews. */
  threeMonthAverage: number | null;
  dimensionDeltas: Record<DimensionKey, number | null>;
  strongest: DimensionKey | null;
  /** null when there is no review or every dimension is tied. */
  weakest: DimensionKey | null;
  flags: Flag[];
}

// Thresholds for the rule flags, named so each rule reads as intent rather
// than a bare number.
/** One dimension dropping by this much (or more) in a month is a sudden drop. */
const SUDDEN_DROP_DELTA = -2;
/** Overall at or above this, with every dimension at TOP_PERFORMER_DIMENSION+, is a top performer. */
const TOP_PERFORMER_OVERALL = 4.5;
const TOP_PERFORMER_DIMENSION = 4;
/** Three-review trend and month-over-month deltas that justify a declining flag. */
const DECLINING_TREND_DELTA = -0.6;
const DECLINING_MONTH_DELTA = -0.5;
/** The same two thresholds, mirrored, for improving. */
const IMPROVING_TREND_DELTA = 0.6;
const IMPROVING_MONTH_DELTA = 0.5;
/** The last three overall scores must span no more than this to count as steady. */
const STEADY_RANGE = 0.5;

const FLAG_ORDER: readonly Flag[] = [
  "sudden_drop",
  "declining",
  "improving",
  "top_performer",
  "new_joiner",
  "steady",
];

function mean(values: number[]): number {
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

export function sortByPeriod(reviews: ReviewRecord[]): ReviewRecord[] {
  return [...reviews].sort((a, b) => a.period.localeCompare(b.period));
}

function scoreOf(review: ReviewRecord, key: DimensionKey): number {
  return review[key];
}

/** Pure rules over one employee's review history (oldest first). */
export function analyzeEmployeeStats(
  reviewsInput: ReviewRecord[],
): EmployeeStats {
  const reviews = sortByPeriod(reviewsInput);
  const latest = reviews.length > 0 ? reviews[reviews.length - 1] : null;
  const previous = reviews.length > 1 ? reviews[reviews.length - 2] : null;

  const latestOverall = latest ? round2(overallScore(latest)) : null;
  const previousOverall = previous ? round2(overallScore(previous)) : null;
  const overallDelta =
    latestOverall !== null && previousOverall !== null
      ? round2(latestOverall - previousOverall)
      : null;

  const changeSpanMonths =
    latest && previous ? monthDistance(previous.period, latest.period) : null;

  const anchor = reviews.length >= 4 ? reviews[reviews.length - 4] : null;
  const anchorOverall = anchor ? round2(overallScore(anchor)) : null;
  const threeMonthDelta =
    latestOverall !== null && anchorOverall !== null
      ? round2(latestOverall - anchorOverall)
      : null;

  const recentSlice = reviews.slice(-3);
  const threeMonthAverage =
    recentSlice.length > 0
      ? round2(mean(recentSlice.map((r) => overallScore(r))))
      : null;

  const dimensionDeltas = Object.fromEntries(
    DIMENSIONS.map((d) => [
      d.key,
      latest && previous ? round2(scoreOf(latest, d.key) - scoreOf(previous, d.key)) : null,
    ]),
  ) as Record<DimensionKey, number | null>;

  let strongest: DimensionKey | null = null;
  let weakest: DimensionKey | null = null;
  if (latest) {
    for (const dim of DIMENSIONS) {
      if (strongest === null || scoreOf(latest, dim.key) > scoreOf(latest, strongest)) {
        strongest = dim.key;
      }
      if (weakest === null || scoreOf(latest, dim.key) < scoreOf(latest, weakest)) {
        weakest = dim.key;
      }
    }
    // A tie for strongest and weakest means every dimension is equal, so
    // there is no distinct weak area to call out.
    if (
      strongest !== null &&
      weakest !== null &&
      scoreOf(latest, strongest) === scoreOf(latest, weakest)
    ) {
      weakest = null;
    }
  }

  const flags: Flag[] = [];
  if (latest) {
    const suddenDropDims = previous
      ? DIMENSIONS.filter((d) => (dimensionDeltas[d.key] ?? 0) <= SUDDEN_DROP_DELTA)
      : [];
    const hasSuddenDrop = suddenDropDims.length > 0;

    const isTopPerformer =
      latestOverall !== null &&
      latestOverall >= TOP_PERFORMER_OVERALL &&
      DIMENSIONS.every((d) => scoreOf(latest, d.key) >= TOP_PERFORMER_DIMENSION);
    const isNewJoiner = reviews.length < 3;

    const windowValues = recentSlice.map((r) => overallScore(r));
    const windowRange =
      windowValues.length > 0
        ? Math.max(...windowValues) - Math.min(...windowValues)
        : Infinity;

    const isDeclining =
      !isNewJoiner &&
      !hasSuddenDrop &&
      ((threeMonthDelta !== null && threeMonthDelta <= DECLINING_TREND_DELTA) ||
        (overallDelta !== null && overallDelta <= DECLINING_MONTH_DELTA));
    const isImproving =
      !isNewJoiner &&
      !hasSuddenDrop &&
      !isDeclining &&
      ((threeMonthDelta !== null && threeMonthDelta >= IMPROVING_TREND_DELTA) ||
        (overallDelta !== null && overallDelta >= IMPROVING_MONTH_DELTA));
    const isSteady =
      reviews.length >= 3 &&
      !isDeclining &&
      !isImproving &&
      !hasSuddenDrop &&
      windowRange <= STEADY_RANGE;

    if (hasSuddenDrop) flags.push("sudden_drop");
    if (isDeclining) flags.push("declining");
    if (isImproving) flags.push("improving");
    if (isTopPerformer) flags.push("top_performer");
    if (isNewJoiner) flags.push("new_joiner");
    if (isSteady) flags.push("steady");
  } else {
    flags.push("new_joiner");
  }

  return {
    latest,
    latestOverall,
    previous,
    previousOverall,
    overallDelta,
    changeSpanMonths,
    threeMonthDelta,
    anchorPeriod: anchor?.period ?? null,
    anchorOverall,
    threeMonthAverage,
    dimensionDeltas,
    strongest,
    weakest,
    flags: FLAG_ORDER.filter((f) => flags.includes(f)),
  };
}

/** Renders the trend-vs-month rationale shared by the declining and improving flags. */
function describeDirectionalFlag(
  flag: "declining" | "improving",
  stats: EmployeeStats,
  latest: ReviewRecord,
  previous: ReviewRecord | null,
): string {
  // Cite the delta that actually justifies the flag: the larger dip of
  // the three-review trend and the month-over-month change.
  const useTrend =
    stats.threeMonthDelta !== null &&
    stats.anchorPeriod !== null &&
    (stats.overallDelta === null ||
      Math.abs(stats.threeMonthDelta) >= Math.abs(stats.overallDelta));
  if (useTrend) {
    return `Rule flag: ${flag} — overall ${formatDelta(stats.threeMonthDelta!)} across three reviews (${monthLabel(stats.anchorPeriod!)} ${stats.anchorOverall?.toFixed(2)} → ${monthLabel(latest.period)} ${stats.latestOverall?.toFixed(2)}).`;
  }
  if (previous && stats.overallDelta !== null) {
    return `Rule flag: ${flag} — overall ${formatDelta(stats.overallDelta)} from ${monthLabel(previous.period)} to ${monthLabel(latest.period)}.`;
  }
  return `Rule flag: ${flag}.`;
}

export function describeFlag(
  flag: Flag,
  reviewsInput: ReviewRecord[],
  stats: EmployeeStats,
): string {
  const reviews = sortByPeriod(reviewsInput);
  const { latest, previous } = stats;
  if (!latest) {
    return "Rule flag: new joiner — no reviews yet.";
  }

  switch (flag) {
    case "sudden_drop": {
      if (!previous) return "Rule flag: sudden drop.";
      const drops = DIMENSIONS.filter(
        (d) => (stats.dimensionDeltas[d.key] ?? 0) <= SUDDEN_DROP_DELTA,
      ).map((d) => `${d.label} ${previous[d.key]}→${latest[d.key]}`);
      return `Rule flag: sudden drop — ${drops.join(", ")} between ${monthLabel(previous.period)} and ${monthLabel(latest.period)}.`;
    }
    case "declining":
      return describeDirectionalFlag("declining", stats, latest, previous);
    case "improving":
      return describeDirectionalFlag("improving", stats, latest, previous);
    case "top_performer":
      return `Rule flag: top performer — latest overall ${stats.latestOverall?.toFixed(2)}, every dimension at 4 or 5.`;
    case "new_joiner": {
      const last = reviews[reviews.length - 1];
      return `Rule flag: new joiner — ${reviews.length} review${reviews.length === 1 ? "" : "s"} so far (latest ${monthLabel(last.period)}).`;
    }
    case "steady": {
      const recent = reviews.slice(-3);
      const values = recent.map((r) => overallScore(r));
      const range = round2(Math.max(...values) - Math.min(...values));
      return `Rule flag: steady — overall varied by only ${range.toFixed(2)} across the last ${recent.length} reviews.`;
    }
  }
}
