import { describe, expect, it } from "vitest";
import {
  buildTeamAnalysis,
  type FactKind,
  type TeamAnalysis,
} from "@/lib/ai/facts";
import {
  MAX_DRAFT_WORDS,
  validateDraftComment,
  validateDraftCommentForContext,
  validateTeamPulseForFacts,
} from "@/lib/ai/schema";
import { addMonths } from "@/lib/period";
import type { EmployeeWithHistory, ReviewRecord } from "@/lib/types";
import { makeReview } from "./helpers/review-fixture";

const NOW = new Date("2026-12-15T00:00:00Z");

// Real UUIDs: the Team Pulse schema validates employee ids with z.uuid().
const ALPHA_ID = "11111111-1111-4111-8111-111111111111";
const BETA_ID = "22222222-2222-4222-8222-222222222222";
const GHOST_ID = "99999999-9999-4999-8999-999999999999";

/** Consecutive monthly history ending at endPeriod (oldest first). */
function makeHistory(
  scores: Array<[number, number, number]>,
  endPeriod: string,
  employeeId: string,
): ReviewRecord[] {
  return scores.map(([outputQuality, attendance, teamwork], index) =>
    makeReview(employeeId, addMonths(endPeriod, index - (scores.length - 1)), {
      outputQuality,
      attendance,
      teamwork,
    }),
  );
}

function fixtureEmployees(): EmployeeWithHistory[] {
  return [
    {
      id: ALPHA_ID,
      name: "Alpha One",
      role: "employee",
      title: "Engineer",
      // Sustained decline: 5 -> 3 overall, flagged as declining.
      reviews: makeHistory(
        [
          [5, 5, 5],
          [4, 4, 4],
          [4, 4, 4],
          [3, 3, 3],
        ],
        "2026-11",
        ALPHA_ID,
      ),
    },
    {
      id: BETA_ID,
      name: "Beta Two",
      role: "employee",
      title: "Engineer",
      // Steady improvement: 2 -> 4 overall, flagged as improving.
      reviews: makeHistory(
        [
          [2, 2, 2],
          [3, 3, 3],
          [3, 3, 3],
          [4, 4, 4],
        ],
        "2026-11",
        BETA_ID,
      ),
    },
  ];
}

const analysis: TeamAnalysis = buildTeamAnalysis(fixtureEmployees(), {
  now: NOW,
});

/** First fact id of a given kind owned by an employee, from the real catalog. */
function firstFactId(kind: FactKind, employeeId: string): string {
  for (const fact of analysis.factsById.values()) {
    if (fact.kind === kind && fact.employeeId === employeeId) return fact.id;
  }
  throw new Error(`No ${kind} fact for ${employeeId}`);
}

const alphaFacts = {
  latest: firstFactId("latest", ALPHA_ID),
  change: firstFactId("change", ALPHA_ID),
  trend: firstFactId("trend", ALPHA_ID),
  flag: firstFactId("flag", ALPHA_ID),
  comment: firstFactId("comment", ALPHA_ID),
};

const betaFacts = {
  latest: firstFactId("latest", BETA_ID),
  change: firstFactId("change", BETA_ID),
  trend: firstFactId("trend", BETA_ID),
  flag: firstFactId("flag", BETA_ID),
  comment: firstFactId("comment", BETA_ID),
};

/** A hand-written, schema-valid pulse that only cites real facts and people. */
function goldenPulse() {
  return {
    headline: "Alpha is trending down while Beta is picking up",
    summary:
      "Alpha slipped from an overall 5 to 3 across recent reviews, while Beta improved from 2 to 4. Both are worth a check-in this month.",
    attention: [
      {
        employeeId: ALPHA_ID,
        severity: "medium",
        reason: "Alpha's three-review trend is down two points.",
        evidence: [alphaFacts.flag, alphaFacts.trend],
      },
    ],
    themes: [
      {
        label: "Sustained focus",
        detail: "Both engineers mention focus in their recent comments.",
        employeeIds: [ALPHA_ID, BETA_ID],
        evidence: [alphaFacts.comment, betaFacts.comment],
      },
    ],
    talkingPoints: [
      {
        employeeId: ALPHA_ID,
        text: "What changed for Alpha between the last two reviews?",
        evidence: [alphaFacts.change, alphaFacts.latest],
      },
      {
        employeeId: BETA_ID,
        text: "What helped Beta's improvement stick?",
        evidence: [betaFacts.trend],
      },
      {
        employeeId: null,
        text: "Which blocker should the team remove first?",
        evidence: ["T1"],
      },
    ],
  };
}

