import { describe, expect, it } from "vitest";
import {
  analyzeEmployeeStats,
  buildTeamAnalysis,
  type Flag,
  type TeamAnalysis,
} from "@/lib/ai/facts";
import { addMonths } from "@/lib/period";
import {
  DIMENSIONS,
  type EmployeeWithHistory,
  type ReviewRecord,
} from "@/lib/types";
import { makeReview } from "./helpers/review-fixture";
import {
  loadSeedData,
  reviewPeriodsFor,
  seedPeriods,
  SEED_LAST_PERIOD,
  type SeedData,
} from "./helpers/seed-fixture";

/** Consecutive monthly history ending at endPeriod (oldest first). */
function makeHistory(
  scores: Array<[number, number, number]>,
  endPeriod = "2026-11",
  employeeId = "employee-1",
): ReviewRecord[] {
  return scores.map(([outputQuality, attendance, teamwork], index) =>
    makeReview(employeeId, addMonths(endPeriod, index - (scores.length - 1)), {
      outputQuality,
      attendance,
      teamwork,
    }),
  );
}

describe("analyzeEmployeeStats", () => {
  it("returns no latest review and only new_joiner for empty history", () => {
    const stats = analyzeEmployeeStats([]);
    expect(stats.latest).toBeNull();
    expect(stats.latestOverall).toBeNull();
    expect(stats.changeSpanMonths).toBeNull();
    expect(stats.flags).toEqual(["new_joiner"]);
  });

  it("treats a single review as a new joiner, never steady", () => {
    const stats = analyzeEmployeeStats(makeHistory([[5, 5, 5]]));
    expect(stats.flags).toContain("new_joiner");
    expect(stats.flags).not.toContain("steady");
  });

  it("treats two reviews as a new joiner with no steady claim", () => {
    const stats = analyzeEmployeeStats(
      makeHistory([
        [4, 4, 4],
        [4, 4, 4],
      ]),
    );
    expect(stats.flags).toContain("new_joiner");
    expect(stats.flags).not.toContain("steady");
  });

  it("flags a slow decline as declining and not improving", () => {
    const stats = analyzeEmployeeStats(
      makeHistory([
        [5, 5, 5],
        [5, 5, 5],
        [5, 5, 5],
        [3, 3, 3],
        [3, 3, 3],
        [3, 3, 3],
      ]),
    );
    expect(stats.flags).toContain("declining");
    expect(stats.flags).not.toContain("improving");
  });

  it("flags a sudden attendance drop and suppresses declining", () => {
    const stats = analyzeEmployeeStats(
      makeHistory([
        [4, 4, 4],
        [4, 4, 4],
        [4, 4, 4],
        [4, 2, 4],
      ]),
    );
    expect(stats.dimensionDeltas.attendance).toBe(-2);
    expect(stats.flags).toContain("sudden_drop");
    // The overall score also dropped by > 0.5, so without the suppression
    // rule this history would have been flagged as declining.
    expect(stats.overallDelta).toBeLessThanOrEqual(-0.5);
    expect(stats.flags).not.toContain("declining");
  });

  it("flags an all-round top performer and never calls them declining", () => {
    const stats = analyzeEmployeeStats(
      makeHistory([
        [5, 5, 5],
        [5, 5, 5],
        [5, 5, 5],
      ]),
    );
    expect(stats.flags).toContain("top_performer");
    expect(stats.flags).not.toContain("declining");
  });

  it("flags a steady improver as improving", () => {
    const stats = analyzeEmployeeStats(
      makeHistory([
        [2, 2, 2],
        [2, 2, 2],
        [3, 3, 3],
        [3, 3, 3],
        [3, 3, 3],
        [4, 4, 4],
        [4, 4, 4],
        [4, 4, 4],
      ]),
    );
    expect(stats.flags).toContain("improving");
    expect(stats.flags).not.toContain("declining");
  });

  it("flags a flat history as steady", () => {
    const stats = analyzeEmployeeStats(
      makeHistory([
        [4, 4, 4],
        [4, 4, 4],
        [4, 4, 4],
      ]),
    );
    expect(stats.flags).toContain("steady");
  });

  it("reports the real span across a skipped month and explains it in the change fact", () => {
    const reviews = [
      makeReview("employee-1", "2026-01", { outputQuality: 4, attendance: 4 }),
      makeReview("employee-1", "2026-02", { outputQuality: 4, attendance: 3 }),
      makeReview("employee-1", "2026-04", { outputQuality: 3, attendance: 3 }),
    ];

    const stats = analyzeEmployeeStats(reviews);
    expect(stats.changeSpanMonths).toBe(2);

    const analysis = buildTeamAnalysis(
      [
        {
          id: "employee-1",
          name: "Test Person",
          role: "employee",
          title: "Engineer",
          reviews,
        },
      ],
      { now: new Date("2026-12-15T00:00:00Z") },
    );

    const changeId = analysis.employees[0].factIds.change;
    expect(changeId).toBeDefined();
    const changeFact = analysis.factsById.get(changeId ?? "");
    expect(changeFact).toBeDefined();
    expect(changeFact?.text).toContain("intervening month");
  });

  it("resolves strongest and weakest to real dimensions even on ties", () => {
    const stats = analyzeEmployeeStats(makeHistory([[5, 2, 2]]));
    const keys = DIMENSIONS.map((d) => d.key);

    expect(stats.strongest).not.toBeNull();
    expect(stats.weakest).not.toBeNull();
    expect(keys).toContain(stats.strongest);
    expect(keys).toContain(stats.weakest);
    // First-seen wins a tie, and both picks stay distinct when they can.
    expect(stats.strongest).toBe("outputQuality");
    expect(stats.weakest).toBe("attendance");
  });

  it("reports no weakest area when every dimension is equal", () => {
    const stats = analyzeEmployeeStats(makeHistory([[4, 4, 4]]));
    expect(stats.strongest).toBe("outputQuality");
    expect(stats.weakest).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// Seed invariants: the demo data in scripts/seed-data.json must produce the
// flags the product promises, and the fact catalog must stay consistent.
// ---------------------------------------------------------------------------

/** Mirrors the period assignment in scripts/seed.ts, anchored to 2026-11. */
function buildSeededEmployees(data: SeedData): EmployeeWithHistory[] {
  const periods = seedPeriods(data, SEED_LAST_PERIOD);

  return data.employees.map((employee, employeeIndex): EmployeeWithHistory => {
    const id = `employee-${employeeIndex}`;
    const reviewPeriods = reviewPeriodsFor(employee, periods);

    const reviews = employee.reviews.map((seedReview, reviewIndex) =>
      makeReview(id, reviewPeriods[reviewIndex], seedReview),
    );

    return {
      id,
      name: employee.name,
      role: "employee",
      title: employee.title,
      reviews,
    };
  });
}

function flagsFor(analysis: TeamAnalysis, name: string): Flag[] {
  const employee = analysis.employees.find((e) => e.employee.name === name);
  if (!employee) throw new Error(`Missing seeded employee: ${name}`);
  return employee.stats.flags;
}

describe("buildTeamAnalysis over scripts/seed-data.json", () => {
  const seed = loadSeedData();
  const analysis = buildTeamAnalysis(buildSeededEmployees(seed), {
    now: new Date("2026-12-15T00:00:00Z"),
  });

  it("produces the intended demo flags", () => {
    expect(flagsFor(analysis, "Aarav Mehta")).toContain("declining");
    expect(flagsFor(analysis, "Sofia Rossi")).toContain("sudden_drop");
    expect(flagsFor(analysis, "Kwame Osei")).toContain("top_performer");
    expect(flagsFor(analysis, "Mei Lin Chen")).toContain("new_joiner");
    expect(flagsFor(analysis, "Diego Herrera")).toContain("improving");
  });

  it("keeps every fact id unique", () => {
    const ids = analysis.facts.map((fact) => fact.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(analysis.factsById.size).toBe(ids.length);
  });

  it("references only facts that exist in the catalog", () => {
    for (const employee of analysis.employees) {
      const refs: Array<string | undefined> = [
        employee.factIds.context,
        employee.factIds.latest,
        employee.factIds.change,
        employee.factIds.trend,
        ...Object.values(employee.factIds.flags),
        ...employee.factIds.comments.map((comment) => comment.factId),
      ];
      for (const ref of refs) {
        if (ref !== undefined) {
          expect(analysis.factsById.has(ref)).toBe(true);
        }
      }
    }
  });

  it("counts every seeded review in meta.reviewCount", () => {
    const total = seed.employees.reduce(
      (sum, employee) => sum + employee.reviews.length,
      0,
    );
    expect(analysis.meta.reviewCount).toBe(total);
  });
});
