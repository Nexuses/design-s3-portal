import type { Metadata } from "next";
import { Suspense } from "react";
import { FilesWorkspace } from "./files-workspace";

export const metadata: Metadata = {
  title: "Files · Nexuses",
  description: "Manage folders and files for a project.",
};

type PageProps = {
  params: Promise<{ projectId: string }>;
};

async function Content({ params }: { params: Promise<{ projectId: string }> }) {
  const { projectId } = await params;
  return <FilesWorkspace projectId={projectId} />;
}

export default function ProjectFilesPage({ params }: PageProps) {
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
