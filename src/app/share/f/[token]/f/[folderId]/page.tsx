import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { PublicFileBrowser } from "@/components/public/public-file-browser";
import { ShareInventory } from "@/components/public/share-inventory";
import { resolveSharedFolder } from "@/lib/public-share";

export const instant = false;

export const metadata: Metadata = {
  title: "Shared Folder · Nexuses",
  description: "Browse a shared subfolder without login.",
};

type ShareFolderPageProps = {
  params: Promise<{ token: string; folderId: string }>;
};

async function ShareFolderContent({
  params,
}: {
  params: Promise<{ token: string; folderId: string }>;
}) {
  await connection();
  const { token, folderId } = await params;
  const shared = await resolveSharedFolder(token);
  if (shared?.shareSlug) {
    redirect(`/share/${shared.shareSlug}/f/${folderId}`);
  }

  return (
    <div className="min-h-full bg-[var(--surface)]">
      <PublicFileBrowser shareKey={token} folderId={folderId} />
      <ShareInventory shareKey={token} />
    </div>
  );
}

export default function SharedSubfolderTokenPage({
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
      <ShareFolderContent params={params} />
    </Suspense>
  );
}
