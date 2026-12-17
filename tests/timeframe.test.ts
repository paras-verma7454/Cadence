import { describe, expect, it } from "vitest";
import { buildTeamAnalysis } from "@/lib/ai/facts";
import { addMonths } from "@/lib/period";
import type { EmployeeWithHistory, ReviewRecord } from "@/lib/types";

const NOW = new Date("2026-05-15T00:00:00Z");

function makeReview(
  employeeId: string,
  period: string,
  score: number,
): ReviewRecord {
  return {
    id: `review-${employeeId}-${period}`,
    employeeId,
    period,
    outputQuality: score,
    attendance: score,
    teamwork: score,
    comment: `Check-in for ${period}: ${score} across the board.`,
    createdAt: `${period}-15T09:00:00.000Z`,
    updatedAt: null,
  };
}

/** Four consecutive months (Jan-Apr 2026), oldest first, with rising scores. */
function makeEmployees(): EmployeeWithHistory[] {
  const base = "2026-04";
  const scores = [2, 3, 4, 5];
  return [
    {
      id: "employee-1",
      name: "Test Person",
      role: "employee",
      title: "Engineer",
      reviews: scores.map((score, index) =>
        makeReview("employee-1", addMonths(base, index - (scores.length - 1)), score),
      ),
    },
  ];
}

describe("buildTeamAnalysis timeframe", () => {
  it("includes every review for all time", () => {
    const analysis = buildTeamAnalysis(makeEmployees(), { now: NOW });
    expect(analysis.meta.asOfPeriod).toBeNull();
    expect(analysis.meta.reviewCount).toBe(4);
    expect(analysis.meta.latestPeriod).toBe("2026-04");
  });

  it("only includes reviews up to and including the as-of month", () => {
    const analysis = buildTeamAnalysis(makeEmployees(), {
      now: NOW,
      asOfPeriod: "2026-02",
    });
    expect(analysis.meta.asOfPeriod).toBe("2026-02");
    expect(analysis.meta.reviewCount).toBe(2);
    expect(analysis.meta.earliestPeriod).toBe("2026-01");
    expect(analysis.meta.latestPeriod).toBe("2026-02");

    const texts = analysis.facts.map((fact) => fact.text).join("\n");
    expect(texts).not.toContain("Mar 2026");
    expect(texts).not.toContain("Apr 2026");
    expect(texts).toContain("View as of Feb 2026");
  });

  it("computes the latest score as of the snapshot, not the true latest", () => {
    const employees = makeEmployees();
    const allTime = buildTeamAnalysis(employees, { now: NOW });
    const asOf = buildTeamAnalysis(employees, { now: NOW, asOfPeriod: "2026-02" });
    expect(allTime.employees[0].stats.latestOverall).toBe(5);
    expect(asOf.employees[0].stats.latestOverall).toBe(3);
  });

  it("treats an as-of month before any review as an empty team", () => {
    const analysis = buildTeamAnalysis(makeEmployees(), {
      now: NOW,
      asOfPeriod: "2025-12",
    });
    expect(analysis.meta.reviewCount).toBe(0);
    expect(analysis.meta.latestPeriod).toBeNull();
    expect(analysis.employees[0].stats.latest).toBeNull();
    expect(analysis.employees[0].stats.flags).toEqual(["new_joiner"]);
  });

  it("matches all time when the snapshot is the latest month", () => {
    const employees = makeEmployees();
    const allTime = buildTeamAnalysis(employees, { now: NOW });
    const asOf = buildTeamAnalysis(employees, { now: NOW, asOfPeriod: "2026-04" });
    expect(asOf.meta.reviewCount).toBe(allTime.meta.reviewCount);
    expect(asOf.employees[0].stats.latestOverall).toBe(
      allTime.employees[0].stats.latestOverall,
    );
  });
});
