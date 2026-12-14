import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { PublicFileBrowser } from "@/components/public/public-file-browser";
import { ShareInventory } from "@/components/public/share-inventory";
import { buildPublicFolderInventory } from "@/lib/public-share";

export const instant = false;

type SharePageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({
  params,
}: SharePageProps): Promise<Metadata> {
  await connection();
  const { slug } = await params;
  try {
    const inventory = await buildPublicFolderInventory({ slugOrToken: slug });
    return {
      title: `${inventory.folder.name} · Shared · Nexuses`,
      description: `Public shared folder${inventory.project ? ` from ${inventory.project.name}` : ""}.`,
    };
  } catch {
    return {
      title: "Shared Folder · Nexuses",
      description: "Public shared folder access without login.",
    };
  }
}

export default async function SharedFolderBySlugPage({
  params,
}: SharePageProps) {
  await connection();
  const { slug } = await params;

  const inventory = await buildPublicFolderInventory({
    slugOrToken: slug,
  }).catch(() => null);
  if (!inventory) notFound();

  return (
    <div className="min-h-full bg-[var(--surface)]">
      <PublicFileBrowser shareKey={slug} />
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
