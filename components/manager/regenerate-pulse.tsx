"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

interface TeamPulseResponse {
  error?: string;
}

/** Forces a fresh Team Pulse for the selected timeframe, then refreshes the server-rendered card. */
export function RegeneratePulse({ asOfPeriod }: { asOfPeriod?: string }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);

  async function regenerate() {
    if (pending) return;
    setPending(true);
    try {
      const response = await fetch("/api/ai/team-pulse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ force: true, asOf: asOfPeriod }),
      });
      const data = (await response
        .json()
        .catch(() => null)) as TeamPulseResponse | null;
      if (!response.ok) {
        throw new Error(data?.error ?? "Could not regenerate the Team Pulse.");
      }
      toast.success("Regenerated");
      router.refresh();
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not regenerate the Team Pulse.",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={regenerate}
      disabled={pending}
    >
      {pending ? (
        <Loader2 className="animate-spin" aria-hidden="true" />
      ) : (
        <RefreshCw aria-hidden="true" />
      )}
      {pending ? "Regenerating…" : "Regenerate"}
    </Button>
  );
}
