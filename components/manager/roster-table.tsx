import Link from "next/link";
import { DeltaBadge } from "@/components/delta-badge";
import { InitialsAvatar } from "@/components/initials-avatar";
import { ScoreBars } from "@/components/score-bars";
import { StatusFlag } from "@/components/status-flag";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { EmployeeAnalysis } from "@/lib/ai/facts";
import { monthShortLabel } from "@/lib/period";

export interface RosterTableProps {
  /** Analysis entries, already sorted alphabetically by name. */
  employees: EmployeeAnalysis[];
  /** The month the manager is reviewing right now (YYYY-MM). */
  currentPeriod: string;
}

/** One row per employee: latest score, dimensions, flags and the review CTA. */
export function RosterTable({ employees, currentPeriod }: RosterTableProps) {
  return (
    <div className="rounded-lg border border-border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead className="px-4 py-3">Employee</TableHead>
            <TableHead className="px-4 py-3">Latest</TableHead>
            <TableHead className="hidden px-4 py-3 lg:table-cell">
              Scores
            </TableHead>
            <TableHead className="px-4 py-3">Flags</TableHead>
            <TableHead className="px-4 py-3 text-right">Open review</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {employees.map((entry) => {
            const { employee, reviews, stats } = entry;
            const latest = stats.latest;
            const hasCurrentReview = reviews.some(
              (review) => review.period === currentPeriod,
            );
            return (
              <TableRow key={employee.id}>
                <TableCell className="px-4 py-3">
                  <Link
                    href={`/manager/employees/${employee.id}`}
                    className="group flex items-center gap-3"
                  >
                    <InitialsAvatar name={employee.name} size="sm" />
                    <span className="min-w-0">
                      <span className="block truncate font-medium text-foreground group-hover:underline">
                        {employee.name}
                      </span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {employee.title}
                      </span>
                    </span>
                  </Link>
                </TableCell>
                <TableCell className="px-4 py-3">
                  {stats.latestOverall !== null ? (
                    <span className="inline-flex items-baseline gap-2">
                      <span className="font-medium tabular-nums">
                        {stats.latestOverall.toFixed(2)}
                      </span>
                      {stats.overallDelta !== null ? (
                        <DeltaBadge value={stats.overallDelta} />
                      ) : null}
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">
                      No check-ins
                    </span>
                  )}
                </TableCell>
                <TableCell className="hidden px-4 py-3 lg:table-cell">
                  {latest ? (
                    <ScoreBars scores={latest} className="min-w-44" />
                  ) : (
                    <span className="text-xs text-muted-foreground">–</span>
                  )}
                </TableCell>
                <TableCell className="px-4 py-3">
                  {stats.flags.length > 0 ? (
                    <span className="flex flex-wrap items-center gap-1">
                      {stats.flags.slice(0, 2).map((flag) => (
                        <StatusFlag key={flag} flag={flag} />
                      ))}
                      {stats.flags.length > 2 ? (
                        <Badge
                          variant="outline"
                          className="rounded-full px-2 py-0 text-[11px] text-muted-foreground"
                        >
                          +{stats.flags.length - 2}
                        </Badge>
                      ) : null}
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">–</span>
                  )}
                </TableCell>
                <TableCell className="px-4 py-3 text-right">
                  <Button asChild variant="outline" size="sm">
                    <Link
                      href={`/manager/employees/${employee.id}/review/${currentPeriod}`}
                    >
                      {hasCurrentReview
                        ? "Edit"
                        : `Review ${monthShortLabel(currentPeriod)}`}
                    </Link>
                  </Button>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
