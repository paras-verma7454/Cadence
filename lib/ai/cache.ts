import { createHash } from "node:crypto";

/** Deterministic JSON: object keys sorted, so equivalent inputs hash equally. */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value) ?? "null";
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(",")}]`;
  }
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries
    .map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`)
    .join(",")}}`;
}

/**
 * Cached computed fallbacks expire quickly: a transient provider outage
 * should heal on the next load instead of serving the fallback until the
 * month rolls over or the user manually regenerates.
 */
export const CACHED_FALLBACK_TTL_MS = 10 * 60 * 1000;

/** True only for a computed fallback that is older than the TTL. */
export function isStaleComputedFallback(
  provider: string,
  createdAt: Date,
  now: number = Date.now(),
): boolean {
  return (
    provider === "computed" &&
    now - createdAt.getTime() > CACHED_FALLBACK_TTL_MS
  );
}

/**
 * Forced regeneration is honoured at most once per window, so a click-happy
 * client cannot hammer both free tiers. Stored rows make this hold across
 * serverless instances without new state.
 */
export const FORCE_COOLDOWN_MS = 30 * 1000;

export function isForceCoolingDown(
  createdAt: Date,
  now: number = Date.now(),
): boolean {
  return now - createdAt.getTime() < FORCE_COOLDOWN_MS;
}

/**
 * Cache key = content hash of (kind, prompt version, input facts).
 * Any new or edited review changes the facts, so the cache invalidates by
 * construction - only computed fallbacks need the TTL above.
 */
export function buildCacheKey(
  kind: "team_pulse" | "comment_draft",
  version: string,
  input: unknown,
): string {
  const digest = createHash("sha256")
    .update(stableStringify({ kind, version, input }))
    .digest("hex");
  return `${kind}:${version}:${digest}`;
}
