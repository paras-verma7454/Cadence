import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every route is session-driven (cookies), so classic dynamic rendering is
  // simpler than prerendered shells gated behind Suspense boundaries.
  cacheComponents: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
