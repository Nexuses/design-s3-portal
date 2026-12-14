import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { PublicFileBrowser } from "@/components/public/public-file-browser";
import { ShareInventory } from "@/components/public/share-inventory";
import {
  buildPublicFolderInventory,
  resolveSharedFolder,
} from "@/lib/public-share";

export const metadata: Metadata = {
  title: "Shared Folder · Nexuses",
  description: "Public shared folder access without login.",
};

type SharePageProps = {
  params: Promise<{ token: string }>;
};

async function ShareRootContent({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  await connection();
  const { token } = await params;
  const shared = await resolveSharedFolder(token);
  if (!shared) {
    return <PublicFileBrowser shareKey={token} />;
  }

  if (shared.shareSlug) {
    redirect(`/share/${shared.shareSlug}`);
  }

  let inventory;
  try {
    inventory = await buildPublicFolderInventory({ slugOrToken: token });
  } catch {
    return <PublicFileBrowser shareKey={token} />;
  }

  return (
    <div className="min-h-full bg-[var(--surface)]">
      <PublicFileBrowser shareKey={token} />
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

export default function SharedFolderTokenPage({ params }: SharePageProps) {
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
      <ShareRootContent params={params} />
    </Suspense>
  );
}
