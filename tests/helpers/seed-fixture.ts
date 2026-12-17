import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { addMonths } from "@/lib/period";

/**
 * Shared pieces for tests that replay scripts/seed-data.json through the same
 * period assignment as scripts/seed.ts.
 */

export interface SeedReview {
  outputQuality: number;
  attendance: number;
  teamwork: number;
  comment: string;
}

export interface SeedEmployee {
  name: string;
  title: string;
  pattern: string;
  skipMonthAfterIndex?: number;
  reviews: SeedReview[];
}

export interface SeedData {
  manager: { name: string; title: string };
  employees: SeedEmployee[];
}

/** Anchor month the seed invariants are written against. */
export const SEED_LAST_PERIOD = "2026-11";

export function loadSeedData(): SeedData {
  const file = fileURLToPath(
    new URL("../../scripts/seed-data.json", import.meta.url),
  );
  return JSON.parse(fs.readFileSync(file, "utf8")) as SeedData;
}

/** The history window scripts/seed.ts builds, ending at lastPeriod. */
export function seedPeriods(data: SeedData, lastPeriod: string): string[] {
  const maxReviews = Math.max(...data.employees.map((e) => e.reviews.length));
  const anyGap = data.employees.some(
    (e) => e.skipMonthAfterIndex !== undefined,
  );
  const totalMonths = maxReviews + (anyGap ? 1 : 0);
  const periods: string[] = [];
  for (let i = 0; i < totalMonths; i++) {
    periods.push(addMonths(lastPeriod, i - (totalMonths - 1)));
  }
  return periods;
}

/** One period per review, mirroring the cursor logic in scripts/seed.ts. */
export function reviewPeriodsFor(
  employee: SeedEmployee,
  periods: string[],
): string[] {
  const hasGap = employee.skipMonthAfterIndex !== undefined;
  const span = employee.reviews.length + (hasGap ? 1 : 0);
  let cursor = periods.length - span;

  return employee.reviews.map((_review, index) => {
    if (hasGap && index === (employee.skipMonthAfterIndex ?? 0) + 1) {
      cursor += 1; // skip one calendar month
    }
    const period = periods[cursor];
    cursor += 1;
    if (!period) throw new Error(`No period for ${employee.name} review ${index}`);
    return period;
  });
}
