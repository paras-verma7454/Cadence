import type { ReactNode } from "react";

export interface StatCardProps {
  label: string;
  hint?: ReactNode;
  children: ReactNode;
}

/** Titled summary tile used across the check-in pages. */
export function StatCard({ label, hint, children }: StatCardProps) {
  return (
    <div className="rounded-lg border border-border bg-card p-4 sm:p-5">
      <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
        {label}
      </p>
      <div className="mt-3">{children}</div>
      {hint ? (
        <div className="mt-1.5 text-xs text-muted-foreground">{hint}</div>
      ) : null}
    </div>
  );
}
