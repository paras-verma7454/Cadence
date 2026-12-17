import { sql } from "drizzle-orm";
import {
  check,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * Cadence data model (single source of truth — drizzle-kit generates migrations
 * from this file).
 *
 * RLS is enabled on every table with no policies: the app only ever talks to
 * Postgres from server code, and with RLS on, any leaked key without
 * BYPASSRLS can read nothing.
 */

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    role: text("role").notNull(),
    title: text("title").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check("users_role_check", sql`${t.role} in ('manager', 'employee')`),
  ],
).enableRLS();

/** One row per employee per month (`period` = 'YYYY-MM'). */
export const reviews = pgTable(
  "reviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    employeeId: uuid("employee_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    period: text("period").notNull(),
    outputQuality: integer("output_quality").notNull(),
    attendance: integer("attendance").notNull(),
    teamwork: integer("teamwork").notNull(),
    comment: text("comment").notNull(),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
  },
  (t) => [
    unique("reviews_employee_period_unique").on(t.employeeId, t.period),
    check("reviews_period_check", sql`${t.period} ~ '^\\d{4}-(0[1-9]|1[0-2])$'`),
    check(
      "reviews_output_quality_check",
      sql`${t.outputQuality} between 1 and 5`,
    ),
    check("reviews_attendance_check", sql`${t.attendance} between 1 and 5`),
    check("reviews_teamwork_check", sql`${t.teamwork} between 1 and 5`),
    check(
      "reviews_comment_check",
      sql`length(trim(${t.comment})) > 0 and length(${t.comment}) <= 1000`,
    ),
  ],
).enableRLS();

/**
 * Cached AI output. `cache_key` = sha256(kind + prompt version + facts JSON),
 * so any new or edited review invalidates the cache by construction.
 */
export const insights = pgTable(
  "insights",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: text("kind").notNull(),
    cacheKey: text("cache_key").notNull().unique(),
    payload: jsonb("payload").notNull(),
    provider: text("provider").notNull(),
    model: text("model"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [
    check("insights_kind_check", sql`${t.kind} in ('team_pulse', 'comment_draft')`),
    check(
      "insights_provider_check",
      sql`${t.provider} in ('gemini', 'groq', 'computed')`,
    ),
  ],
).enableRLS();

export type UserRow = typeof users.$inferSelect;
export type NewUserRow = typeof users.$inferInsert;
export type ReviewRow = typeof reviews.$inferSelect;
export type NewReviewRow = typeof reviews.$inferInsert;
export type InsightRow = typeof insights.$inferSelect;
export type NewInsightRow = typeof insights.$inferInsert;
