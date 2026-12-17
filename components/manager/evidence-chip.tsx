import Link from "next/link";
import { cn } from "cn";
import type { Fact } from "@/lib/ai/facts";

const MAX_TEXT = 60;

function truncate(text: string): string {
  if (text.length <= MAX_TEXT) return text;
  return `${text.slice(0, MAX_TEXT - 1).trimEnd()}…`;
}

export interface EvidenceChipProps {
  factId: string;
  factsById: ReadonlyMap<string, Fact>;
  className?: string;
}

/**
 * Small outlined reference to one grounded fact. The full fact text lives in
 * the title attribute; when the fact belongs to an employee the chip links to
 * their page. Unresolvable ids render nothing.
 */
export function EvidenceChip({
  factId,
  factsById,
  className,
}: EvidenceChipProps) {
  const fact = factsById.get(factId);
  if (!fact) return null;

  const chip = (
    <span
      title={fact.text}
      className={cn(
        "inline-flex max-w-full items-baseline gap-1.5 rounded-sm border border-border bg-background px-1.5 py-0.5 text-[11px] leading-relaxed text-muted-foreground",
        fact.employeeId && "hover:border-foreground/30 hover:text-foreground",
        className,
      )}
    >
      <span className="shrink-0 font-medium text-foreground/70 tabular-nums">
        {fact.id}
      </span>
      <span className="min-w-0">{truncate(fact.text)}</span>
    </span>
  );

  if (fact.employeeId) {
    return (
      <Link
        href={`/manager/employees/${fact.employeeId}`}
        className="inline max-w-full"
      >
        {chip}
      </Link>
    );
  }
  return chip;
}
