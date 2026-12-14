export default function ShareNotFound() {
  return (
    <main className="flex min-h-full flex-1 items-center justify-center bg-[var(--surface)] px-4 py-10 sm:px-6 sm:py-16">
      <div className="w-full max-w-md rounded-2xl border border-[var(--line)] bg-white p-5 text-center shadow-[var(--shadow-card)] sm:p-8">
        <h1 className="font-[family-name:var(--font-display)] text-2xl font-semibold">
          Link unavailable
        </h1>
        <p className="mt-2 text-sm text-[var(--ink-muted)]">
          This share link is invalid or sharing has been disabled.
        </p>
      </div>
    </main>
  );
}
