/**
 * Idempotent seed: wipes users/reviews/insights and recreates the demo data
 * from scripts/seed-data.json.
 *
 *   npm run seed
 *
 * Runs against the DIRECT Neon connection (DATABASE_URL), not the pooler.
 */
import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { insights, reviews, users } from "../lib/db/schema";
import { addMonths, lastCompletedPeriod } from "../lib/period";

interface SeedReview {
  outputQuality: number;
  attendance: number;
  teamwork: number;
  comment: string;
}

interface SeedEmployee {
  name: string;
  title: string;
  pattern: string;
  skipMonthAfterIndex?: number;
  reviews: SeedReview[];
}

interface SeedData {
  manager: { name: string; title: string };
  employees: SeedEmployee[];
}

function loadSeedData(): SeedData {
  const file = path.join(import.meta.dirname, "seed-data.json");
  const data = JSON.parse(fs.readFileSync(file, "utf8")) as SeedData;
  if (data.employees.length !== 20) {
    throw new Error(`Expected 20 employees, found ${data.employees.length}`);
  }
  for (const employee of data.employees) {
    for (const review of employee.reviews) {
      for (const score of [review.outputQuality, review.attendance, review.teamwork]) {
        if (!Number.isInteger(score) || score < 1 || score > 5) {
          throw new Error(`Bad score for ${employee.name}: ${score}`);
        }
      }
    }
  }
  return data;
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set (direct Neon connection).");

  const db = drizzle(neon(url));
  const data = loadSeedData();

  // Last completed month; the current month is deliberately left open so a
  // manager can submit a fresh review immediately in the demo.
  const lastPeriod = lastCompletedPeriod();
  const maxReviews = Math.max(...data.employees.map((e) => e.reviews.length));
  const anyGap = data.employees.some((e) => e.skipMonthAfterIndex !== undefined);
  const totalMonths = maxReviews + (anyGap ? 1 : 0);
  const periods: string[] = [];
  for (let i = 0; i < totalMonths; i++) {
    periods.push(addMonths(lastPeriod, i - (totalMonths - 1)));
  }

  console.log(`Seeding Cadence for ${lastPeriod} (open month: ${addMonths(lastPeriod, 1)})`);
  console.log(`History window: ${periods[0]} → ${periods[periods.length - 1]} (${periods.length} months)`);

  // Reset (idempotent).
  await db.delete(insights);
  await db.delete(reviews);
  await db.delete(users);

  const insertedUsers = await db
    .insert(users)
    .values([
      { name: data.manager.name, role: "manager", title: data.manager.title },
      ...data.employees.map((e) => ({
        name: e.name,
        role: "employee",
        title: e.title,
      })),
    ])
    .returning({ id: users.id, name: users.name, role: users.role });

  const byName = new Map(insertedUsers.map((u) => [u.name, u.id]));
  const managerId = byName.get(data.manager.name);
  if (!managerId) throw new Error("Manager insert failed");

  const reviewRows: (typeof reviews.$inferInsert)[] = [];

  for (const employee of data.employees) {
    const employeeId = byName.get(employee.name);
    if (!employeeId) throw new Error(`Employee insert failed: ${employee.name}`);

    const hasGap = employee.skipMonthAfterIndex !== undefined;
    const span = employee.reviews.length + (hasGap ? 1 : 0);
    let cursor = periods.length - span;

    employee.reviews.forEach((review, index) => {
      if (hasGap && index === (employee.skipMonthAfterIndex ?? 0) + 1) {
        cursor += 1; // skip one calendar month
      }
      const period = periods[cursor];
      cursor += 1;
      if (!period) throw new Error(`No period for ${employee.name} review ${index}`);

      // Recorded at the start of the following month, like a real cadence check-in.
      const createdAt = new Date(`${addMonths(period, 1)}-03T10:00:00.000Z`);
      reviewRows.push({
        employeeId,
        period,
        outputQuality: review.outputQuality,
        attendance: review.attendance,
        teamwork: review.teamwork,
        comment: review.comment,
        createdBy: managerId,
        createdAt,
        updatedAt: null,
      });
    });
  }

  await db.insert(reviews).values(reviewRows);

  console.log(`Inserted 1 manager + ${data.employees.length} employees, ${reviewRows.length} reviews.`);
  console.log(
    `Patterns: ${[...new Set(data.employees.map((e) => e.pattern))].join(", ")}`,
  );
  console.log("Done. Insights cache cleared.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
