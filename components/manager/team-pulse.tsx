import Link from "next/link";
import { Sparkles } from "lucide-react";
import { cn } from "cn";
import { Badge } from "@/components/ui/badge";
import { EvidenceChip } from "@/components/manager/evidence-chip";
import { RegeneratePulse } from "@/components/manager/regenerate-pulse";
import { buildTeamAnalysis } from "@/lib/ai/facts";
import { getTeamPulse } from "@/lib/ai/team-pulse";
import { getEmployeesWithHistory } from "@/lib/db/queries";
import { monthLabel } from "@/lib/period";
import { providerDisplayName } from "@/lib/provider-label";

function relativeTime(iso: string): string {
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return "";
  const minutes = Math.round((Date.now() - then) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  if (days < 7) return `${days} d ago`;
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

const OVERLINE = "text-xs uppercase tracking-[0.2em] text-muted-foreground";

/** Loading placeholder shown while the pulse is generated on first load. */
export function TeamPulseSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="rounded-lg border border-border bg-card p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div className="h-5 w-36 animate-pulse rounded-sm bg-muted" />
        <div className="h-3 w-52 animate-pulse rounded-sm bg-muted" />
      </div>
      <div className="mt-5 h-7 w-2/3 animate-pulse rounded-sm bg-muted" />
      <div className="mt-3 space-y-2">
        <div className="h-3.5 w-full animate-pulse rounded-sm bg-muted" />
        <div className="h-3.5 w-11/12 animate-pulse rounded-sm bg-muted" />
        <div className="h-3.5 w-3/4 animate-pulse rounded-sm bg-muted" />
      </div>
      <p className="mt-5 text-xs text-muted-foreground">
        Reading the team&apos;s recent months…
      </p>
    </div>
  );
}

/**
 * AI Team Pulse. Async on purpose: it is rendered inside a Suspense boundary
 * because the provider call can take seconds on the first load.
 */
