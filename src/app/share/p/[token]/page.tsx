import type { Metadata } from "next";
import { Suspense } from "react";
import { BrandLogo } from "@/components/brand-logo";
import { getDb } from "@/lib/db";
import type { ProjectDoc } from "@/lib/types";

export const metadata: Metadata = {
  title: "Shared Project · Nexuses",
};

type SharePageProps = {
  params: Promise<{ token: string }>;
};

async function SharedProjectContent({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const db = await getDb();
  const project = await db.collection<ProjectDoc>("projects").findOne({
    publicShareToken: token,
    sharingEnabled: true,
  });

  if (!project) {
    return (
      <>
        <h1 className="font-[family-name:var(--font-display)] text-2xl font-semibold text-[var(--ink)]">
          Link unavailable
        </h1>
        <p className="mt-2 text-sm text-[var(--ink-muted)]">
          This share link is invalid or sharing has been disabled.
        </p>
      </>
    );
  }

  return (
    <>
      <h1 className="font-[family-name:var(--font-display)] text-2xl font-semibold text-[var(--ink)]">
        {project.name}
      </h1>
      <p className="mt-2 text-sm text-[var(--ink-muted)]">
        Public project sharing is enabled. Full asset browsing for AI tools will
        appear here next.
      </p>
    </>
  );
}

export default function SharedProjectPage({ params }: SharePageProps) {
  return (
    <main className="flex min-h-full flex-1 items-center justify-center bg-[var(--surface)] px-4 py-10 sm:px-6 sm:py-16">
      <div className="w-full max-w-lg rounded-2xl border border-[var(--line)] bg-white p-5 text-center shadow-[var(--shadow-card)] sm:p-8">
        <div className="mb-6 flex justify-center">
          <BrandLogo width={160} height={40} />
        </div>
        <Suspense
          fallback={
            <div className="mx-auto h-16 w-48 animate-pulse rounded-xl bg-[var(--surface-muted)]" />
          }
        >
          <SharedProjectContent params={params} />
        </Suspense>
      </div>
    </main>
  );
}
