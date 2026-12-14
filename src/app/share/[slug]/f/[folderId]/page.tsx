import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { PublicFileBrowser } from "@/components/public/public-file-browser";
import { ShareInventory } from "@/components/public/share-inventory";
import {
  assertSharedAccess,
  buildPublicFolderInventory,
} from "@/lib/public-share";

export const instant = false;

type ShareFolderPageProps = {
  params: Promise<{ slug: string; folderId: string }>;
};

export async function generateMetadata({
  params,
}: ShareFolderPageProps): Promise<Metadata> {
  await connection();
  const { slug, folderId } = await params;
  try {
    const { current } = await assertSharedAccess({
      slugOrToken: slug,
      folderId,
    });
    return {
      title: `${current.name} · Shared · Nexuses`,
      description: "Browse a shared subfolder without login.",
    };
  } catch {
    return {
      title: "Shared Folder · Nexuses",
      description: "Browse a shared subfolder without login.",
    };
  }
}

export default async function SharedSubfolderBySlugPage({
  params,
}: ShareFolderPageProps) {
  await connection();
  const { slug, folderId } = await params;

  const access = await assertSharedAccess({
    slugOrToken: slug,
    folderId,
  }).catch(() => null);
  if (!access) notFound();

  const inventory = await buildPublicFolderInventory({
    slugOrToken: slug,
  }).catch(() => null);
  if (!inventory) notFound();

  return (
    <div className="min-h-full bg-[var(--surface)]">
      <PublicFileBrowser shareKey={slug} folderId={folderId} />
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
