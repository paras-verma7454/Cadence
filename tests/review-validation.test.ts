import { describe, expect, it } from "vitest";
import {
  COMMENT_MAX_LENGTH,
  validateDraftInput,
  validateReviewInput,
} from "@/lib/validation/review";

const EMPLOYEE_ID = "550e8400-e29b-41d4-a716-446655440000";
const NOW = new Date("2026-12-15T00:00:00Z");

function validReview(overrides: Record<string, unknown> = {}) {
  return {
    employeeId: EMPLOYEE_ID,
    period: "2026-11",
    outputQuality: 4,
    attendance: 3,
    teamwork: 5,
    comment: "A solid month overall.",
    ...overrides,
  };
}

function validDraft(overrides: Record<string, unknown> = {}) {
  return {
    employeeId: EMPLOYEE_ID,
    period: "2026-11",
    outputQuality: 4,
    attendance: 3,
    teamwork: 5,
    ...overrides,
  };
}

describe("validateReviewInput", () => {
  it("accepts valid input", () => {
    const result = validateReviewInput(validReview(), NOW);
    expect(result.ok).toBe(true);
  });

  it.each([0, 6, 3.5])("rejects the score %s", (score) => {
    const result = validateReviewInput(validReview({ outputQuality: score }), NOW);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.outputQuality).toBeDefined();
  });

  it("rejects an empty or whitespace-only comment", () => {
    for (const comment of ["", "   "]) {
      const result = validateReviewInput(validReview({ comment }), NOW);
      expect(result.ok).toBe(false);
      if (result.ok) continue;
      expect(result.errors.comment).toBeDefined();
    }
  });

  it("rejects a comment over the max length but accepts exactly the max", () => {
    const tooLong = validateReviewInput(
      validReview({ comment: "a".repeat(COMMENT_MAX_LENGTH + 1) }),
      NOW,
    );
    expect(tooLong.ok).toBe(false);
    if (!tooLong.ok) expect(tooLong.errors.comment).toBeDefined();

    const justRight = validateReviewInput(
      validReview({ comment: "a".repeat(COMMENT_MAX_LENGTH) }),
      NOW,
    );
    expect(justRight.ok).toBe(true);
  });

  it("rejects a future period but accepts current and past periods", () => {
    const future = validateReviewInput(validReview({ period: "2027-01" }), NOW);
    expect(future.ok).toBe(false);
    if (!future.ok) expect(future.errors.period).toBeDefined();

    expect(validateReviewInput(validReview({ period: "2026-12" }), NOW).ok).toBe(true);
    expect(validateReviewInput(validReview({ period: "2025-06" }), NOW).ok).toBe(true);
  });

  it.each(["2026-13", "2026-1"])("rejects the malformed period %s", (period) => {
    const result = validateReviewInput(validReview({ period }), NOW);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.period).toBeDefined();
  });

  it("rejects a non-uuid employeeId", () => {
    const result = validateReviewInput(validReview({ employeeId: "not-a-uuid" }), NOW);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.employeeId).toBeDefined();
  });
});

describe("validateDraftInput", () => {
  it("defaults force to false", () => {
    const result = validateDraftInput(validDraft(), NOW);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.force).toBe(false);
  });

  it("rejects a future period", () => {
    const result = validateDraftInput(validDraft({ period: "2027-01" }), NOW);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.period).toBeDefined();
  });
});
