import type { Metadata } from "next";
import { connection } from "next/server";
import { PublicFileBrowser } from "@/components/public/public-file-browser";
import { ShareInventory } from "@/components/public/share-inventory";
import { resolveSharedFolder } from "@/lib/public-share";

export const instant = false;

type SharePageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({
  params,
}: SharePageProps): Promise<Metadata> {
  await connection();
  const { slug } = await params;
  const folder = await resolveSharedFolder(slug);
  if (!folder) {
    return {
      title: "Shared Folder · Nexuses",
      description: "Public shared folder access without login.",
    };
  }
  return {
    title: `${folder.name} · Shared · Nexuses`,
    description: "Public shared folder access without login.",
  };
}

export default async function SharedFolderBySlugPage({
  params,
}: SharePageProps) {
  await connection();
  const { slug } = await params;

  return (
    <div className="min-h-full bg-[var(--surface)]">
      <PublicFileBrowser shareKey={slug} />
      <ShareInventory shareKey={slug} />
    </div>
  );
}
