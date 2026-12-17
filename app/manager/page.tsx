import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { RosterTable } from "@/components/manager/roster-table";
import { buildTeamAnalysis } from "@/lib/ai/facts";
import { getEmployeesWithHistory } from "@/lib/db/queries";
import { currentPeriod, monthLabel } from "@/lib/period";
import { requireManager } from "@/lib/session";

export const metadata: Metadata = {
  title: "Team · Cadence",
};

export default async function ManagerPage() {
  await requireManager();

  const employees = await getEmployeesWithHistory();
  const analysis = buildTeamAnalysis(employees);
  const openPeriod = currentPeriod();
  const latestPeriod = analysis.meta.latestPeriod;

  return (
    <main className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-6 sm:py-14">
      <PageHeader
        overline="Crystal Group"
        title="Team"
        subtitle={`${analysis.meta.rosterSize} people · latest review ${
          latestPeriod ? monthLabel(latestPeriod) : "none yet"
        } · ${analysis.meta.reviewedThisMonth} of ${analysis.meta.rosterSize} reviewed in ${monthLabel(openPeriod)}`}
      />

      <section aria-label="Roster" className="mt-8">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-xl">Roster</h2>
          <p className="text-xs text-muted-foreground tabular-nums">
            {analysis.meta.rosterSize} people
          </p>
        </div>
        <div className="mt-4">
          <RosterTable
            employees={analysis.employees}
            currentPeriod={openPeriod}
          />
        </div>
      </section>
    </main>
  );
}
