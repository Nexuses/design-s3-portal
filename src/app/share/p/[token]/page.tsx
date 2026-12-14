import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { PublicFileBrowser } from "@/components/public/public-file-browser";
import { ShareInventory } from "@/components/public/share-inventory";
import { resolveSharedProject } from "@/lib/public-share";

export const instant = false;

type SharePageProps = {
  params: Promise<{ token: string }>;
};

export async function generateMetadata({
  params,
}: SharePageProps): Promise<Metadata> {
  await connection();
  const { token } = await params;
  const project = await resolveSharedProject(token);
  if (!project) {
    return {
      title: "Shared Project · Nexuses",
      description: "Public shared project access without login.",
    };
  }
  return {
    title: `${project.name} · Shared · Nexuses`,
    description: "Public shared project access without login.",
  };
}

async function SharedProjectContent({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  await connection();
  const { token } = await params;

  return (
    <div className="min-h-full bg-[var(--surface)]">
      <PublicFileBrowser shareKey={token} shareKind="project" />
      <ShareInventory shareKey={token} shareKind="project" />
    </div>
  );
}

export default function SharedProjectPage({ params }: SharePageProps) {
  return (
    <Suspense
      fallback={
        <main className="min-h-full flex-1 bg-[var(--surface)] px-4 py-8">
          <div className="mx-auto max-w-6xl">
            <div className="h-12 w-48 animate-pulse rounded-xl bg-[var(--surface-muted)]" />
          </div>
        </main>
      }
    >
      <SharedProjectContent params={params} />
    </Suspense>
  );
}
