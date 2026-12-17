import { getEmployeeById, getReviewsByEmployee } from "@/lib/db/queries";
import { NotFoundError } from "@/lib/errors";
import type { DraftInput } from "@/lib/validation/review";
import { buildComputedDraft } from "./fallback";
import { cachedAiInsight, type InsightResult } from "./insight";
import { buildDraftPrompt } from "./prompts";
import {
  draftCommentGeminiSchema,
  draftCommentSchemaHint,
  validateDraftCommentForContext,
  type DraftComment,
} from "./schema";

export const DRAFT_PROMPT_VERSION = "v1";

export type CommentDraftResult = InsightResult<DraftComment>;

export async function getCommentDraft(
  input: DraftInput,
): Promise<CommentDraftResult> {
  const employee = await getEmployeeById(input.employeeId);
  if (!employee) throw new NotFoundError("Employee not found");

  const reviews = await getReviewsByEmployee(input.employeeId);
  const recentReviews = reviews
    .filter((review) => review.period < input.period)
    .slice(-2);

  const scores = {
    outputQuality: input.outputQuality,
    attendance: input.attendance,
    teamwork: input.teamwork,
  };

  const { system, user } = buildDraftPrompt({
    employee,
    period: input.period,
    scores,
    recentReviews,
  });

  return cachedAiInsight({
    kind: "comment_draft",
    version: DRAFT_PROMPT_VERSION,
    force: input.force,
    input: {
      employeeId: input.employeeId,
      period: input.period,
      scores,
      // Full content, not just ids: editing a review keeps its id but changes
      // the prompt, so an id-only key would serve a stale draft.
      recentReviews: recentReviews.map(
        ({ id, period, outputQuality, attendance, teamwork, comment }) => ({
          id,
          period,
          outputQuality,
          attendance,
          teamwork,
          comment,
        }),
      ),
    },
    prompt: { system, user },
    responseSchema: draftCommentGeminiSchema,
    schemaHint: draftCommentSchemaHint,
    validate: (raw) =>
      validateDraftCommentForContext(raw, {
        scores,
        period: input.period,
        recentReviews,
      }),
    fallback: () => buildComputedDraft({ employee, scores, recentReviews }),
  });
}
