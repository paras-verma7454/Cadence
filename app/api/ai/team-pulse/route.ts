import { isManagerSession } from "@/lib/session";
import { getTeamPulse } from "@/lib/ai/team-pulse";
import { isFuturePeriod, isPeriodFormat } from "@/lib/period";

function errorResponse(error: unknown): Response {
  console.error(error);
  return Response.json(
    { error: "Could not build the Team Pulse." },
    { status: 500 },
  );
}

/** Validated snapshot month: asOf is absent for all-time, or the request is invalid. */
type AsOf = { ok: true; asOf?: string } | { ok: false };

function parseAsOf(value: unknown): AsOf {
  if (value === null || value === undefined || value === "") return { ok: true };
  if (typeof value !== "string") return { ok: false };
  if (!isPeriodFormat(value) || isFuturePeriod(value)) return { ok: false };
  return { ok: true, asOf: value };
}

export async function POST(request: Request): Promise<Response> {
  if (!(await isManagerSession())) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  let force = false;
  let asOf: AsOf = { ok: true };
  try {
    const body = (await request.json()) as { force?: unknown; asOf?: unknown };
    force = body?.force === true;
    asOf = parseAsOf(body?.asOf);
  } catch {
    // Empty or non-JSON body: treat as a normal (non-forced) request.
  }
  if (!asOf.ok) {
    return Response.json(
      { error: "asOf must be a past or current month (YYYY-MM)." },
      { status: 400 },
    );
  }
  try {
    return Response.json(await getTeamPulse({ force, asOfPeriod: asOf.asOf }));
  } catch (error) {
    return errorResponse(error);
  }
}
