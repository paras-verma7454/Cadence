import "dotenv/config";
import { defineConfig } from "drizzle-kit";

// Migrations run against the DIRECT (non-pooled) Neon connection; the app
// itself queries through the pooled connection. See README quickstart.
export default defineConfig({
  dialect: "postgresql",
  schema: "./lib/db/schema.ts",
  out: "./drizzle",
  dbCredentials: {
    url: process.env.DATABASE_URL!,
  },
  strict: true,
  verbose: true,
});
