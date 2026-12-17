import { cache } from "react";
import { asc, desc, eq, sql } from "drizzle-orm";
import { getDb } from "./index";
import { insights, reviews, users, type InsightRow, type ReviewRow, type UserRow } from "./schema";
import type {
  EmployeeWithHistory,
  ReviewRecord,
  Role,
  ScoreSet,
  UserSummary,
} from "@/lib/types";

function toUser(row: UserRow): UserSummary {
  return {
    id: row.id,
    name: row.name,
    role: row.role as Role,
    title: row.title,
  };
}

function toReview(row: ReviewRow): ReviewRecord {
  return {
    id: row.id,
    employeeId: row.employeeId,
    period: row.period,
    outputQuality: row.outputQuality,
    attendance: row.attendance,
    teamwork: row.teamwork,
    comment: row.comment,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt ? row.updatedAt.toISOString() : null,
  };
}

// Read queries are wrapped in React cache() so every caller in one render
// shares a single DB round-trip. Mutations are deliberately not cached.

/** All users: manager first, then employees alphabetically. */
export const listUsers = cache(async (): Promise<UserSummary[]> => {
  const rows = await getDb()
    .select()
    .from(users)
    .orderBy(
      sql`case when ${users.role} = 'manager' then 0 else 1 end`,
      asc(users.name),
    );
  return rows.map(toUser);
});

export const getEmployees = cache(async (): Promise<UserSummary[]> => {
  const rows = await getDb()
    .select()
    .from(users)
    .where(eq(users.role, "employee"))
    .orderBy(asc(users.name));
  return rows.map(toUser);
});

export const getUserById = cache(async (id: string): Promise<UserSummary | null> => {
  const rows = await getDb().select().from(users).where(eq(users.id, id)).limit(1);
  return rows[0] ? toUser(rows[0]) : null;
});

export const getEmployeeById = cache(
  async (id: string): Promise<UserSummary | null> => {
    const rows = await getDb()
      .select()
      .from(users)
      .where(eq(users.id, id))
      .limit(1);
    const row = rows[0];
    if (!row || row.role !== "employee") return null;
    return toUser(row);
  },
);

export const getReviewsByEmployee = cache(
  async (employeeId: string): Promise<ReviewRecord[]> => {
    const rows = await getDb()
      .select()
      .from(reviews)
      .where(eq(reviews.employeeId, employeeId))
      .orderBy(asc(reviews.period));
    return rows.map(toReview);
  },
);

export const getAllReviews = cache(async (): Promise<ReviewRecord[]> => {
  const rows = await getDb()
    .select()
    .from(reviews)
    .orderBy(asc(reviews.employeeId), asc(reviews.period));
  return rows.map(toReview);
});

/** Distinct review months, newest first (for timeframe pickers). */
export const listReviewPeriods = cache(async (): Promise<string[]> => {
  const rows = await getDb()
    .selectDistinct({ period: reviews.period })
    .from(reviews)
    .orderBy(desc(reviews.period));
  return rows.map((row) => row.period);
});

/** Employees (alphabetical) each with their full review history (oldest first). */
export const getEmployeesWithHistory = cache(
  async (): Promise<EmployeeWithHistory[]> => {
    const [employees, allReviews] = await Promise.all([
      getEmployees(),
      getAllReviews(),
    ]);
    const byEmployee = new Map<string, ReviewRecord[]>();
    for (const review of allReviews) {
      const list = byEmployee.get(review.employeeId);
      if (list) list.push(review);
      else byEmployee.set(review.employeeId, [review]);
    }
    return employees.map((employee) => ({
      ...employee,
      reviews: byEmployee.get(employee.id) ?? [],
    }));
  },
);

export const getReviewForPeriod = cache(
  async (employeeId: string, period: string): Promise<ReviewRecord | null> => {
    const rows = await getDb()
      .select()
      .from(reviews)
      .where(
        sql`${reviews.employeeId} = ${employeeId} and ${reviews.period} = ${period}`,
      )
      .limit(1);
    return rows[0] ? toReview(rows[0]) : null;
  },
);

export interface UpsertReviewArgs extends ScoreSet {
  employeeId: string;
  period: string;
  comment: string;
  createdBy: string;
}

/** Inserts a review or updates the existing one for (employee, period). */
export async function upsertReview(
  args: UpsertReviewArgs,
): Promise<ReviewRecord> {
  const rows = await getDb()
    .insert(reviews)
    .values({
      employeeId: args.employeeId,
      period: args.period,
      outputQuality: args.outputQuality,
      attendance: args.attendance,
      teamwork: args.teamwork,
      comment: args.comment,
      createdBy: args.createdBy,
    })
    .onConflictDoUpdate({
      target: [reviews.employeeId, reviews.period],
      set: {
        outputQuality: args.outputQuality,
        attendance: args.attendance,
        teamwork: args.teamwork,
        comment: args.comment,
        updatedAt: sql`now()`,
      },
    })
    .returning();
  return toReview(rows[0]);
}

export async function getInsightByKey(
  cacheKey: string,
): Promise<InsightRow | null> {
  const rows = await getDb()
    .select()
    .from(insights)
    .where(eq(insights.cacheKey, cacheKey))
    .limit(1);
  return rows[0] ?? null;
}

export interface SaveInsightArgs {
  kind: "team_pulse" | "comment_draft";
  cacheKey: string;
  payload: unknown;
  provider: "gemini" | "groq" | "computed";
  model: string | null;
}

export async function saveInsight(args: SaveInsightArgs): Promise<InsightRow> {
  const rows = await getDb()
    .insert(insights)
    .values({
      kind: args.kind,
      cacheKey: args.cacheKey,
      payload: args.payload,
      provider: args.provider,
      model: args.model,
    })
    .onConflictDoUpdate({
      target: insights.cacheKey,
      set: {
        payload: args.payload,
        provider: args.provider,
        model: args.model,
        createdAt: sql`now()`,
      },
    })
    .returning();
  return rows[0];
}
