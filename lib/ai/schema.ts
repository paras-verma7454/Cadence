import { z } from "zod";
import type { TeamAnalysis } from "@/lib/ai/facts";
import { monthLabel } from "@/lib/period";
import type { ReviewRecord, ScoreSet } from "@/lib/types";
import { assertGroundedNumbers, findUngroundedNumbers } from "./grounding";

const evidenceRefSchema = z.string().trim().min(1).max(12);

export const teamPulseSchema = z.object({
  headline: z.string().trim().min(1).max(160),
  summary: z.string().trim().min(1).max(900),
  attention: z
    .array(
      z.object({
        employeeId: z.uuid(),
        severity: z.enum(["high", "medium"]),
        reason: z.string().trim().min(1).max(240),
        evidence: z.array(evidenceRefSchema).min(1).max(5),
      }),
    )
    .max(6),
  themes: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(60),
        detail: z.string().trim().min(1).max(240),
        employeeIds: z.array(z.uuid()).min(1).max(20),
        evidence: z.array(evidenceRefSchema).min(1).max(8),
      }),
    )
    .max(5),
  talkingPoints: z
    .array(
      z.object({
        employeeId: z.uuid().nullable(),
        text: z.string().trim().min(1).max(240),
        evidence: z.array(evidenceRefSchema).min(1).max(4),
      }),
    )
    .min(3)
    .max(5),
});

export type TeamPulse = z.infer<typeof teamPulseSchema>;

