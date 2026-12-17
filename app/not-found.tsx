import Link from "next/link";
import { Button } from "@/components/ui/button";

/** Branded 404 for notFound() calls and unknown URLs. */
export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-5 py-16 text-center">
      <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground">
        Cadence
      </p>
      <h1 className="mt-3 font-display text-4xl leading-tight">Page not found</h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-muted-foreground">
        The page you were looking for doesn&apos;t exist or was moved. The link
        below takes you back to where you belong.
      </p>
      <Button asChild className="mt-6">
        <Link href="/">Back to Cadence</Link>
      </Button>
    </main>
  );
}
