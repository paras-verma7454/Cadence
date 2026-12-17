import type { ComponentType, ReactNode } from "react";
import { cn } from "cn";

export interface EmptyStateProps {
  icon: ComponentType<{ className?: string }>;
  title: string;
  description?: string;
  children?: ReactNode;
  className?: string;
}

/** Centered, hairline-bordered placeholder for empty collections. */
export function EmptyState({
  icon: Icon,
  title,
  description,
  children,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-4 rounded-lg border border-dashed border-border px-6 py-14 text-center",
        className,
      )}
    >
      <span className="flex size-10 items-center justify-center rounded-full border border-border bg-card text-muted-foreground">
        <Icon className="size-4" aria-hidden="true" />
      </span>
      <div className="space-y-1.5">
        <h2 className="font-display text-xl text-foreground">{title}</h2>
        {description ? (
          <p className="mx-auto max-w-sm text-sm text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>
      {children}
    </div>
  );
}
