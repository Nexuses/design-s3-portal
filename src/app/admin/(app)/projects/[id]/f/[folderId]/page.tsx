import type { Metadata } from "next";
import { Suspense } from "react";
import { ProjectWorkspace } from "../../project-workspace";

export const metadata: Metadata = {
  title: "Folder · Nexuses",
  description: "Browse and manage project folders and files.",
};

type FolderPageProps = {
  params: Promise<{ id: string; folderId: string }>;
};

async function FolderPageContent({
  params,
}: {
  params: Promise<{ id: string; folderId: string }>;
}) {
  const { id, folderId } = await params;
  return <ProjectWorkspace projectId={id} folderId={folderId} />;
}

export default function FolderPage({ params }: FolderPageProps) {
  return (
    <Suspense
      fallback={
        <div className="px-4 py-5 sm:px-6 sm:py-6 lg:px-8">
          <div className="h-40 animate-pulse rounded-2xl bg-[var(--surface-muted)]" />
        </div>
      }
    >
      <FolderPageContent params={params} />
    </Suspense>
  );
}
