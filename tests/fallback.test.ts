import { describe, expect, it } from "vitest";
import { buildComputedDraft, buildComputedPulse } from "@/lib/ai/fallback";
import { buildTeamAnalysis } from "@/lib/ai/facts";
import { validateTeamPulseForFacts } from "@/lib/ai/schema";
import {
  DIMENSIONS,
  type EmployeeWithHistory,
  type ReviewRecord,
  type ScoreSet,
  type UserSummary,
} from "@/lib/types";
import { makeReview } from "./helpers/review-fixture";
import {
  loadSeedData,
  reviewPeriodsFor,
  seedPeriods,
  SEED_LAST_PERIOD,
  type SeedData,
} from "./helpers/seed-fixture";

const NOW = new Date("2026-12-15T00:00:00Z");

// ---------------------------------------------------------------------------
// Seeded team: scripts/seed-data.json, periods anchored to 2026-11 exactly
// like scripts/seed.ts (and tests/facts.test.ts).
// ---------------------------------------------------------------------------

/** Deterministic RFC 4122 v4-shaped ids so pulse validation accepts them. */
function seededUuid(index: number): string {
  return `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
}

function buildSeededEmployees(data: SeedData): EmployeeWithHistory[] {
  const periods = seedPeriods(data, SEED_LAST_PERIOD);

  return data.employees.map((employee, employeeIndex): EmployeeWithHistory => {
    const id = seededUuid(employeeIndex);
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

describe("buildComputedPulse over scripts/seed-data.json", () => {
  const seed = loadSeedData();
  const analysis = buildTeamAnalysis(buildSeededEmployees(seed), {
    now: NOW,
  });
  const pulse = buildComputedPulse(analysis);

  it("produces a pulse that validates against the real fact catalog", () => {
    expect(() => validateTeamPulseForFacts(pulse, analysis)).not.toThrow();
    expect(pulse.attention.length).toBeGreaterThan(0);
    expect(pulse.talkingPoints.length).toBeGreaterThanOrEqual(3);
    expect(pulse.talkingPoints.length).toBeLessThanOrEqual(5);
  });

  it("marks sudden-drop employees high and other attention flags medium", () => {
    for (const item of pulse.attention) {
      const entry = analysis.employees.find(
        (e) => e.employee.id === item.employeeId,
      );
      if (!entry) {
        throw new Error(`Attention cites unknown employee ${item.employeeId}`);
      }
      const expected = entry.stats.flags.includes("sudden_drop")
        ? "high"
        : "medium";
      expect(item.severity, entry.employee.name).toBe(expected);
    }

    const sofia = analysis.employees.find((e) => e.employee.name === "Sofia Rossi");
    if (!sofia) throw new Error("Seed data no longer contains Sofia Rossi");
    expect(sofia.stats.flags).toContain("sudden_drop");
    expect(
      pulse.attention.find((item) => item.employeeId === sofia.employee.id)
        ?.severity,
    ).toBe("high");
  });

  it("keeps every theme multi-employee and multi-evidence", () => {
    for (const theme of pulse.themes) {
      expect(new Set(theme.employeeIds).size).toBeGreaterThanOrEqual(2);
      expect(new Set(theme.employeeIds).size).toBe(theme.employeeIds.length);
      expect(theme.evidence.length).toBeGreaterThanOrEqual(2);
      expect(new Set(theme.evidence).size).toBe(theme.evidence.length);
    }
  });

  it("cites only evidence ids present in the fact catalog", () => {
    const refs = [
      ...pulse.attention.flatMap((item) => item.evidence),
      ...pulse.themes.flatMap((theme) => theme.evidence),
      ...pulse.talkingPoints.flatMap((point) => point.evidence),
    ];
    expect(refs.length).toBeGreaterThan(0);
    for (const ref of refs) {
      expect(analysis.factsById.has(ref), `missing evidence ${ref}`).toBe(true);
    }
  });
});

describe("buildComputedPulse with an empty roster", () => {
  const analysis = buildTeamAnalysis([], { now: NOW });

  it("still produces a schema-valid pulse", () => {
    const pulse = buildComputedPulse(analysis);
    expect(() => validateTeamPulseForFacts(pulse, analysis)).not.toThrow();
    expect(pulse.attention).toEqual([]);
    expect(pulse.themes).toEqual([]);
    expect(pulse.talkingPoints.length).toBeGreaterThanOrEqual(3);
  });
});

// ---------------------------------------------------------------------------
// buildComputedDraft
// ---------------------------------------------------------------------------

const DRAFT_EMPLOYEE: UserSummary = {
  id: "33333333-3333-4333-8333-333333333333",
  name: "Casey Doe",
  role: "employee",
  title: "Engineer",
};

function buildDraft(scores: ScoreSet, recentReviews: ReviewRecord[] = []) {
  return buildComputedDraft({
    employee: DRAFT_EMPLOYEE,
    scores,
    recentReviews,
  });
}

function wordCount(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

describe("buildComputedDraft", () => {
  it("is deterministic for the same input", () => {
    const history = [
      makeReview(DRAFT_EMPLOYEE.id, "2026-09", {
        outputQuality: 3,
        attendance: 3,
        teamwork: 3,
      }),
      makeReview(DRAFT_EMPLOYEE.id, "2026-10", {
        outputQuality: 3,
        attendance: 4,
        teamwork: 3,
      }),
    ];
    const scores: ScoreSet = { outputQuality: 4, attendance: 4, teamwork: 5 };
    expect(buildDraft(scores, history)).toEqual(buildDraft(scores, history));
  });

  it("produces a useful-length comment with no history", () => {
    const { comment } = buildDraft({
      outputQuality: 4,
      attendance: 3,
      teamwork: 5,
    });
    expect(comment.length).toBeGreaterThanOrEqual(30);
    expect(wordCount(comment)).toBeLessThanOrEqual(120);
    expect(comment).toContain("picture is still forming");
  });

  it("references the previous month when the prior overall was lower", () => {
    const history = [
      makeReview(DRAFT_EMPLOYEE.id, "2026-09", {
        outputQuality: 2,
        attendance: 2,
        teamwork: 2,
      }),
      makeReview(DRAFT_EMPLOYEE.id, "2026-10", {
        outputQuality: 2,
        attendance: 3,
        teamwork: 2,
      }),
    ];
    const { comment } = buildDraft(
      { outputQuality: 5, attendance: 4, teamwork: 5 },
      history,
    );
    expect(
      ["Compared with", "roughly level", "picture is still forming"].some(
        (phrase) => comment.includes(phrase),
      ),
    ).toBe(true);
    expect(comment).toContain("Oct 2026");
  });

  it("names the strongest dimension when the three scores differ", () => {
    const { comment } = buildDraft({
      outputQuality: 5,
      attendance: 2,
      teamwork: 3,
    });
    const strongestLabel = DIMENSIONS.find((d) => d.key === "outputQuality")!.label;
    expect(comment).toContain(strongestLabel);
    expect(comment).not.toContain("even across the board");
  });

  it("uses the even-across-the-board branch for equal scores", () => {
    const { comment } = buildDraft({
      outputQuality: 4,
      attendance: 4,
      teamwork: 4,
    });
    expect(comment).toContain("even across the board");
  });

  it("stays within 120 words for extreme inputs", () => {
    for (const scores of [
      { outputQuality: 1, attendance: 1, teamwork: 1 },
      { outputQuality: 5, attendance: 5, teamwork: 5 },
    ]) {
      const { comment } = buildDraft(scores);
      expect(comment.length).toBeGreaterThanOrEqual(30);
      expect(wordCount(comment)).toBeLessThanOrEqual(120);
    }
  });
});
