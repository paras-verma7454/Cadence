import { currentPeriod, monthLabel } from "@/lib/period";
import {
  DIMENSIONS,
  formatDelta,
  overallScore,
  round2,
  type EmployeeWithHistory,
  type ReviewRecord,
  type UserSummary,
} from "@/lib/types";
import {
  analyzeEmployeeStats,
  describeFlag,
  sortByPeriod,
  type EmployeeStats,
  type Flag,
} from "./stats";
import { redactPII, sanitizeUntrustedText } from "./text";

export {
  analyzeEmployeeStats,
  ATTENTION_FLAGS,
  describeFlag,
  FLAG_LABELS,
} from "./stats";
export type { EmployeeStats, Flag } from "./stats";

export type FactKind =
  | "team"
  | "context"
  | "latest"
  | "change"
  | "trend"
  | "flag"
  | "comment";

export interface Fact {
  id: string;
  /** null for team-level facts. */
  employeeId: string | null;
  kind: FactKind;
  text: string;
}

export interface EmployeeFactIds {
  context: string;
  latest?: string;
  change?: string;
  trend?: string;
  flags: Partial<Record<Flag, string>>;
  comments: { reviewId: string; period: string; factId: string }[];
}

export interface EmployeeAnalysis {
  employee: UserSummary;
  reviews: ReviewRecord[];
  stats: EmployeeStats;
  factIds: EmployeeFactIds;
}

export interface TeamMeta {
  rosterSize: number;
  reviewCount: number;
  earliestPeriod: string | null;
  latestPeriod: string | null;
  openPeriod: string;
  reviewedThisMonth: number;
  /** When set, the analysis only includes reviews up to and including this month. */
  asOfPeriod: string | null;
}

export interface TeamAnalysis {
  employees: EmployeeAnalysis[];
  facts: Fact[];
  teamFacts: Fact[];
  factsById: Map<string, Fact>;
  meta: TeamMeta;
}

/** Stable ids for the team-level facts appended to the catalog. */
export const TEAM_FACT_IDS = { overview: "T1", openMonth: "T2" } as const;

export interface BuildAnalysisOptions {
  now?: Date;
  /**
   * Snapshot mode: only reviews for months up to and including this period
   * are considered, so every delta and flag is computed as of that month.
   */
  asOfPeriod?: string;
}

function describeChange(review: ReviewRecord): string {
  const parts = DIMENSIONS.map(
    (d) => `${d.label} ${review[d.key]}`,
  );
  return `${parts.join(", ")} — overall ${round2(overallScore(review)).toFixed(2)}`;
}

/**
 * Builds the complete deterministic analysis for the team: per-employee
 * stats, rule flags, and an evidence catalog with stable IDs.
 */
