import { z } from "zod";
import { isFuturePeriod, isPeriodFormat } from "@/lib/period";

export const COMMENT_MAX_LENGTH = 1000;

const scoreSchema = z
  .number()
  .int()
  .min(1, "Choose a score from 1 to 5.")
  .max(5, "Choose a score from 1 to 5.");

export const periodSchema = z
  .string()
  .refine(isPeriodFormat, "Period must look like YYYY-MM.");

export const reviewInputSchema = z.object({
  employeeId: z.uuid(),
  period: periodSchema,
  outputQuality: scoreSchema,
  attendance: scoreSchema,
  teamwork: scoreSchema,
  comment: z
    .string()
    .trim()
    .min(1, "Write a short comment before submitting.")
    .max(COMMENT_MAX_LENGTH, `Keep the comment under ${COMMENT_MAX_LENGTH} characters.`),
});

export type ReviewInput = z.infer<typeof reviewInputSchema>;

export const draftInputSchema = z.object({
  employeeId: z.uuid(),
  period: periodSchema,
  outputQuality: scoreSchema,
  attendance: scoreSchema,
  teamwork: scoreSchema,
  /** "Redraft" — bypass the cached draft once. */
  force: z.boolean().optional().default(false),
});

export type DraftInput = z.infer<typeof draftInputSchema>;

export type ValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; errors: Record<string, string> };

function issuesToErrors(issues: z.ZodIssue[]): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of issues) {
    const key = issue.path.length > 0 ? String(issue.path[0]) : "_form";
    if (!errors[key]) errors[key] = issue.message;
  }
  return errors;
}

export function validateReviewInput(
  input: unknown,
  now: Date = new Date(),
): ValidationResult<ReviewInput> {
  const parsed = reviewInputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, errors: issuesToErrors(parsed.error.issues) };
  }
  if (isFuturePeriod(parsed.data.period, now)) {
    return {
      ok: false,
      errors: { period: "You can't review a month that hasn't happened yet." },
    };
  }
  return { ok: true, data: parsed.data };
}

export function validateDraftInput(
  input: unknown,
  now: Date = new Date(),
): ValidationResult<DraftInput> {
  const parsed = draftInputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, errors: issuesToErrors(parsed.error.issues) };
  }
  if (isFuturePeriod(parsed.data.period, now)) {
    return {
      ok: false,
      errors: { period: "You can't draft feedback for a future month." },
    };
  }
  return { ok: true, data: parsed.data };
}
