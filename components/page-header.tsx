import type { ReactNode } from "react";
import { cn } from "cn";

export interface PageHeaderProps {
  title: ReactNode;
  subtitle?: ReactNode;
  /** Small uppercase label shown above the title. */
  overline?: string;
  /** Right-aligned slot for actions. */
  right?: ReactNode;
  className?: string;
}

/** Editorial page header: overline, serif title, subtitle and an action slot. */
export function PageHeader({
  title,
  subtitle,
  overline,
  right,
  className,
}: PageHeaderProps) {
  return (
    <header
      className={cn(
        "flex flex-wrap items-end justify-between gap-x-6 gap-y-4 border-b border-border pb-6",
        className,
      )}
    >
      <div className="min-w-0">
        {overline ? (
          <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
            {overline}
          </p>
        ) : null}
        <h1
          className={cn(
            "font-display text-3xl leading-tight text-foreground sm:text-4xl",
            overline && "mt-1",
          )}
        >
          {title}
        </h1>
        {subtitle ? (
          <p className="mt-1.5 text-sm text-muted-foreground">{subtitle}</p>
        ) : null}
      </div>
      {right ? (
        <div className="flex shrink-0 items-center gap-2">{right}</div>
      ) : null}
    </header>
  );
}
