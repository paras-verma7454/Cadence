"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";
import { SignOutButton } from "@/components/sign-out-button";

const LINKS = [
  { href: "/manager", label: "Team" },
  { href: "/manager/insights", label: "Team Pulse" },
] as const;

/**
 * "Team" stays active on employee/review pages (they are drill-downs of the
 * roster); "Team Pulse" is active only inside its own section.
 */
function isActive(pathname: string, href: string): boolean {
  if (href === "/manager") {
    return pathname === "/manager" || pathname.startsWith("/manager/employees");
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** Shared top navigation for every page in the manager area. */
export function ManagerNav() {
  const pathname = usePathname() ?? "";

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/95 supports-[backdrop-filter]:bg-background/80 backdrop-blur">
      <div className="mx-auto flex h-14 w-full max-w-6xl items-center justify-between gap-4 px-5 sm:px-6">
        <div className="flex min-w-0 items-center gap-5 sm:gap-8">
          <Link
            href="/manager"
            className="flex shrink-0 items-baseline gap-2"
            aria-label="Cadence - manager home"
          >
            <span className="font-display text-xl leading-none">Cadence</span>
            <span className="hidden text-[10px] uppercase tracking-[0.2em] text-muted-foreground sm:inline">
              Manager
            </span>
          </Link>

          <nav aria-label="Manager" className="flex items-center gap-1">
            {LINKS.map((link) => {
              const active = isActive(pathname, link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "rounded-md px-3 py-1.5 text-sm transition-colors",
                    active
                      ? "bg-secondary font-medium text-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <SignOutButton />
      </div>
    </header>
  );
}