/** Asserts the pulse is rejected with a non-empty, human-readable message. */
function expectPulseRejected(raw: unknown): string {
  try {
    validateTeamPulseForFacts(raw, analysis);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    expect(message.length).toBeGreaterThan(0);
    return message;
  }
  throw new Error("Expected validateTeamPulseForFacts to throw");
}

/** Asserts the draft is rejected with a non-empty, human-readable message. */
function expectDraftRejected(raw: unknown): string {
  try {
    validateDraftComment(raw);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    expect(message.length).toBeGreaterThan(0);
    return message;
  }
  throw new Error("Expected validateDraftComment to throw");
}

describe("validateTeamPulseForFacts", () => {
  it("has a fixture with one declining and one improving employee", () => {
    const alpha = analysis.employees.find((e) => e.employee.id === ALPHA_ID);
    const beta = analysis.employees.find((e) => e.employee.id === BETA_ID);
    expect(alpha?.stats.flags).toContain("declining");
    expect(beta?.stats.flags).toContain("improving");
  });

  it("accepts a golden pulse that cites real fact ids and roster employees", () => {
    const pulse = goldenPulse();
    expect(pulse.talkingPoints.length).toBeGreaterThanOrEqual(3);
    expect(pulse.talkingPoints.length).toBeLessThanOrEqual(5);

    const result = validateTeamPulseForFacts(pulse, analysis);
    expect(result.headline).toBe(pulse.headline);
    expect(result.attention).toHaveLength(1);
    expect(result.attention[0]?.severity).toBe("medium");
    expect(result.themes[0]?.employeeIds).toEqual([ALPHA_ID, BETA_ID]);
  });

  it("drops attention items whose evidence id does not exist", () => {
    expect(analysis.factsById.has("F999")).toBe(false);
    const pulse = goldenPulse();
    pulse.attention[0].evidence = ["F999"];
    const result = validateTeamPulseForFacts(pulse, analysis);
    expect(result.attention).toHaveLength(0);
    expect(result.headline).toBe(pulse.headline);
  });

  it("drops attention items whose evidence belongs to a different employee", () => {
    const pulse = goldenPulse();
    // Attention is about Alpha but cites Beta's latest-review fact.
    pulse.attention[0].evidence = [betaFacts.latest];
    const result = validateTeamPulseForFacts(pulse, analysis);
    expect(result.attention).toHaveLength(0);
  });

  it("keeps only the valid evidence when an attention item cites a mix", () => {
    const pulse = goldenPulse();
    const valid = pulse.attention[0].evidence[0];
    pulse.attention[0].evidence = [betaFacts.latest, valid];
    const result = validateTeamPulseForFacts(pulse, analysis);
    expect(result.attention[0]?.evidence).toEqual([valid]);
  });

  it("rejects a talking point about Alpha that cites Beta's latest fact", () => {
    const pulse = goldenPulse();
    pulse.talkingPoints[0].employeeId = ALPHA_ID;
    pulse.talkingPoints[0].evidence = [betaFacts.latest];
    expectPulseRejected(pulse);
  });

  it("rejects a theme that lists only Alpha but cites Beta's comment", () => {
    const pulse = goldenPulse();
    pulse.themes[0].employeeIds = [ALPHA_ID];
    pulse.themes[0].evidence = [betaFacts.comment];
    expectPulseRejected(pulse);
  });

  it("rejects employee ids that are not in the roster", () => {
    const mutators: Array<(pulse: ReturnType<typeof goldenPulse>) => void> = [
      (pulse) => {
        pulse.attention[0].employeeId = GHOST_ID;
      },
      (pulse) => {
        pulse.themes[0].employeeIds = [GHOST_ID];
      },
      (pulse) => {
        pulse.talkingPoints[0].employeeId = GHOST_ID;
      },
    ];
    for (const mutate of mutators) {
      const pulse = goldenPulse();
      mutate(pulse);
      expectPulseRejected(pulse);
    }
  });

  it("rejects empty evidence arrays", () => {
    const mutators: Array<(pulse: ReturnType<typeof goldenPulse>) => void> = [
      (pulse) => {
        pulse.attention[0].evidence = [];
      },
      (pulse) => {
        pulse.themes[0].evidence = [];
      },
      (pulse) => {
        pulse.talkingPoints[0].evidence = [];
      },
    ];
    for (const mutate of mutators) {
      const pulse = goldenPulse();
      mutate(pulse);
      expectPulseRejected(pulse);
    }
  });

  it("rejects severity 'critical'", () => {
    const pulse = goldenPulse();
    pulse.attention[0].severity = "critical";
    expectPulseRejected(pulse);
  });

  it("rejects a headline that is too long or empty", () => {
    for (const headline of ["x".repeat(161), ""]) {
      const pulse = goldenPulse();
      pulse.headline = headline;
      expectPulseRejected(pulse);
    }
  });

  it("clamps talking point counts above 5 to the max, but rejects fewer than 3", () => {
    const two = goldenPulse();
    two.talkingPoints = two.talkingPoints.slice(0, 2);
    expectPulseRejected(two);

    const six = goldenPulse();
    six.talkingPoints = [
      ...six.talkingPoints,
      ...goldenPulse().talkingPoints,
    ].slice(0, 6);
    expect(six.talkingPoints).toHaveLength(6);
    const validated = validateTeamPulseForFacts(six, analysis);
    expect(validated.talkingPoints).toHaveLength(5);
  });

  it("clamps themes above 5 items to the max", () => {
    const pulse = goldenPulse();
    const theme = pulse.themes[0];
    pulse.themes = Array.from({ length: 6 }, () => structuredClone(theme));
    const validated = validateTeamPulseForFacts(pulse, analysis);
    expect(validated.themes).toHaveLength(5);
  });

  it("rejects an attention reason citing a number none of its evidence contains", () => {
    const pulse = goldenPulse();
    pulse.attention[0].reason = "Alpha's overall dropped by 9 points.";
    expectPulseRejected(pulse);
  });

  it("accepts an attention reason whose numbers come from its evidence", () => {
    const pulse = goldenPulse();
    pulse.attention[0].reason = "Alpha's overall fell from 5.00 to 3.00.";
    expect(() => validateTeamPulseForFacts(pulse, analysis)).not.toThrow();
  });
});

