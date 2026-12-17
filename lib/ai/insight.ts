/**
 * One deep engine behind both AI features. A feature module supplies only its
 * input facts, prompt, schema, validator and deterministic fallback; this
 * module owns everything else: cache-key derivation, cache lookup (including
 * the computed-fallback TTL), the provider ladder, persistence and provenance.
 */
import { getInsightByKey, saveInsight } from "@/lib/db/queries";
import {
  toProviderLabel,
  type AIProviderLabel,
} from "@/lib/provider-label";
import { buildCacheKey, isStaleComputedFallback } from "./cache";
import { formatAttempts, runLadder } from "./ladder";
import { buildProviderOrder } from "./providers";

export interface InsightSpec<T> {
  kind: "team_pulse" | "comment_draft";
  /** Bump when the prompt or validation rules change so old entries miss. */
  version: string;
  /** Everything the output depends on; hashed into the cache key. */
  input: unknown;
  prompt: { system: string; user: string };
  /** Provider-native structured-output schema (Gemini responseSchema). */
  responseSchema: Record<string, unknown>;
  /** Compact JSON shape hint for json_object-mode providers (Groq). */
  schemaHint: string;
  /** Throws when a provider's output - or a cached payload - is unusable. */
  validate: (raw: unknown) => T;
  /** Deterministic same-shape output used when every provider fails. */
  fallback: () => T;
  /** Bypass the cache once (the UI's "regenerate" action). */
  force?: boolean;
}

export interface InsightResult<T> {
  value: T;
  provider: AIProviderLabel;
  model: string | null;
  generatedAt: string;
  cached: boolean;
  /** Present only when the ladder fell through to the deterministic fallback. */
  fallbackReason?: string;
}

export async function cachedAiInsight<T>(
  spec: InsightSpec<T>,
): Promise<InsightResult<T>> {
  const cacheKey = buildCacheKey(spec.kind, spec.version, spec.input);

  if (!spec.force) {
    const cached = await getInsightByKey(cacheKey);
    if (cached && !isStaleComputedFallback(cached.provider, cached.createdAt)) {
      try {
        return {
          value: spec.validate(cached.payload),
          provider: toProviderLabel(cached.provider),
          model: cached.model,
          generatedAt: cached.createdAt.toISOString(),
          cached: true,
        };
      } catch {
        // The cached payload no longer satisfies the current rules: regenerate.
      }
    }
  }

  const ladder = await runLadder({
    providers: buildProviderOrder(),
    system: spec.prompt.system,
    user: spec.prompt.user,
    responseSchema: spec.responseSchema,
    schemaHint: spec.schemaHint,
    validate: spec.validate,
  });

  const value = ladder.ok ? ladder.value : spec.fallback();
  const saved = await saveInsight({
    kind: spec.kind,
    cacheKey,
    payload: value,
    provider: ladder.ok ? ladder.provider : "computed",
    model: ladder.ok ? ladder.model : null,
  });

  return {
    value,
    provider: ladder.ok ? ladder.provider : "computed",
    model: ladder.ok ? ladder.model : null,
    generatedAt: saved.createdAt.toISOString(),
    cached: false,
    ...(ladder.ok ? {} : { fallbackReason: formatAttempts(ladder.attempts) }),
  };
}