export async function TeamPulse({ asOfPeriod }: { asOfPeriod?: string }) {
  const employees = await getEmployeesWithHistory();
  const analysis = buildTeamAnalysis(employees, { asOfPeriod });
  const result = await getTeamPulse({ asOfPeriod });
  const { value: pulse, provider } = result;

  const employeeById = new Map(
    analysis.employees.map((entry) => [entry.employee.id, entry.employee]),
  );

  const timeframeNote = asOfPeriod ? ` · as of ${monthLabel(asOfPeriod)}` : "";
  const provenance =
    provider === "computed"
      ? `computed summary · ${relativeTime(result.generatedAt)}${timeframeNote}`
      : `via ${providerDisplayName(provider)} · ${relativeTime(result.generatedAt)} · grounded on ${analysis.meta.reviewCount} review${analysis.meta.reviewCount === 1 ? "" : "s"}${timeframeNote}`;

  return (
    <div className="rounded-lg border border-border bg-card p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 border-b border-border pb-4">
        <div className="flex items-center gap-2">
          <h2 className="font-display text-xl">Team Pulse</h2>
          <Badge
            variant="outline"
            className="gap-1 rounded-full border-primary/30 px-2 py-0 text-[11px] font-medium text-primary"
          >
            <Sparkles className="size-3" aria-hidden="true" />
            AI
          </Badge>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <p className="text-xs text-muted-foreground tabular-nums">
            {provenance}
          </p>
          <RegeneratePulse asOfPeriod={asOfPeriod} />
        </div>
      </div>

      <h3 className="mt-5 max-w-3xl font-display text-2xl leading-snug text-foreground">
        {pulse.headline}
      </h3>
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted-foreground">
        {pulse.summary}
      </p>

      {provider === "computed" ? (
        <div className="mt-5 rounded-md border border-border bg-muted/50 px-4 py-3 text-sm text-muted-foreground">
          <p>Computed summary - the AI provider was unavailable.</p>
          {result.fallbackReason ? (
            <details className="mt-1.5">
              <summary className="cursor-pointer text-xs underline underline-offset-4">
                Why?
              </summary>
              <p className="mt-1.5 text-xs leading-relaxed">
                {result.fallbackReason}
              </p>
            </details>
          ) : null}
        </div>
      ) : null}

      <section aria-label="Needs attention" className="mt-6">
        <h4 className={OVERLINE}>Needs attention</h4>
        {pulse.attention.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">
            Nobody is flagged right now.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-border border-y border-border">
            {pulse.attention.map((item, index) => {
              const employee = employeeById.get(item.employeeId);
              return (
                <li key={`${item.employeeId}-${index}`} className="py-3">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.14em]">
                      <span
                        aria-hidden="true"
                        className={cn(
                          "size-1.5 rounded-full",
                          item.severity === "high"
                            ? "bg-primary"
                            : "bg-chart-3",
                        )}
                      />
                      <span
                        className={
                          item.severity === "high"
                            ? "text-primary"
                            : "text-chart-3"
                        }
                      >
                        {item.severity === "high" ? "High" : "Medium"}
                      </span>
                    </span>
                    {employee ? (
                      <Link
                        href={`/manager/employees/${employee.id}`}
                        className="text-sm font-medium underline-offset-4 hover:underline"
                      >
                        {employee.name}
                      </Link>
                    ) : (
                      <span className="text-sm font-medium">Team member</span>
                    )}
                  </div>
                  <p className="mt-1 max-w-3xl text-sm leading-relaxed text-muted-foreground">
                    {item.reason}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {item.evidence.map((factId) => (
                      <EvidenceChip
                        key={factId}
                        factId={factId}
                        factsById={analysis.factsById}
                      />
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {pulse.themes.length > 0 ? (
        <section aria-label="Themes" className="mt-6">
          <h4 className={OVERLINE}>Themes</h4>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            {pulse.themes.map((theme, index) => (
              <div
                key={`${theme.label}-${index}`}
                className="rounded-lg border border-border bg-background p-4"
              >
                <p className="font-display text-lg leading-tight">
                  {theme.label}
                </p>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                  {theme.detail}
                </p>
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
                  {theme.employeeIds.map((employeeId) => {
                    const employee = employeeById.get(employeeId);
                    if (!employee) return null;
                    return (
                      <Link
                        key={employeeId}
                        href={`/manager/employees/${employeeId}`}
                        className="text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
                      >
                        {employee.name}
                      </Link>
                    );
                  })}
                </div>
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {theme.evidence.map((factId) => (
                    <EvidenceChip
                      key={factId}
                      factId={factId}
                      factsById={analysis.factsById}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <section aria-label="Talking points" className="mt-6">
        <h4 className={OVERLINE}>Talking points</h4>
        <ol className="mt-3 grid gap-3">
          {pulse.talkingPoints.map((point, index) => {
            const employee =
              point.employeeId !== null
                ? employeeById.get(point.employeeId)
                : undefined;
            return (
              <li key={index} className="flex gap-3">
                <span
                  aria-hidden="true"
                  className="font-display text-lg leading-none text-muted-foreground tabular-nums"
                >
                  {index + 1}.
                </span>
                <div className="min-w-0">
                  <p className="text-sm leading-relaxed text-foreground/90">
                    {point.text}
                  </p>
                  {point.employeeId === null ? (
                    <p className="mt-1 text-xs text-muted-foreground">
                      Whole team
                    </p>
                  ) : employee ? (
                    <Link
                      href={`/manager/employees/${employee.id}`}
                      className="mt-1 inline-block text-xs text-muted-foreground underline underline-offset-4 hover:text-foreground"
                    >
                      {employee.name}
                    </Link>
                  ) : null}
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {point.evidence.map((factId) => (
                      <EvidenceChip
                        key={factId}
                        factId={factId}
                        factsById={analysis.factsById}
                      />
                    ))}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
