import type { Metadata } from "next";
import { redirect } from "next/navigation";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { UserPicker } from "@/components/user-picker";
import { listUsers } from "@/lib/db/queries";
import { getSessionUser } from "@/lib/session";

export const metadata: Metadata = {
  title: "Sign in · Cadence",
  description: "Monthly performance check-ins for Crystal Group",
};

export default async function LoginPage() {
  const user = await getSessionUser();
  if (user) {
    redirect(user.role === "manager" ? "/manager" : "/me");
  }

  const users = await listUsers();
  const manager = users.find((entry) => entry.role === "manager") ?? null;
  const employees = users.filter((entry) => entry.role === "employee");

  return (
    <main className="flex flex-1 items-center px-5 py-12 sm:px-6 lg:py-16">
      <div className="mx-auto grid w-full max-w-5xl gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] lg:items-center lg:gap-20">
        <section className="max-w-md">
          <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
            Crystal Group
          </p>
          <h1 className="mt-3 font-display text-6xl leading-[0.95] text-foreground sm:text-7xl">
            Cadence
          </h1>
          <p className="mt-4 text-base text-muted-foreground">
            Monthly performance check-ins, in one place.
          </p>
          <div className="mt-8 h-px w-16 bg-border" aria-hidden="true" />
          <p className="mt-8 text-xs text-muted-foreground">
            Manager and employee views · no password needed
          </p>
        </section>

        <section className="w-full max-w-md lg:justify-self-end">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Sign in</CardTitle>
              <CardDescription>
                Choose your account - no password needed.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <UserPicker manager={manager} employees={employees} />
            </CardContent>
          </Card>
          <p className="mt-3 px-1 text-xs text-muted-foreground">
            Access is limited to Crystal Group team members.
          </p>
        </section>
      </div>
    </main>
  );
}
