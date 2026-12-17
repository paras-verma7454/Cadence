/**
 * Manual AI eval: runs the SAME team facts through each configured provider
 * and prints the digests side by side, so prompt changes can be judged on
 * real output instead of vibes. Not part of CI.
 *
 *   npm run eval:ai
 */
import "dotenv/config";
import { getEmployeesWithHistory } from "../lib/db/queries";
import { buildTeamAnalysis } from "../lib/ai/facts";
import { buildComputedPulse } from "../lib/ai/fallback";
import { buildTeamPulsePrompt } from "../lib/ai/prompts";
import {
  teamPulseGeminiSchema,
  teamPulseSchemaHint,
  validateTeamPulseForFacts,
  type TeamPulse,
} from "../lib/ai/schema";
import {
  createGeminiProvider,
  createGroqProvider,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_GROQ_MODEL,
  type AIProvider,
} from "../lib/ai/providers";

interface RunResult {
  label: string;
  ms: number;
  ok: boolean;
  detail: string;
  pulse?: TeamPulse;
}

function summarize(pulse: TeamPulse): string {
  return [
    `headline: ${pulse.headline}`,
    `attention: ${pulse.attention.length} (${pulse.attention.map((a) => a.severity).join(", ")})`,
    `themes: ${pulse.themes.length} (${pulse.themes.map((t) => t.label).join(" | ")})`,
    `talking points: ${pulse.talkingPoints.length}`,
    `summary: ${pulse.summary.slice(0, 220)}${pulse.summary.length > 220 ? "…" : ""}`,
  ].join("\n  ");
}

async function runProvider(
  label: string,
  provider: AIProvider,
  prompt: { system: string; user: string },
  validate: (raw: unknown) => TeamPulse,
): Promise<RunResult> {
  const started = Date.now();
  try {
    const raw = await provider.generateJSON({
      system: prompt.system,
      user: prompt.user,
      responseSchema: teamPulseGeminiSchema,
      schemaHint: teamPulseSchemaHint,
      timeoutMs: 20000,
    });
    const pulse = validate(raw);
    return {
      label,
      ms: Date.now() - started,
      ok: true,
      detail: summarize(pulse),
      pulse,
    };
  } catch (error) {
    return {
      label,
      ms: Date.now() - started,
      ok: false,
      detail: error instanceof Error ? error.message : String(error),
    };
  }
}

async function main() {
  const employees = await getEmployeesWithHistory();
  const analysis = buildTeamAnalysis(employees);
  const prompt = buildTeamPulsePrompt(analysis);
  const validate = (raw: unknown) => validateTeamPulseForFacts(raw, analysis);

  console.log(
    `Eval on ${analysis.meta.rosterSize} employees · ${analysis.meta.reviewCount} reviews · ${analysis.facts.length} facts\n`,
  );

  const runs: Promise<RunResult>[] = [];

  if (process.env.GEMINI_API_KEY) {
    runs.push(
      runProvider(
        `gemini (${process.env.AI_MODEL || DEFAULT_GEMINI_MODEL})`,
        createGeminiProvider({ model: process.env.AI_MODEL }),
        prompt,
        validate,
      ),
    );
  } else {
    console.log("- gemini skipped: GEMINI_API_KEY is empty");
  }

  if (process.env.GROQ_API_KEY) {
    runs.push(
      runProvider(
        `groq (${process.env.GROQ_MODEL || DEFAULT_GROQ_MODEL})`,
        createGroqProvider({ model: process.env.GROQ_MODEL }),
        prompt,
        validate,
      ),
    );
  } else {
    console.log("- groq skipped: GROQ_API_KEY is empty");
  }

  console.log("\n=== computed baseline (deterministic) ===");
  console.log(summarize(buildComputedPulse(analysis)));

  const results = await Promise.all(runs);
  for (const result of results) {
    console.log(`\n=== ${result.label} · ${result.ms} ms · ${result.ok ? "valid" : "FAILED"} ===`);
    console.log(`  ${result.detail}`);
  }

  if (results.filter((r) => r.ok).length >= 2) {
    console.log("\n=== differences ===");
    const [a, b] = results.filter((r) => r.ok);
    if (a.pulse && b.pulse) {
      console.log(`attention ${a.label}: ${a.pulse.attention.length} vs ${b.label}: ${b.pulse.attention.length}`);
      console.log(`themes    ${a.label}: ${a.pulse.themes.length} vs ${b.label}: ${b.pulse.themes.length}`);
      console.log(`headline  ${a.label}: ${a.pulse.headline}`);
      console.log(`headline  ${b.label}: ${b.pulse.headline}`);
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
