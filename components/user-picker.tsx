"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2, Search } from "lucide-react";
import { toast } from "sonner";
import { InitialsAvatar } from "@/components/initials-avatar";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import type { UserSummary } from "@/lib/types";

interface SessionResponse {
  ok?: boolean;
  redirect?: string;
  error?: string;
}

export interface UserPickerProps {
  manager: UserSummary | null;
  employees: UserSummary[];
}

/**
 * Account picker for the passwordless demo sign-in. Posts the chosen user id
 * to /api/session and follows the redirect the API returns.
 */
export function UserPicker({ manager, employees }: UserPickerProps) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [pendingId, setPendingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return employees;
    return employees.filter(
      (employee) =>
        employee.name.toLowerCase().includes(needle) ||
        employee.title.toLowerCase().includes(needle),
    );
  }, [employees, query]);

  async function signIn(user: UserSummary) {
    if (pendingId !== null) return;
    setPendingId(user.id);
    try {
      const response = await fetch("/api/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id }),
      });
      const data = (await response.json().catch(() => null)) as
        | SessionResponse
        | null;
      if (!response.ok || !data?.ok || !data.redirect) {
        throw new Error(data?.error ?? "Could not sign you in. Try again.");
      }
      router.push(data.redirect);
      router.refresh();
    } catch (error) {
      setPendingId(null);
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not sign you in. Try again.",
      );
    }
  }

  const busy = pendingId !== null;

  return (
    <div>
      {manager ? (
        <button
          type="button"
          onClick={() => signIn(manager)}
          disabled={busy}
          className="group flex w-full items-center gap-3 rounded-lg border border-border bg-card px-3 py-3 text-left transition-colors hover:border-foreground/20 hover:bg-secondary/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-60"
        >
          <InitialsAvatar name={manager.name} />
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-2">
              <span className="truncate text-sm font-medium text-foreground">
                {manager.name}
              </span>
              <Badge variant="outline">Manager</Badge>
            </span>
            <span className="block truncate text-xs text-muted-foreground">
              {manager.title}
            </span>
            <span className="mt-1 block text-xs text-muted-foreground">
              Manager view includes the AI Team Pulse
            </span>
          </span>
          {pendingId === manager.id ? (
            <Loader2
              className="size-4 shrink-0 animate-spin text-muted-foreground"
              aria-hidden="true"
            />
          ) : (
            <ArrowRight
              className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          )}
        </button>
      ) : null}

      <div className="relative mt-5">
        <Search
          className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search by name or title"
          aria-label="Search employees by name or title"
          className="pl-8"
        />
      </div>

      <div className="mt-3 flex items-center justify-between">
        <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
          Team
        </p>
        <p className="text-xs text-muted-foreground tabular-nums">
          {filtered.length} of {employees.length}
        </p>
      </div>

      <ul
        role="list"
        aria-label="Employees"
        className="mt-1.5 max-h-64 overflow-y-auto overscroll-contain rounded-md border border-border"
      >
        {filtered.map((employee) => (
          <li
            key={employee.id}
            className="border-b border-border last:border-b-0"
          >
            <button
              type="button"
              onClick={() => signIn(employee)}
              disabled={busy}
              className="group flex w-full items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-secondary/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-60"
            >
              <InitialsAvatar name={employee.name} size="sm" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm text-foreground">
                  {employee.name}
                </span>
                <span className="block truncate text-xs text-muted-foreground">
                  {employee.title}
                </span>
              </span>
              {pendingId === employee.id ? (
                <Loader2
                  className="size-3.5 shrink-0 animate-spin text-muted-foreground"
                  aria-hidden="true"
                />
              ) : (
                <ArrowRight
                  className="size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100"
                  aria-hidden="true"
                />
              )}
            </button>
          </li>
        ))}
        {filtered.length === 0 ? (
          <li className="px-3 py-8 text-center text-xs text-muted-foreground">
            No one matches &quot;{query.trim()}&quot;.
          </li>
        ) : null}
      </ul>
    </div>
  );
}
