import type { Metadata } from "next";
import { Suspense } from "react";
import { BrandLogo } from "@/components/brand-logo";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Admin Login · Nexuses",
  description: "Sign in to manage project assets and shared folders.",
};

type LoginPanelProps = {
  searchParams: Promise<{ next?: string }>;
};

async function LoginPanel({ searchParams }: LoginPanelProps) {
  const params = await searchParams;
  const nextPath =
    params.next && params.next.startsWith("/admin/")
      ? params.next
      : "/admin/dashboard";

  return <LoginForm nextPath={nextPath} />;
}

function LoginFormFallback() {
  return (
    <div className="flex w-full flex-col gap-5" aria-hidden>
      <div className="h-12 animate-pulse rounded-xl bg-[var(--surface-muted)]" />
      <div className="h-12 animate-pulse rounded-xl bg-[var(--surface-muted)]" />
      <div className="mt-1 h-12 animate-pulse rounded-xl bg-[var(--accent)]/20" />
    </div>
  );
}

type AdminLoginPageProps = {
  searchParams: Promise<{ next?: string }>;
};

export default function AdminLoginPage({ searchParams }: AdminLoginPageProps) {
  return (
    <main className="relative flex min-h-full flex-1 items-center justify-center overflow-hidden px-4 py-10 sm:px-6 sm:py-16">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse at top, rgba(233,30,99,0.14), transparent 55%), radial-gradient(ellipse at bottom right, rgba(123,31,162,0.12), transparent 50%), linear-gradient(160deg, #f7f7fb 0%, #f0eef8 45%, #f8f4ef 100%)",
        }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -left-24 top-16 h-72 w-72 rounded-full bg-[rgba(233,30,99,0.12)] blur-3xl"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute -right-16 bottom-10 h-80 w-80 rounded-full bg-[rgba(255,152,0,0.12)] blur-3xl"
      />

      <section className="relative w-full max-w-md animate-[fadeRise_500ms_ease-out]">
        <div className="mb-8 flex flex-col items-center text-center">
          <BrandLogo width={200} height={48} priority />
          <p className="mt-4 text-base text-[var(--ink-muted)]">
            Sign in to manage projects, folders, and shared assets.
          </p>
        </div>

        <div className="rounded-2xl border border-white/70 bg-white/80 p-5 shadow-[0_24px_60px_rgba(26,26,46,0.08)] backdrop-blur-md sm:p-8">
          <h1 className="mb-6 font-[family-name:var(--font-display)] text-xl font-semibold tracking-tight text-[var(--ink)] sm:text-2xl">
            Admin login
          </h1>
          <Suspense fallback={<LoginFormFallback />}>
            <LoginPanel searchParams={searchParams} />
          </Suspense>
        </div>
      </section>
    </main>
  );
}
