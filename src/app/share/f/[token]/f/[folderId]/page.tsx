import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { PublicFileBrowser } from "@/components/public/public-file-browser";
import { ShareInventory } from "@/components/public/share-inventory";
import {
  assertSharedAccess,
  buildPublicFolderInventory,
  resolveSharedFolder,
} from "@/lib/public-share";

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

  let inventory;
  try {
    await assertSharedAccess({ slugOrToken: token, folderId });
    inventory = await buildPublicFolderInventory({ slugOrToken: token });
  } catch {
    return <PublicFileBrowser shareKey={token} folderId={folderId} />;
  }

  return (
    <div className="min-h-full bg-[var(--surface)]">
      <PublicFileBrowser shareKey={token} folderId={folderId} />
      <ShareInventory
        projectName={inventory.project?.name ?? null}
        folderName={inventory.folder.name}
        folderPath={inventory.folder.path}
        shareUrl={inventory.folder.shareUrl}
        jsonUrl={inventory.jsonUrl}
        generatedAt={inventory.generatedAt}
        items={inventory.items}
      />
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