describe("validateDraftComment", () => {
  const fortyWords = Array.from({ length: 40 }, (_, i) => `word${i + 1}`).join(
    " ",
  );

  it("accepts a 40-word comment", () => {
    const result = validateDraftComment({ comment: fortyWords });
    expect(result.comment).toBe(fortyWords);
    expect(fortyWords.split(/\s+/).filter(Boolean)).toHaveLength(40);
  });

  it("rejects an empty comment", () => {
    expectDraftRejected({ comment: "" });
  });

  it("rejects a 20-character comment", () => {
    expectDraftRejected({ comment: "a".repeat(20) });
  });

  it("rejects a comment over MAX_DRAFT_WORDS words", () => {
    const tooLong = Array.from(
      { length: MAX_DRAFT_WORDS + 1 },
      (_, i) => `w${i}`,
    ).join(" ");
    expectDraftRejected({ comment: tooLong });
  });

  it("rejects non-object input", () => {
    for (const raw of [null, "a comment", 42, []]) {
      expectDraftRejected(raw);
    }
  });
});

describe("validateDraftCommentForContext", () => {
  const context = {
    scores: { outputQuality: 4, attendance: 3, teamwork: 2 },
    period: "2026-11",
    recentReviews: [
      makeReview(ALPHA_ID, "2026-10", {
        outputQuality: 3,
        attendance: 4,
        teamwork: 3,
        comment: "Handed off the billing work.",
      }),
    ],
  };

  it("accepts a comment whose numbers come from the scores and history", () => {
    const raw = {
      comment:
        "Output quality held at 4, and your 2 on teamwork is the one to lift - attendance at 3 matches last month.",
    };
    expect(validateDraftCommentForContext(raw, context).comment).toContain(
      "teamwork",
    );
  });

  it("allows scale references like '4 of 5'", () => {
    expect(() =>
      validateDraftCommentForContext(
        {
          comment:
            "You scored 4 of 5 on output - keep that bar high and let's talk about the rest.",
        },
        context,
      ),
    ).not.toThrow();
  });

  it("rejects an invented figure", () => {
    expect(() =>
      validateDraftCommentForContext(
        {
          comment:
            "You improved by 9 points this month - well done, keep it going.",
        },
        context,
      ),
    ).toThrow(/comment draft.*9/);
  });
});
