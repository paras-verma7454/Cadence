"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

/** Clears the session cookie, then returns to the account picker. */
export function SignOutButton() {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function signOut() {
    if (pending) return;
    setPending(true);
    try {
      const response = await fetch("/api/session", { method: "DELETE" });
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
      } | null;
      if (!response.ok || !data?.ok) {
        throw new Error("Could not sign you out. Try again.");
      }
      router.push("/login");
      router.refresh();
    } catch (error) {
      setPending(false);
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not sign you out. Try again.",
      );
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={signOut}
      disabled={pending}
    >
      <LogOut aria-hidden="true" />
      {pending ? "Signing out…" : "Sign out"}
    </Button>
  );
}
