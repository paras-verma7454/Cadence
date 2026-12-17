export type ProviderName = "gemini" | "groq";

export interface GenerateJSONInput {
  system: string;
  user: string;
  /** Provider-native structured-output schema (Gemini responseSchema). */
  responseSchema: Record<string, unknown>;
  /** Compact JSON shape hint for json_object-mode providers (Groq). */
  schemaHint: string;
  timeoutMs?: number;
}

export interface AIProvider {
  name: ProviderName;
  model: string;
  generateJSON(input: GenerateJSONInput): Promise<unknown>;
}

export const DEFAULT_TIMEOUT_MS = 8000;
export const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";
export const DEFAULT_GROQ_MODEL = "openai/gpt-oss-120b";

function describeError(error: unknown): string {
  if (error instanceof Error) {
    if (error.name === "TimeoutError" || error.name === "AbortError") {
      return "request timed out";
    }
    return error.message;
  }
  return String(error);
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
  } catch (error) {
    throw new Error(describeError(error));
  }
}

async function readSnippet(res: Response): Promise<string> {
  try {
    const text = await res.text();
    return text.replace(/\s+/g, " ").trim().slice(0, 200);
  } catch {
    return "";
  }
}

export function createGeminiProvider(opts: {
  apiKey?: string;
  model?: string;
} = {}): AIProvider {
  const model = opts.model || DEFAULT_GEMINI_MODEL;
  return {
    name: "gemini",
    model,
    async generateJSON(input) {
      const apiKey = opts.apiKey ?? process.env.GEMINI_API_KEY;
      if (!apiKey) throw new Error("GEMINI_API_KEY is not configured");

      const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
      const res = await fetchWithTimeout(
        url,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: input.system }] },
            contents: [{ role: "user", parts: [{ text: input.user }] }],
            generationConfig: {
              temperature: 0.2,
              maxOutputTokens: 1500,
              responseMimeType: "application/json",
              responseSchema: input.responseSchema,
            },
          }),
        },
        input.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      );

      if (!res.ok) {
        const snippet = await readSnippet(res);
        throw new Error(`Gemini HTTP ${res.status}${snippet ? `: ${snippet}` : ""}`);
      }

      const data = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] } }[];
        promptFeedback?: { blockReason?: string };
      };
      if (data.promptFeedback?.blockReason) {
        throw new Error(`Gemini blocked the prompt: ${data.promptFeedback.blockReason}`);
      }
      const text =
        data.candidates?.[0]?.content?.parts
          ?.map((part) => part.text ?? "")
          .join("") ?? "";
      if (!text.trim()) throw new Error("Gemini returned an empty response");
      try {
        return JSON.parse(text);
      } catch {
        throw new Error("Gemini returned invalid JSON");
      }
    },
  };
}

export function createGroqProvider(opts: {
  apiKey?: string;
  model?: string;
} = {}): AIProvider {
  const model = opts.model || DEFAULT_GROQ_MODEL;
  return {
    name: "groq",
    model,
    async generateJSON(input) {
      const apiKey = opts.apiKey ?? process.env.GROQ_API_KEY;
      if (!apiKey) throw new Error("GROQ_API_KEY is not configured");

      const res = await fetchWithTimeout(
        "https://api.groq.com/openai/v1/chat/completions",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model,
            temperature: 0.2,
            max_tokens: 1200,
            // Reasoning models spend output budget thinking; keep it low so
            // the JSON answer always fits.
            ...(/gpt-oss|qwen3|deepseek|kimi/i.test(model)
              ? { reasoning_effort: "low" }
              : {}),
            response_format: { type: "json_object" },
            messages: [
              {
                role: "system",
                content: `${input.system}\n\nReturn only a JSON object matching this shape (exact keys, no markdown). The first character of your reply must be "{":\n${input.schemaHint}`,
              },
              { role: "user", content: input.user },
            ],
          }),
        },
        input.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      );

      if (!res.ok) {
        const snippet = await readSnippet(res);
        throw new Error(`Groq HTTP ${res.status}${snippet ? `: ${snippet}` : ""}`);
      }

      const data = (await res.json()) as {
        choices?: { message?: { content?: string | null } }[];
      };
      const text = data.choices?.[0]?.message?.content ?? "";
      if (!text.trim()) throw new Error("Groq returned an empty response");
      try {
        return JSON.parse(text);
      } catch {
        throw new Error("Groq returned invalid JSON");
      }
    },
  };
}

/**
 * Gemini primary → Groq fallback. `AI_PROVIDER=groq` swaps the order (so a
 * demo can be moved to Groq by env var) while keeping the same two-rung
 * ladder. Providers without a configured key are skipped entirely; if none
 * are left the ladder falls straight through to the computed summary.
 */
export function buildProviderOrder(
  env: Record<string, string | undefined> = process.env,
): AIProvider[] {
  // Kill switch: one env var turns every external AI call into the computed path.
  if (env.AI_ENABLED === "false") return [];
  const primary: ProviderName = env.AI_PROVIDER === "groq" ? "groq" : "gemini";
  const gemini = createGeminiProvider({
    apiKey: env.GEMINI_API_KEY,
    model: env.AI_MODEL || DEFAULT_GEMINI_MODEL,
  });
  const groq = createGroqProvider({
    apiKey: env.GROQ_API_KEY,
    model: env.GROQ_MODEL || DEFAULT_GROQ_MODEL,
  });
  const ordered = primary === "groq" ? [groq, gemini] : [gemini, groq];
  const hasKey: Record<ProviderName, boolean> = {
    gemini: Boolean(env.GEMINI_API_KEY),
    groq: Boolean(env.GROQ_API_KEY),
  };
  return ordered.filter((provider) => hasKey[provider.name]);
}
