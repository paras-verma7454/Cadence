export type Role = "manager" | "employee";

export type DimensionKey = "outputQuality" | "attendance" | "teamwork";

export interface DimensionMeta {
  key: DimensionKey;
  label: string;
  short: string;
  /** Short meaning of the two ends of the 1–5 scale, shown under the pips. */
  low: string;
  high: string;
  /** One-line definitions used in the review form. */
  description: string;
}

export const DIMENSIONS: readonly DimensionMeta[] = [
  {
    key: "outputQuality",
    label: "Output Quality",
    short: "Output",
    low: "Needs work",
    high: "Exceptional",
    description: "Quality and completeness of delivered work.",
  },
  {
    key: "attendance",
    label: "Attendance",
    short: "Attendance",
    low: "Often absent",
    high: "Always present",
    description: "Reliability, availability and participation in the team's rhythm.",
  },
  {
    key: "teamwork",
    label: "Teamwork",
    short: "Teamwork",
    low: "Works in isolation",
    high: "Lifts the team",
    description: "Collaboration, communication and support for teammates.",
  },
] as const;

export interface UserSummary {
  id: string;
  name: string;
  role: Role;
  title: string;
}

export interface ScoreSet {
  outputQuality: number;
  attendance: number;
  teamwork: number;
}

export interface ReviewRecord extends ScoreSet {
  id: string;
  employeeId: string;
  period: string;
  comment: string;
  createdAt: string;
  updatedAt: string | null;
}

export interface EmployeeWithHistory extends UserSummary {
  reviews: ReviewRecord[];
}

export function overallScore(scores: ScoreSet): number {
  return (scores.outputQuality + scores.attendance + scores.teamwork) / 3;
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function formatDelta(value: number): string {
  const rounded = round2(value);
  if (rounded === 0) return "0";
  return `${rounded > 0 ? "+" : "−"}${Math.abs(rounded).toFixed(2)}`;
}

export const ROLE_LABEL: Record<Role, string> = {
  manager: "Manager",
  employee: "Employee",
};
