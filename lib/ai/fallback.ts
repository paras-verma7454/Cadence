/**
 * Deterministic fallbacks in the exact same shapes as the AI output.
 * The UI never needs to know whether a response came from Gemini, Groq or
 * this module - only the provenance label changes.
 */
import type { TeamAnalysis } from "./facts";
import { ATTENTION_FLAGS, TEAM_FACT_IDS } from "./facts";
import type { TeamPulse } from "./schema";
import { monthLabel } from "@/lib/period";
import {
  DIMENSIONS,
  overallScore,
  round2,
  type DimensionKey,
  type ReviewRecord,
  type ScoreSet,
  type UserSummary,
} from "@/lib/types";

interface ThemeRule {
  label: string;
  keywords: string[];
  detail: string;
}

const THEME_RULES: ThemeRule[] = [
  {
    label: "Standup & ceremony attendance",
    keywords: ["standup", "stand-up", "sprint review", "ceremonies", "planning"],
    detail: "Several comments mention missed standups or ceremonies.",
  },
  {
    label: "Review turnaround",
    keywords: ["review turnaround", "prs", "pr review", "code review", "review notes"],
    detail: "Comments repeatedly touch on slow reviews or PR turnaround.",
  },
  {
    label: "Handoff clarity",
    keywords: ["handoff", "hand-off", "handover", "spec", "handoff clarity"],
    detail: "Handoffs and specs come up repeatedly as an execution bottleneck.",
  },
  {
    label: "Pairing & mentorship",
    keywords: ["pairing", "paired", "mentor", "unblocked"],
    detail: "Pairing and unblocking teammates is repeatedly called out positively.",
  },
  {
    label: "Context switching",
    keywords: ["context switching", "context-switch", "carrying a lot", "juggling", "alone"],
    detail: "Multiple people appear to be stretched across too many threads.",
  },
  {
    label: "Onboarding & ramp-up",
    keywords: ["onboarding", "ramp", "new hire", "first month"],
    detail: "Ramp-up and onboarding are still in progress for some teammates.",
  },
];

function stripRulePrefix(text: string): string {
  return text.replace(/^Rule flag:\s*/, "");
}

function buildAttention(analysis: TeamAnalysis): TeamPulse["attention"] {
  const items: TeamPulse["attention"] = [];
  const entries = [...analysis.employees].sort((a, b) => {
    const aDrop = a.stats.flags.includes("sudden_drop") ? 2 : a.stats.flags.includes("declining") ? 1 : 0;
    const bDrop = b.stats.flags.includes("sudden_drop") ? 2 : b.stats.flags.includes("declining") ? 1 : 0;
    return bDrop - aDrop;
  });

  for (const entry of entries) {
    const flags = entry.stats.flags.filter((f) => ATTENTION_FLAGS.includes(f));
    if (flags.length === 0) continue;
    const primary = flags.includes("sudden_drop") ? "sudden_drop" : flags[0];
    const evidence = [
      entry.factIds.flags[primary],
      entry.factIds.change,
      entry.factIds.latest,
    ].filter((id): id is string => Boolean(id));
    if (evidence.length === 0) continue;

    const flagFact = analysis.factsById.get(entry.factIds.flags[primary] ?? "");
    const latest = entry.stats.latest;
    const reason = `${stripRulePrefix(flagFact?.text ?? "Needs attention")}${
      latest ? ` Latest overall ${entry.stats.latestOverall?.toFixed(2)}.` : ""
    }`.slice(0, 240);

    items.push({
      employeeId: entry.employee.id,
      severity: primary === "sudden_drop" ? "high" : "medium",
      reason,
      evidence: evidence.slice(0, 5),
    });
  }
  return items.slice(0, 6);
}

function buildThemes(analysis: TeamAnalysis): TeamPulse["themes"] {
  const matches = THEME_RULES.map((rule) => {
    const employeeIds = new Set<string>();
    const evidence = new Set<string>();
    for (const entry of analysis.employees) {
      for (const comment of entry.factIds.comments) {
        const fact = analysis.factsById.get(comment.factId);
        if (!fact) continue;
        const text = fact.text.toLowerCase();
        if (rule.keywords.some((keyword) => text.includes(keyword))) {
          employeeIds.add(entry.employee.id);
          if (evidence.size < 8) evidence.add(comment.factId);
        }
      }
    }
    return { rule, employeeIds: [...employeeIds], evidence: [...evidence] };
  })
    .filter((match) => match.employeeIds.length >= 2 && match.evidence.length >= 2)
    .sort((a, b) => b.employeeIds.length - a.employeeIds.length)
    .slice(0, 5);

  return matches.map((match) => ({
    label: match.rule.label,
    detail: `${match.rule.detail} Mentioned for ${match.employeeIds.length} employees.`,
    employeeIds: match.employeeIds,
    evidence: match.evidence,
  }));
}