export function buildTeamAnalysis(
  employeesInput: EmployeeWithHistory[],
  options: BuildAnalysisOptions = {},
): TeamAnalysis {
  const now = options.now ?? new Date();
  const openPeriod = currentPeriod(now);
  const asOfPeriod = options.asOfPeriod ?? null;

  const employees = [...employeesInput].sort((a, b) =>
    a.name.localeCompare(b.name),
  );

  const facts: Fact[] = [];
  const teamFacts: Fact[] = [];
  const factsById = new Map<string, Fact>();

  let factCounter = 0;
  let commentCounter = 0;

  const addFact = (fact: Fact, isTeam = false): Fact => {
    facts.push(fact);
    factsById.set(fact.id, fact);
    if (isTeam) teamFacts.push(fact);
    return fact;
  };

  const analyses: EmployeeAnalysis[] = [];
  const allPeriods = new Set<string>();
  let reviewCount = 0;
  let reviewedThisMonth = 0;

  for (const employee of employees) {
    const reviews = sortByPeriod(employee.reviews).filter(
      (review) => !asOfPeriod || review.period <= asOfPeriod,
    );
    for (const r of reviews) {
      allPeriods.add(r.period);
      reviewCount += 1;
      if (r.period === openPeriod) reviewedThisMonth += 1;
    }
    const stats = analyzeEmployeeStats(reviews);
    const { latest, previous } = stats;

    const contextId = `F${++factCounter}`;
    addFact({
      id: contextId,
      employeeId: employee.id,
      kind: "context",
      text: latest
        ? `${employee.name} (${employee.title}) — ${reviews.length} review${reviews.length === 1 ? "" : "s"} from ${monthLabel(reviews[0].period)} to ${monthLabel(latest.period)}.`
        : `${employee.name} (${employee.title}) — no reviews yet.`,
    });

    const factIds: EmployeeFactIds = {
      context: contextId,
      flags: {},
      comments: [],
    };

    if (latest) {
      const latestId = `F${++factCounter}`;
      addFact({
        id: latestId,
        employeeId: employee.id,
        kind: "latest",
        text: `Latest review (${monthLabel(latest.period)}): ${describeChange(latest)}.`,
      });
      factIds.latest = latestId;

      if (previous) {
        const changeId = `F${++factCounter}`;
        const parts = DIMENSIONS.map(
          (d) =>
            `${d.label} ${previous[d.key]}→${latest[d.key]} (${formatDelta(stats.dimensionDeltas[d.key] ?? 0)})`,
        );
        const gapNote =
          stats.changeSpanMonths !== null && stats.changeSpanMonths > 1
            ? ` No review in the ${stats.changeSpanMonths - 1} intervening month${stats.changeSpanMonths - 1 === 1 ? "" : "s"}; compared with the last existing review.`
            : "";
        addFact({
          id: changeId,
          employeeId: employee.id,
          kind: "change",
          text: `Change vs ${monthLabel(previous.period)}: ${parts.join(", ")}; overall ${stats.previousOverall?.toFixed(2)}→${stats.latestOverall?.toFixed(2)} (${formatDelta(stats.overallDelta ?? 0)}).${gapNote}`,
        });
        factIds.change = changeId;
      }

      if (stats.threeMonthDelta !== null && stats.anchorPeriod) {
        const trendId = `F${++factCounter}`;
        addFact({
          id: trendId,
          employeeId: employee.id,
          kind: "trend",
          text: `Three-review trend (${monthLabel(stats.anchorPeriod)} → ${monthLabel(latest.period)}): overall ${formatDelta(stats.threeMonthDelta)}; last ${Math.min(3, reviews.length)} reviews average ${stats.threeMonthAverage?.toFixed(2)}.`,
        });
        factIds.trend = trendId;
      }

      for (const flag of stats.flags) {
        const flagId = `F${++factCounter}`;
        addFact({
          id: flagId,
          employeeId: employee.id,
          kind: "flag",
          text: describeFlag(flag, reviews, stats),
        });
        factIds.flags[flag] = flagId;
      }

      // Two comments per employee, excerpted: the full history is already
      // reflected in the computed deltas and flags, and free-tier token
      // limits are tight.
      for (const review of reviews.slice(-2)) {
        const commentId = `C${++commentCounter}`;
        // Prompt hygiene: invisible characters stripped, contact details redacted.
        const clean = redactPII(sanitizeUntrustedText(review.comment));
        const excerpt = clean.length > 200 ? `${clean.slice(0, 200)}…` : clean;
        addFact({
          id: commentId,
          employeeId: employee.id,
          kind: "comment",
          text: `Comment (${monthLabel(review.period)}): "${excerpt}"`,
        });
        factIds.comments.push({
          reviewId: review.id,
          period: review.period,
          factId: commentId,
        });
      }
    } else {
      const flagId = `F${++factCounter}`;
      addFact({
        id: flagId,
        employeeId: employee.id,
        kind: "flag",
        text: "Rule flag: new joiner — no reviews yet.",
      });
      factIds.flags.new_joiner = flagId;
    }

    analyses.push({
      employee: {
        id: employee.id,
        name: employee.name,
        role: employee.role,
        title: employee.title,
      },
      reviews,
      stats,
      factIds,
    });
  }

  const periods = [...allPeriods].sort();
  const earliestPeriod = periods[0] ?? null;
  const latestPeriod = periods[periods.length - 1] ?? null;

  addFact(
    {
      id: TEAM_FACT_IDS.overview,
      employeeId: null,
      kind: "team",
      text:
        latestPeriod && earliestPeriod
          ? `Team: ${employees.length} employees; ${reviewCount} reviews across ${periods.length} month${periods.length === 1 ? "" : "s"} (${monthLabel(earliestPeriod)}–${monthLabel(latestPeriod)}).`
          : `Team: ${employees.length} employees; no reviews recorded yet.`,
    },
    true,
  );
  addFact(
    {
      id: TEAM_FACT_IDS.openMonth,
      employeeId: null,
      kind: "team",
      text: asOfPeriod
        ? `View as of ${monthLabel(asOfPeriod)}: ${reviewCount} reviews from ${employees.length} employees across ${periods.length} month${periods.length === 1 ? "" : "s"} (nothing after ${monthLabel(asOfPeriod)} is considered).`
        : `Open review month ${monthLabel(openPeriod)}: ${reviewedThisMonth} of ${employees.length} employees reviewed so far.`,
    },
    true,
  );

  const meta: TeamMeta = {
    rosterSize: employees.length,
    reviewCount,
    earliestPeriod,
    latestPeriod,
    openPeriod,
    reviewedThisMonth,
    asOfPeriod,
  };

  return { employees: analyses, facts, teamFacts, factsById, meta };
}
