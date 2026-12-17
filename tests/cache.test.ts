import { describe, expect, it } from "vitest";
import {
  buildCacheKey,
  CACHED_FALLBACK_TTL_MS,
  FORCE_COOLDOWN_MS,
  isForceCoolingDown,
  isStaleComputedFallback,
  stableStringify,
} from "@/lib/ai/cache";

describe("stableStringify", () => {
  it("does not depend on object key order", () => {
    expect(stableStringify({ b: 2, a: 1 })).toBe(
      stableStringify({ a: 1, b: 2 }),
    );
  });

  it("is stable for nested objects and arrays", () => {
    const left = {
      list: [{ y: 2, x: 1 }, 3],
      meta: { z: true, a: null },
    };
    const right = {
      meta: { a: null, z: true },
      list: [{ x: 1, y: 2 }, 3],
    };
    expect(stableStringify(left)).toBe(stableStringify(right));
  });

  it("drops undefined values", () => {
    expect(stableStringify({ a: 1, b: undefined })).toBe(
      stableStringify({ a: 1 }),
    );
    expect(stableStringify({ a: 1, b: undefined })).toBe('{"a":1}');
  });
});

describe("buildCacheKey", () => {
  const facts = [{ id: "F1", text: "Latest review: 4 across the board." }];

  it("is deterministic for the same kind, version and facts", () => {
    expect(buildCacheKey("team_pulse", "v1", facts)).toBe(
      buildCacheKey("team_pulse", "v1", facts),
    );
  });

  it("changes when a fact changes", () => {
    const edited = [{ id: "F1", text: "Latest review: 3 across the board." }];
    expect(buildCacheKey("team_pulse", "v1", facts)).not.toBe(
      buildCacheKey("team_pulse", "v1", edited),
    );
  });

  it("changes when the prompt version changes", () => {
    expect(buildCacheKey("team_pulse", "v1", facts)).not.toBe(
      buildCacheKey("team_pulse", "v2", facts),
    );
  });

  it("differs between kinds", () => {
    expect(buildCacheKey("team_pulse", "v1", facts)).not.toBe(
      buildCacheKey("comment_draft", "v1", facts),
    );
  });
});

describe("fallback TTL and force cooldown", () => {
  const created = new Date("2026-12-01T00:00:00Z");
  const at = created.getTime();

  it("marks only computed entries past the TTL as stale", () => {
    expect(
      isStaleComputedFallback("computed", created, at + CACHED_FALLBACK_TTL_MS + 1),
    ).toBe(true);
    expect(isStaleComputedFallback("computed", created, at + 1000)).toBe(false);
    expect(
      isStaleComputedFallback("gemini", created, at + CACHED_FALLBACK_TTL_MS + 1),
    ).toBe(false);
  });

  it("cools forced regeneration down inside the window only", () => {
    expect(isForceCoolingDown(created, at + 1000)).toBe(true);
    expect(isForceCoolingDown(created, at + FORCE_COOLDOWN_MS)).toBe(false);
  });
});
