import type { Metadata } from "next";
import { Suspense } from "react";
import { FilesWorkspace } from "../../files-workspace";

export const metadata: Metadata = {
  title: "Folder · Nexuses",
  description: "Browse a project folder.",
};

type PageProps = {
  params: Promise<{ projectId: string; folderId: string }>;
};

async function Content({
  params,
}: {
  params: Promise<{ projectId: string; folderId: string }>;
}) {
  const { projectId, folderId } = await params;
  return <FilesWorkspace projectId={projectId} folderId={folderId} />;
}

export default function ProjectFolderFilesPage({ params }: PageProps) {
  return (
    <Suspense
      fallback={
        <div className="px-4 py-5 sm:px-6 sm:py-6 lg:px-8">
          <div className="h-40 animate-pulse rounded-2xl bg-[var(--surface-muted)]" />
        </div>
      }
    >
      <Content params={params} />
    </Suspense>
  );
}
