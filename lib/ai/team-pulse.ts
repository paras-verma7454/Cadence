import { getEmployeesWithHistory } from "@/lib/db/queries";
import { buildComputedPulse } from "./fallback";
import { buildTeamAnalysis } from "./facts";
import { cachedAiInsight, type InsightResult } from "./insight";
import { buildTeamPulsePrompt } from "./prompts";
import {
  teamPulseGeminiSchema,
  teamPulseSchemaHint,
  validateTeamPulseForFacts,
  type TeamPulse,
} from "./schema";

export const TEAM_PULSE_PROMPT_VERSION = "v3";

export type TeamPulseResult = InsightResult<TeamPulse>;

export async function getTeamPulse(
  options: { force?: boolean; asOfPeriod?: string } = {},
): Promise<TeamPulseResult> {
  const analysis = buildTeamAnalysis(await getEmployeesWithHistory(), {
    asOfPeriod: options.asOfPeriod,
  });
  const { system, user } = buildTeamPulsePrompt(analysis);

  return cachedAiInsight({
    kind: "team_pulse",
    version: TEAM_PULSE_PROMPT_VERSION,
    force: options.force,
    input: {
      openPeriod: analysis.meta.openPeriod,
      asOfPeriod: analysis.meta.asOfPeriod,
      facts: analysis.facts,
    },
    prompt: { system, user },
    responseSchema: teamPulseGeminiSchema,
    schemaHint: teamPulseSchemaHint,
    validate: (raw) => validateTeamPulseForFacts(raw, analysis),
    fallback: () => buildComputedPulse(analysis),
  });
}
