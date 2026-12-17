/** The provider that produced a draft or pulse, as stored and shown in the UI. */
export type AIProviderLabel = "gemini" | "groq" | "computed";

/** Normalizes a stored provider string; anything unknown reads as computed. */
export function toProviderLabel(value: string): AIProviderLabel {
  return value === "gemini" || value === "groq" || value === "computed"
    ? value
    : "computed";
}

/** Human-readable provider name for provenance lines ("AI" when unknown). */
export function providerDisplayName(provider: string | undefined): string {
  if (provider === "gemini") return "Gemini";
  if (provider === "groq") return "Groq";
  if (provider === "computed") return "Computed";
  return "AI";
}