function zodIssues(error: z.ZodError): string {
  return error.issues
    .slice(0, 4)
    .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`)
    .join("; ");
}

function clampArray(value: unknown, max: number): unknown {
  return Array.isArray(value) ? value.slice(0, max) : value;
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function mapItems(
  value: unknown,
  fn: (item: Record<string, unknown>) => unknown,
): unknown {
  return Array.isArray(value)
    ? value.map((item) =>
        item && typeof item === "object"
          ? fn(item as Record<string, unknown>)
          : item,
      )
    : value;
}

/**
 * JSON-object providers (Groq) cannot enforce array bounds, so structural
 * overages are clamped to the schema maxima before validation. Only shape is
 * touched - content, ids and evidence are still validated strictly below.
 * A talking point's employeeId is nullable by design, so a non-UUID value is
 * read as "whole team" (a valid-but-unknown UUID is still rejected).
 */
function normalizeTeamPulse(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const pulse: Record<string, unknown> = { ...(raw as Record<string, unknown>) };
  pulse.attention = mapItems(clampArray(pulse.attention, 6), (item) => ({
    ...item,
    evidence: clampArray(item.evidence, 5),
  }));
  pulse.themes = mapItems(clampArray(pulse.themes, 5), (item) => ({
    ...item,
    employeeIds: clampArray(item.employeeIds, 20),
    evidence: clampArray(item.evidence, 8),
  }));
  pulse.talkingPoints = mapItems(clampArray(pulse.talkingPoints, 5), (item) => ({
    ...item,
    employeeId:
      typeof item.employeeId === "string" && UUID_RE.test(item.employeeId)
        ? item.employeeId
        : null,
    evidence: clampArray(item.evidence, 4),
  }));
  return pulse;
}

/**
 * Validates a raw Team Pulse against the schema AND resolves every evidence
 * reference and employee id against the actual facts computed for this
 * request. Throws with a human-readable reason (the ladder treats a throw as
 * "this provider's output is unusable" and moves to the next rung).
 */
export function validateTeamPulseForFacts(
  raw: unknown,
  analysis: TeamAnalysis,
): TeamPulse {
  const parsed = teamPulseSchema.safeParse(normalizeTeamPulse(raw));
  if (!parsed.success) {
    throw new Error(`Team Pulse schema invalid: ${zodIssues(parsed.error)}`);
  }
  const pulse = parsed.data;
  const roster = new Set(analysis.employees.map((e) => e.employee.id));

  // Attention items keep only evidence that exists AND is about the named
  // employee; an item with nothing left is dropped, so a claim never renders
  // without supporting evidence. Employee ids are still checked strictly.
  for (const item of pulse.attention) {
    if (!roster.has(item.employeeId)) {
      throw new Error(`attention references unknown employee ${item.employeeId}`);
    }
  }
  pulse.attention = pulse.attention.flatMap((item) => {
    const evidence = item.evidence.filter((ref) => {
      const fact = analysis.factsById.get(ref);
      return fact !== undefined && fact.employeeId === item.employeeId;
    });
    return evidence.length > 0 ? [{ ...item, evidence }] : [];
  });

  const checkEvidence = (
    refs: string[],
    context: string,
    allowedOwner?: string,
  ) => {
    for (const ref of refs) {
      const fact = analysis.factsById.get(ref);
      if (!fact) {
        throw new Error(`${context} cites unknown evidence id "${ref}"`);
      }
      if (allowedOwner && fact.employeeId !== allowedOwner) {
        throw new Error(
          `${context} cites evidence "${ref}" that is not about that employee`,
        );
      }
    }
  };

  for (const theme of pulse.themes) {
    for (const id of theme.employeeIds) {
      if (!roster.has(id)) {
        throw new Error(`theme "${theme.label}" references unknown employee ${id}`);
      }
    }
    const listed = new Set(theme.employeeIds);
    for (const ref of theme.evidence) {
      const fact = analysis.factsById.get(ref);
      if (!fact) {
        throw new Error(
          `theme "${theme.label}" cites unknown evidence id "${ref}"`,
        );
      }
      if (fact.employeeId !== null && !listed.has(fact.employeeId)) {
        throw new Error(
          `theme "${theme.label}" cites evidence "${ref}" from an employee it does not list`,
        );
      }
    }
  }

  for (const point of pulse.talkingPoints) {
    if (point.employeeId !== null && !roster.has(point.employeeId)) {
      throw new Error(
        `talking point references unknown employee ${point.employeeId}`,
      );
    }
    checkEvidence(
      point.evidence,
      "talking point",
      point.employeeId ?? undefined,
    );
  }

  // Hard number grounding where an invented figure would mislead most: an
  // attention reason must be traceable to that item's own evidence.
  for (const item of pulse.attention) {
    const sources = item.evidence.map(
      (ref) => analysis.factsById.get(ref)?.text ?? "",
    );
    assertGroundedNumbers(item.reason, sources, "attention reason");
  }

  // Softer fields: a false positive must not discard an otherwise grounded
  // answer, so these only warn. The summary is included here because
  // legitimate derived aggregates (team average, flag counts) are computed
  // values that by design do not appear in the fact catalog.
  const warnUngrounded = (
    text: string,
    sources: string[],
    field: string,
  ): void => {
    const missing = findUngroundedNumbers(text, sources);
    if (missing.length > 0) {
      console.warn(
        `[team-pulse] ${field} cites ungrounded numbers: ${missing.join(", ")}`,
      );
    }
  };
  warnUngrounded(
    pulse.summary,
    analysis.facts.map((fact) => fact.text),
    "summary",
  );
  warnUngrounded(
    pulse.headline,
    analysis.facts.map((fact) => fact.text),
    "headline",
  );
  for (const theme of pulse.themes) {
    warnUngrounded(
      `${theme.label} ${theme.detail}`,
      theme.evidence.map((ref) => analysis.factsById.get(ref)?.text ?? ""),
      "theme",
    );
  }
  for (const point of pulse.talkingPoints) {
    warnUngrounded(
      point.text,
      point.evidence.map((ref) => analysis.factsById.get(ref)?.text ?? ""),
      "talking point",
    );
  }

  return pulse;
}

// ---------- Comment draft ----------

export const MAX_DRAFT_WORDS = 120;

export const draftCommentSchema = z.object({
  comment: z
    .string()
    .trim()
    .min(30, "Draft is too short to be useful.")
    .max(900)
    .refine(
      (text) => text.split(/\s+/).filter(Boolean).length <= MAX_DRAFT_WORDS,
      `Draft exceeds ${MAX_DRAFT_WORDS} words.`,
    ),
});

export type DraftComment = z.infer<typeof draftCommentSchema>;

export function validateDraftComment(raw: unknown): DraftComment {
  const parsed = draftCommentSchema.safeParse(raw);
  if (!parsed.success) {
    throw new Error(`Comment draft invalid: ${zodIssues(parsed.error)}`);
  }
  return parsed.data;
}

export interface DraftGroundingContext {
  scores: ScoreSet;
  period: string;
  recentReviews: ReviewRecord[];
}

/** Scale phrases ("4 of 5", "1-5") describe the instrument, not a claim. */
function stripScaleReferences(text: string): string {
  return text.replace(/\bof\s+5\b/gi, "").replace(/\b1\s*[-–]\s*5\b/g, "");
}

/**
 * Draft validation plus number grounding: every figure in the comment must
 * come from the scores, the period or the recent reviews the model was given.
 */
export function validateDraftCommentForContext(
  raw: unknown,
  context: DraftGroundingContext,
): DraftComment {
  const draft = validateDraftComment(raw);
  const sources = [
    ...Object.values(context.scores).map(String),
    context.period,
    monthLabel(context.period),
    ...context.recentReviews.flatMap((review) => [
      review.period,
      monthLabel(review.period),
      String(review.outputQuality),
      String(review.attendance),
      String(review.teamwork),
      review.comment,
    ]),
  ];
  assertGroundedNumbers(
    stripScaleReferences(draft.comment),
    sources,
    "comment draft",
  );
  return draft;
}

// ---------- Provider schemas ----------

/**
 * Gemini `responseSchema` (OpenAPI-subset). Mirrors the Zod schema above;
 * Zod is still the authority because Gemini schemas can't express things
 * like "evidence id must exist in the fact catalog".
 */
export const teamPulseGeminiSchema = {
  type: "OBJECT",
  properties: {
    headline: {
      type: "STRING",
      description: "One-sentence headline on the team's state right now.",
    },
    summary: {
      type: "STRING",
      description:
        "2–4 sentences summarising the team, grounded in the supplied facts.",
    },
    attention: {
      type: "ARRAY",
      maxItems: 6,
      items: {
        type: "OBJECT",
        properties: {
          employeeId: { type: "STRING", description: "Employee uuid from the roster." },
          severity: { type: "STRING", enum: ["high", "medium"] },
          reason: {
            type: "STRING",
            description: "Why this person needs attention, citing concrete changes.",
          },
          evidence: {
            type: "ARRAY",
            minItems: 1,
            maxItems: 5,
            items: { type: "STRING" },
            description: "Fact IDs from the supplied catalog about this employee.",
          },
        },
        required: ["employeeId", "severity", "reason", "evidence"],
        propertyOrdering: ["employeeId", "severity", "reason", "evidence"],
      },
    },
    themes: {
      type: "ARRAY",
      maxItems: 5,
      items: {
        type: "OBJECT",
        properties: {
          label: { type: "STRING", description: "Short theme name." },
          detail: { type: "STRING", description: "What the comments say about this theme." },
          employeeIds: {
            type: "ARRAY",
            minItems: 1,
            maxItems: 20,
            items: { type: "STRING" },
          },
          evidence: {
            type: "ARRAY",
            minItems: 1,
            maxItems: 8,
            items: { type: "STRING" },
            description: "Comment fact IDs (C…) that support the theme.",
          },
        },
        required: ["label", "detail", "employeeIds", "evidence"],
        propertyOrdering: ["label", "detail", "employeeIds", "evidence"],
      },
    },
    talkingPoints: {
      type: "ARRAY",
      minItems: 3,
      maxItems: 5,
      items: {
        type: "OBJECT",
        properties: {
          employeeId: {
            type: "STRING",
            nullable: true,
            description: "Employee uuid, or null for a team-wide talking point.",
          },
          text: {
            type: "STRING",
            description: "A question for the manager to ask in a 1:1.",
          },
          evidence: {
            type: "ARRAY",
            minItems: 1,
            maxItems: 4,
            items: { type: "STRING" },
          },
        },
        required: ["employeeId", "text", "evidence"],
        propertyOrdering: ["employeeId", "text", "evidence"],
      },
    },
  },
  required: ["headline", "summary", "attention", "themes", "talkingPoints"],
  propertyOrdering: ["headline", "summary", "attention", "themes", "talkingPoints"],
} as const;

export const draftCommentGeminiSchema = {
  type: "OBJECT",
  properties: {
    comment: {
      type: "STRING",
      description:
        "A first-person manager comment: 2–3 sentences, at most 120 words.",
    },
  },
  required: ["comment"],
  propertyOrdering: ["comment"],
} as const;

/** JSON-shape hint for providers that only support json_object mode (Groq). */
export const teamPulseSchemaHint = `{
  "headline": "string (<=160 chars)",
  "summary": "string (2-4 sentences)",
  "attention": [ { "employeeId": "uuid", "severity": "high|medium", "reason": "string", "evidence": ["F1"] } ],  // 0-6 items
  "themes": [ { "label": "string", "detail": "string", "employeeIds": ["uuid"], "evidence": ["C1"] } ],           // 0-5 items
  "talkingPoints": [ { "employeeId": "uuid or null (JSON null, never a string)", "text": "string", "evidence": ["F1"] } ]                    // exactly 3-5 items
}`;

export const draftCommentSchemaHint = JSON.stringify({
  comment: "string (2-3 sentences, <=120 words)",
});
