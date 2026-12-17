import { describe, expect, it } from "vitest";
import { redactPII, sanitizeUntrustedText } from "@/lib/ai/text";

describe("sanitizeUntrustedText", () => {
  it("strips zero-width and control characters", () => {
    expect(
      sanitizeUntrustedText("Great\u200B work\u0000 this\u0007 month"),
    ).toBe("Great work this month");
  });

  it("collapses whitespace and trims", () => {
    expect(sanitizeUntrustedText("  a \n\t b  ")).toBe("a b");
  });

  it("keeps ordinary punctuation and unicode letters", () => {
    expect(sanitizeUntrustedText("Sofia's hand-off: 4/5 - solid.")).toBe(
      "Sofia's hand-off: 4/5 - solid.",
    );
  });
});

describe("redactPII", () => {
  it("redacts email addresses", () => {
    expect(redactPII("ping me at jane.doe@example.com")).toBe(
      "ping me at [email]",
    );
  });

  it("redacts phone-like digit runs", () => {
    expect(redactPII("call +91 98765 43210")).toBe("call [phone]");
    expect(redactPII("account 123456789012")).toBe("account [phone]");
  });

  it("leaves dates and scores alone", () => {
    expect(redactPII("2026-11-03 overall 4.33")).toBe(
      "2026-11-03 overall 4.33",
    );
  });
});
