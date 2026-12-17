import { describe, expect, it, vi } from "vitest";
import { runLadder } from "@/lib/ai/ladder";
import type {
  AIProvider,
  GenerateJSONInput,
  ProviderName,
} from "@/lib/ai/providers";

function fakeProvider(
  name: ProviderName,
  generateJSON: (input: GenerateJSONInput) => Promise<unknown>,
): AIProvider {
  return { name, model: `${name}-model`, generateJSON };
}

const baseArgs = {
  system: "system prompt",
  user: "user prompt",
  responseSchema: { type: "OBJECT" },
  schemaHint: '{"headline":"string"}',
};

function acceptHeadline(raw: unknown): { headline: string } {
  if (
    !raw ||
    typeof raw !== "object" ||
    typeof (raw as { headline?: unknown }).headline !== "string"
  ) {
    throw new Error("invalid output");
  }
  return raw as { headline: string };
}

describe("runLadder", () => {
  it("uses the first provider when it succeeds and never calls the second", async () => {
    const first = vi.fn(async () => ({ headline: "first" }));
    const second = vi.fn(async () => ({ headline: "second" }));

    const result = await runLadder({
      ...baseArgs,
      providers: [
        fakeProvider("gemini", first),
        fakeProvider("groq", second),
      ],
      validate: acceptHeadline,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("expected success");
    expect(result.provider).toBe("gemini");
    expect(result.value).toEqual({ headline: "first" });
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).not.toHaveBeenCalled();
  });

  it("falls over to the second provider after a timeout", async () => {
    const first = vi.fn(async () => {
      throw new Error("request timed out");
    });
    const second = vi.fn(async () => ({ headline: "groq output" }));

    const result = await runLadder({
      ...baseArgs,
      providers: [
        fakeProvider("gemini", first),
        fakeProvider("groq", second),
      ],
      validate: acceptHeadline,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("expected success");
    expect(result.provider).toBe("groq");
    expect(result.attempts).toEqual([
      { provider: "gemini", ok: false, error: "request timed out" },
      { provider: "groq", ok: true },
    ]);
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("falls over when the first provider output fails validation", async () => {
    const first = vi.fn(async () => ({ headline: 42 }));
    const second = vi.fn(async () => ({ headline: "valid" }));

    const result = await runLadder({
      ...baseArgs,
      providers: [
        fakeProvider("gemini", first),
        fakeProvider("groq", second),
      ],
      validate: acceptHeadline,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("expected success");
    expect(result.provider).toBe("groq");
    expect(result.attempts[0]).toEqual({
      provider: "gemini",
      ok: false,
      error: "invalid output",
    });
  });

  it("gives up after exactly one attempt per provider when all fail", async () => {
    const first = vi.fn(async () => {
      throw new Error("boom");
    });
    const second = vi.fn(async () => {
      throw new Error("also boom");
    });

    const result = await runLadder({
      ...baseArgs,
      providers: [
        fakeProvider("gemini", first),
        fakeProvider("groq", second),
      ],
      validate: acceptHeadline,
    });

    expect(result.ok).toBe(false);
    expect(result.attempts).toHaveLength(2);
    expect(result.attempts.map((attempt) => attempt.ok)).toEqual([
      false,
      false,
    ]);
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("accepts valid second-provider content without judging its style", async () => {
    const first = vi.fn(async () => {
      throw new Error("timeout");
    });
    // Deliberately bland wording: validation is technical, not stylistic.
    const second = vi.fn(async () => ({ headline: "ok" }));

    const result = await runLadder({
      ...baseArgs,
      providers: [
        fakeProvider("gemini", first),
        fakeProvider("groq", second),
      ],
      validate: acceptHeadline,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("expected success");
    expect(result.provider).toBe("groq");
    expect(result.value).toEqual({ headline: "ok" });
  });
});
