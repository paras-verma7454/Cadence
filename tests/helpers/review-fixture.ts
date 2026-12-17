import type { ReviewRecord } from "@/lib/types";

/** Partial overrides for one review fixture; unspecified fields keep defaults. */
export interface ReviewScores {
  outputQuality?: number;
  attendance?: number;
  teamwork?: number;
  comment?: string;
}

/** Builds one ReviewRecord fixture with a valid YYYY-MM period. */
export function makeReview(
  employeeId: string,
  period: string,
  scores: ReviewScores = {},
): ReviewRecord {
  return {
    id: `review-${employeeId}-${period}`,
    employeeId,
    period,
    outputQuality: 4,
    attendance: 4,
    teamwork: 4,
    comment: `Monthly check-in for ${period}.`,
    createdAt: `${period}-15T09:00:00.000Z`,
    updatedAt: null,
    ...scores,
  };
}
