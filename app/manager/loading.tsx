/** Instant skeleton for every manager page while its server render streams. */
export default function Loading() {
  return (
    <main
      aria-busy="true"
      aria-label="Loading"
      className="mx-auto w-full max-w-6xl px-5 py-10 sm:px-6 sm:py-14"
    >
      <div className="border-b border-border pb-6">
        <div className="h-3 w-28 animate-pulse rounded-sm bg-muted" />
        <div className="mt-3 h-9 w-64 max-w-full animate-pulse rounded-sm bg-muted" />
        <div className="mt-3 h-4 w-96 max-w-full animate-pulse rounded-sm bg-muted" />
      </div>
      <div className="mt-8 h-72 animate-pulse rounded-lg border border-border bg-muted/40" />
    </main>
  );
}