function buildTalkingPoints(analysis: TeamAnalysis): TeamPulse["talkingPoints"] {
  const points: TeamPulse["talkingPoints"] = [];
  const push = (
    employeeId: string | null,
    text: string,
    evidence: (string | undefined)[],
  ) => {
    const ids = evidence.filter((id): id is string => Boolean(id)).slice(0, 4);
    if (ids.length === 0) return;
    points.push({ employeeId, text: text.slice(0, 240), evidence: ids });
  };

  const attention = analysis.employees.find(
    (e) =>
      (e.stats.flags.includes("sudden_drop") || e.stats.flags.includes("declining")) &&
      e.stats.latest,
  );
  if (attention?.stats.latest && attention.stats.previous) {
    push(
      attention.employee.id,
      `What changed for ${attention.employee.name} between ${monthLabel(attention.stats.previous.period)} and ${monthLabel(attention.stats.latest.period)}, and what support would actually help?`,
      [attention.factIds.flags.sudden_drop ?? attention.factIds.flags.declining, attention.factIds.change],
    );
  }

  const improving = analysis.employees.find((e) => e.stats.flags.includes("improving"));
  if (improving) {
    push(
      improving.employee.id,
      `${improving.employee.name} is trending up - what helped, and how do we keep it going?`,
      [improving.factIds.trend ?? improving.factIds.change, improving.factIds.flags.improving],
    );
  }

  const top = analysis.employees.find((e) => e.stats.flags.includes("top_performer"));
  if (top) {
    push(
      top.employee.id,
      `${top.employee.name} is performing at the top of the team - what do they want next?`,
      [top.factIds.flags.top_performer, top.factIds.latest],
    );
  }

  const newJoiner = analysis.employees.find(
    (e) => e.stats.flags.includes("new_joiner") && e.stats.latest,
  );
  if (newJoiner) {
    push(
      newJoiner.employee.id,
      `How is ${newJoiner.employee.name}'s ramp-up going, and where do they still need a guide?`,
      [newJoiner.factIds.flags.new_joiner, newJoiner.factIds.latest],
    );
  }

  const teamFact = analysis.teamFacts.find(
    (f) => f.id === TEAM_FACT_IDS.openMonth,
  );
  if (teamFact) {
    const asOf = analysis.meta.asOfPeriod;
    push(
      null,
      asOf
        ? `In the ${monthLabel(asOf)} snapshot we have ${analysis.meta.reviewCount} reviews across ${analysis.meta.rosterSize} people - who is hardest to schedule, and why?`
        : `We're ${analysis.meta.reviewedThisMonth} of ${analysis.meta.rosterSize} reviews into ${monthLabel(analysis.meta.openPeriod)} - who is hardest to schedule, and why?`,
      [teamFact.id],
    );
  }

  // Guarantee the schema minimum with team-level evidence.
  const overviewFact = analysis.teamFacts.find(
    (f) => f.id === TEAM_FACT_IDS.overview,
  );
  while (points.length < 3 && overviewFact) {
    push(
      null,
      "Which recurring blocker would the team most want removed this month?",
      [overviewFact.id],
    );
    if (points.length < 3) {
      push(null, "Where does the team need clearer priorities from me?", [
        overviewFact.id,
      ]);
    }
  }

  return points.slice(0, 5);
}

