import type { AIProvider, ProviderName } from "./providers";

export interface LadderAttempt {
  provider: ProviderName;
  ok: boolean;
  error?: string;
}

export type LadderResult<T> =
  | {
      ok: true;
      value: T;
      provider: ProviderName;
      model: string;
      attempts: LadderAttempt[];
    }
  | { ok: false; attempts: LadderAttempt[] };

export interface RunLadderArgs<T> {
  providers: AIProvider[];
  system: string;
  user: string;
  responseSchema: Record<string, unknown>;
  schemaHint: string;
  /** Throws when the provider's output is technically unusable. */
  validate: (raw: unknown) => T;
  timeoutMs?: number;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** One-line summary of a failed ladder, e.g. "gemini: timeout · groq: failed". */
export function formatAttempts(attempts: LadderAttempt[]): string {
  return attempts
    .map((attempt) => `${attempt.provider}: ${attempt.error ?? "failed"}`)
    .join(" · ");
}

/**
 * Degradation ladder: one attempt per provider, in order. Fails over ONLY on
 * technical failure — timeout, HTTP error, missing key, invalid JSON, or
 * output that fails schema/evidence validation. Never because the content
 * "looks weak". No retries, so a single request can never hammer both free
 * tiers repeatedly.
 */
export async function runLadder<T>(
  args: RunLadderArgs<T>,
): Promise<LadderResult<T>> {
  const attempts: LadderAttempt[] = [];

  for (const provider of args.providers) {
    try {
      const raw = await provider.generateJSON({
        system: args.system,
        user: args.user,
        responseSchema: args.responseSchema,
        schemaHint: args.schemaHint,
        timeoutMs: args.timeoutMs,
      });
      const value = args.validate(raw);
      attempts.push({ provider: provider.name, ok: true });
      return {
        ok: true,
        value,
        provider: provider.name,
        model: provider.model,
        attempts,
      };
    } catch (error) {
      attempts.push({
        provider: provider.name,
        ok: false,
        error: messageOf(error).slice(0, 240),
      });
    }
  }

  return { ok: false, attempts };
}
