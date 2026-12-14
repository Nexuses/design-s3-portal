import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { PublicFileBrowser } from "@/components/public/public-file-browser";
import { ShareInventory } from "@/components/public/share-inventory";
import { assertSharedProjectAccess } from "@/lib/public-share";

export const instant = false;

type ShareFolderPageProps = {
  params: Promise<{ token: string; folderId: string }>;
};

export async function generateMetadata({
  params,
}: ShareFolderPageProps): Promise<Metadata> {
  await connection();
  const { token, folderId } = await params;
  try {
    const { project, current } = await assertSharedProjectAccess({
      token,
      folderId,
    });
    return {
      title: `${current?.name ?? project.name} · Shared · Nexuses`,
      description: "Browse a shared project folder without login.",
    };
  } catch {
    return {
      title: "Shared Project · Nexuses",
      description: "Browse a shared project folder without login.",
    };
  }
}

async function SharedProjectFolderContent({
  params,
}: {
  params: Promise<{ token: string; folderId: string }>;
}) {
  await connection();
  const { token, folderId } = await params;

  const access = await assertSharedProjectAccess({
    token,
    folderId,
  }).catch(() => null);
  if (!access) notFound();

  return (
    <div className="min-h-full bg-[var(--surface)]">
      <PublicFileBrowser
        shareKey={token}
        folderId={folderId}
        shareKind="project"
      />
      <ShareInventory shareKey={token} shareKind="project" />
    </div>
  );
}

export default function SharedProjectFolderPage({
  params,
}: ShareFolderPageProps) {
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
      <SharedProjectFolderContent params={params} />
    </Suspense>
  );
}
