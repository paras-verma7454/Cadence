import { neon } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import * as schema from "./schema";

/**
 * Server-only database client. Never import this from a Client Component:
 * DATABASE_URL is a server secret and must not reach the browser.
 *
 * Uses the pooled Neon connection string when present (serverless functions
 * open many short-lived connections), falling back to DATABASE_URL.
 */
export type Database = NeonHttpDatabase<typeof schema>;

let cached: Database | undefined;

export function getDb(): Database {
  if (cached) return cached;
  const url = process.env.DATABASE_URL_POOLED || process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL is not set. Add your Neon connection string to .env (see .env.example).",
    );
  }
  cached = drizzle(neon(url), { schema });
  return cached;
}
