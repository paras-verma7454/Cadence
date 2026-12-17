import { describe, expect, it } from "vitest";
import { buildProviderOrder } from "@/lib/ai/providers";

const KEYS = { GEMINI_API_KEY: "gemini-key", GROQ_API_KEY: "groq-key" };

describe("buildProviderOrder", () => {
  it("puts Gemini first by default", () => {
    expect(buildProviderOrder(KEYS).map((provider) => provider.name)).toEqual([
      "gemini",
      "groq",
    ]);
  });

  it("swaps the order with AI_PROVIDER=groq", () => {
    expect(
      buildProviderOrder({ ...KEYS, AI_PROVIDER: "groq" }).map(
        (provider) => provider.name,
      ),
    ).toEqual(["groq", "gemini"]);
  });

  it("skips providers without a key", () => {
    expect(
      buildProviderOrder({ GEMINI_API_KEY: "g" }).map(
        (provider) => provider.name,
      ),
    ).toEqual(["gemini"]);
    expect(buildProviderOrder({})).toEqual([]);
  });

  it("returns nothing when the AI kill switch is off", () => {
    expect(buildProviderOrder({ ...KEYS, AI_ENABLED: "false" })).toEqual([]);
  });
});
