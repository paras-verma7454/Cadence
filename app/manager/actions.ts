"use server";

import { revalidatePath } from "next/cache";
import { getEmployeeById, upsertReview } from "@/lib/db/queries";
import { requireManager } from "@/lib/session";
import { validateReviewInput } from "@/lib/validation/review";

export type SubmitReviewResult =
  | { ok: true; period: string; updated: boolean }
  | { ok: false; errors: Record<string, string> };

/**
 * Server action used by the review form. Re-validates everything server-side:
 * a review POST can be forged, so authorization and validation happen here,
 * not just in the UI.
 */
export async function submitReview(input: unknown): Promise<SubmitReviewResult> {
  const manager = await requireManager();

  const validated = validateReviewInput(input);
  if (!validated.ok) {
    return { ok: false, errors: validated.errors };
  }

  const employee = await getEmployeeById(validated.data.employeeId);
  if (!employee) {
    return { ok: false, errors: { employeeId: "Unknown employee." } };
  }

  const review = await upsertReview({
    ...validated.data,
    createdBy: manager.id,
  });

  revalidatePath("/manager");
  revalidatePath(`/manager/employees/${review.employeeId}`);
  revalidatePath("/me");
  return {
    ok: true,
    period: review.period,
    updated: review.updatedAt !== null,
  };
}