/** Same TeamPulse shape as the AI, computed from the facts alone. */
export function buildComputedPulse(analysis: TeamAnalysis): TeamPulse {
  const attention = buildAttention(analysis);
  const themes = buildThemes(analysis);
  const talkingPoints = buildTalkingPoints(analysis);

  const withReviews = analysis.employees.filter((e) => e.stats.latest);
  const teamAverage =
    withReviews.length > 0
      ? round2(
          withReviews.reduce((sum, e) => sum + (e.stats.latestOverall ?? 0), 0) /
            withReviews.length,
        )
      : 0;
  const attentionCount = analysis.employees.filter((e) =>
    e.stats.flags.some((f) => ATTENTION_FLAGS.includes(f)),
  ).length;
  const improvingCount = analysis.employees.filter((e) =>
    e.stats.flags.includes("improving"),
  ).length;
  const topCount = analysis.employees.filter((e) =>
    e.stats.flags.includes("top_performer"),
  ).length;

  const headline =
    `${attentionCount} need${attentionCount === 1 ? "s" : ""} attention, ${improvingCount} improving · team average ${teamAverage.toFixed(2)}`
      .slice(0, 160);

  const window =
    analysis.meta.earliestPeriod && analysis.meta.latestPeriod
      ? `${monthLabel(analysis.meta.earliestPeriod)}–${monthLabel(analysis.meta.latestPeriod)}`
      : "no recorded history";

  const summary =
    `Across ${analysis.meta.reviewCount} reviews (${window}), the team averages ${teamAverage.toFixed(2)} on the latest check-in. ` +
    `${attentionCount} employee${attentionCount === 1 ? "" : "s"} show a sudden drop or sustained decline, ${improvingCount} are improving and ${topCount} ${topCount === 1 ? "is a consistent top performer" : "are consistent top performers"}. ` +
    `This summary was computed from the scores because the AI provider was unavailable.`
      .slice(0, 900);

  return { headline, summary, attention, themes, talkingPoints };
}

export interface ComputedDraftInput {
  employee: UserSummary;
  scores: ScoreSet;
  recentReviews: ReviewRecord[];
}

const FOCUS_SUGGESTIONS: Record<DimensionKey, string> = {
  outputQuality:
    "breaking larger pieces into smaller, reviewable chunks so quality stays visible early",
  attendance:
    "flagging time off and conflicts early so the team isn't surprised by gaps",
  teamwork:
    "pairing on one shared task and sharing context in the channel rather than in isolation",
};

const STRENGTH_FRAMING: Record<DimensionKey, string> = {
  outputQuality: "the quality and completeness of what you shipped",
  attendance: "your reliability and presence in the team's rhythm",
  teamwork: "how you show up for your teammates",
};

function strongestWeakest(scores: ScoreSet): {
  strongest: DimensionKey;
  weakest: DimensionKey;
} {
  const keys = DIMENSIONS.map((d) => d.key);
  let strongest = keys[0];
  let weakest = keys[0];
  for (const key of keys) {
    if (scores[key] > scores[strongest]) strongest = key;
    if (scores[key] < scores[weakest]) weakest = key;
  }
  return { strongest, weakest };
}

/** Template-based comment, same limits as the AI draft. */
export function buildComputedDraft(input: ComputedDraftInput): {
  comment: string;
} {
  const { scores } = input;
  const { strongest, weakest } = strongestWeakest(scores);
  const strongestLabel = DIMENSIONS.find((d) => d.key === strongest)!.label;
  const weakestLabel = DIMENSIONS.find((d) => d.key === weakest)!.label;

  const previous = input.recentReviews[input.recentReviews.length - 1];
  let trendSentence = "";
  if (previous) {
    const prevOverall = overallScore(previous);
    const nowOverall = overallScore(scores);
    const diff = round2(nowOverall - prevOverall);
    if (diff >= 0.5) {
      trendSentence = ` Compared with ${monthLabel(previous.period)}, the trend is clearly up - keep it going.`;
    } else if (diff <= -0.5) {
      trendSentence = ` Compared with ${monthLabel(previous.period)}, this is a step back, so I'd like us to talk about what changed.`;
    } else {
      trendSentence = ` This is roughly level with ${monthLabel(previous.period)}.`;
    }
  } else {
    trendSentence = " The picture is still forming, so we'll calibrate again next month.";
  }

  let comment: string;
  if (strongest === weakest) {
    comment =
      `This month your scores were even across the board, with ${strongestLabel.toLowerCase()} at ${scores[strongest]} of 5 standing out as ${STRENGTH_FRAMING[strongest]}.` +
      ` The area I'd like you to focus on next is keeping that consistency while taking on one harder piece of work.` +
      trendSentence;
  } else {
    comment =
      `This month ${STRENGTH_FRAMING[strongest]} stood out (${strongestLabel} ${scores[strongest]} of 5), and it clearly shows in the work you've been handing off.` +
      ` The area I'd like you to focus on is ${weakestLabel.toLowerCase()} (${scores[weakest]} of 5) - try ${FOCUS_SUGGESTIONS[weakest]}.` +
      trendSentence;
  }

  const words = comment.split(/\s+/).filter(Boolean);
  if (words.length > 120) {
    comment = words.slice(0, 120).join(" ") + ".";
  }
  return { comment };
}
