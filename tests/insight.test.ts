import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/db/queries", () => ({
  getInsightByKey: vi.fn(),
  saveInsight: vi.fn(),
}));

import { getInsightByKey, saveInsight } from "@/lib/db/queries";
import { CACHED_FALLBACK_TTL_MS, FORCE_COOLDOWN_MS } from "@/lib/ai/cache";
import {
  cachedAiInsight,
  type InsightSpec,
} from "@/lib/ai/insight";
import type { InsightRow } from "@/lib/db/schema";

interface Payload {
  comment: string;
}

const mockedGet = vi.mocked(getInsightByKey);
const mockedSave = vi.mocked(saveInsight);

function makeSpec(
  overrides: Partial<InsightSpec<Payload>> = {},
): InsightSpec<Payload> {
  return {
    kind: "comment_draft",
    version: "v-test",
    input: { employee: "e1" },
    prompt: { system: "system", user: "user" },
    responseSchema: { type: "OBJECT" },
    schemaHint: "{}",
    validate: (raw) => {
      const parsed = raw as { comment?: unknown };
      if (typeof parsed?.comment !== "string") throw new Error("invalid");
      return { comment: parsed.comment };
    },
    fallback: () => ({ comment: "computed fallback" }),
    ...overrides,
  };
}

function insightRow(overrides: Partial<InsightRow> = {}): InsightRow {
  return {
    id: "insight-1",
    kind: "comment_draft",
    cacheKey: "cache-key",
    payload: { comment: "cached" },
    provider: "gemini",
    model: "gemini-2.5-flash",
    createdAt: new Date("2026-12-15T00:00:00Z"),
    ...overrides,
  };
}

const PROVIDER_KEYS = [
  "GEMINI_API_KEY",
  "GROQ_API_KEY",
  "AI_PROVIDER",
  "AI_ENABLED",
] as const;
let originalEnv: Record<string, string | undefined>;
let infoSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  originalEnv = Object.fromEntries(
    PROVIDER_KEYS.map((key) => [key, process.env[key]]),
  );
  // No providers configured: the ladder falls straight through to the fallback.
  for (const key of PROVIDER_KEYS) delete process.env[key];
  infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
  mockedGet.mockReset();
  mockedGet.mockResolvedValue(null);
  mockedSave.mockReset();
  mockedSave.mockImplementation(async (args) =>
    insightRow({
      kind: args.kind,
      cacheKey: args.cacheKey,
      payload: args.payload,
      provider: args.provider,
      model: args.model,
    }),
  );
});

afterEach(() => {
  infoSpy.mockRestore();
  for (const key of PROVIDER_KEYS) {
    if (originalEnv[key] === undefined) delete process.env[key];
    else process.env[key] = originalEnv[key];
  }
});

describe("cachedAiInsight", () => {
  it("returns a valid cached payload without running the ladder or saving", async () => {
    mockedGet.mockResolvedValue(insightRow());

    const result = await cachedAiInsight(makeSpec());

    expect(result).toMatchObject({
      value: { comment: "cached" },
      provider: "gemini",
      model: "gemini-2.5-flash",
      cached: true,
    });
    expect(mockedSave).not.toHaveBeenCalled();
  });

  it("serves a computed fallback that is still inside the TTL", async () => {
    mockedGet.mockResolvedValue(
      insightRow({
        provider: "computed",
        model: null,
        payload: { comment: "old computed" },
        createdAt: new Date(Date.now() - 1000),
      }),
    );

    const result = await cachedAiInsight(makeSpec());

    expect(result.cached).toBe(true);
    expect(result.value).toEqual({ comment: "old computed" });
    expect(mockedSave).not.toHaveBeenCalled();
  });

  it("ignores a computed fallback older than the TTL and regenerates", async () => {
    mockedGet.mockResolvedValue(
      insightRow({
        provider: "computed",
        model: null,
        payload: { comment: "stale computed" },
        createdAt: new Date(Date.now() - CACHED_FALLBACK_TTL_MS - 1000),
      }),
    );

    const result = await cachedAiInsight(makeSpec());

    expect(result.cached).toBe(false);
    expect(result.provider).toBe("computed");
    expect(result.value).toEqual({ comment: "computed fallback" });
    expect(mockedSave).toHaveBeenCalledTimes(1);
    expect(mockedSave.mock.calls[0][0]).toMatchObject({ provider: "computed" });
  });

  it("regenerates when the cached payload no longer validates", async () => {
    mockedGet.mockResolvedValue(insightRow({ payload: { comment: 42 } }));

    const result = await cachedAiInsight(makeSpec());

    expect(result.cached).toBe(false);
    expect(result.value).toEqual({ comment: "computed fallback" });
  });

  it("regenerates when forced and the cooldown has passed", async () => {
    mockedGet.mockResolvedValue(
      insightRow({
        createdAt: new Date(Date.now() - FORCE_COOLDOWN_MS - 1000),
      }),
    );

    const result = await cachedAiInsight(makeSpec({ force: true }));

    expect(result.cached).toBe(false);
    expect(result.value).toEqual({ comment: "computed fallback" });
    expect(mockedSave).toHaveBeenCalledTimes(1);
  });

  it("honours the cooldown when forced on a fresh cache", async () => {
    mockedGet.mockResolvedValue(
      insightRow({ createdAt: new Date(Date.now() - 1000) }),
    );

    const result = await cachedAiInsight(makeSpec({ force: true }));

    expect(result.cached).toBe(true);
    expect(result.value).toEqual({ comment: "cached" });
    expect(mockedSave).not.toHaveBeenCalled();
  });

  it("logs one structured audit line per call", async () => {
    mockedGet.mockResolvedValue(insightRow());

    await cachedAiInsight(makeSpec());

    expect(infoSpy).toHaveBeenCalledTimes(1);
    const line = JSON.parse(String(infoSpy.mock.calls[0][0])) as {
      event: string;
      kind: string;
      cached: boolean;
    };
    expect(line).toMatchObject({
      event: "ai_insight",
      kind: "comment_draft",
      cached: true,
    });
  });
});
