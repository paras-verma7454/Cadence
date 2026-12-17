"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

/** Root error boundary: keeps the shell intact and offers a retry. */
export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // The UI stays calm; the details belong in the console/server logs.
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-5 py-16 text-center">
      <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
        Cadence
      </p>
      <h1 className="mt-3 font-display text-4xl leading-tight">
        Something went wrong
      </h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">
        An unexpected error interrupted this page. Try again - if it keeps
        happening, the server logs will have the details.
      </p>
      {error.digest ? (
        <p className="mt-2 text-xs text-muted-foreground">
          Reference: {error.digest}
        </p>
      ) : null}
      <Button onClick={reset} className="mt-6">
        Try again
      </Button>
    </main>
  );
}
