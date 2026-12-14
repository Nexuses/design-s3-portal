import type { Metadata } from "next";
import { Suspense } from "react";
import { ProjectWorkspace } from "./project-workspace";

export const metadata: Metadata = {
  title: "Project · Nexuses",
  description: "Project workspace, storage, and sharing.",
};

type ProjectPageProps = {
  params: Promise<{ id: string }>;
};

async function ProjectPageContent({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <ProjectWorkspace projectId={id} />;
}

export default function ProjectPage({ params }: ProjectPageProps) {
  return (
    <Suspense
      fallback={
        <div className="px-4 py-5 sm:px-6 sm:py-6 lg:px-8">
          <div className="h-40 animate-pulse rounded-2xl bg-[var(--surface-muted)]" />
        </div>
      }
    >
      <ProjectPageContent params={params} />
    </Suspense>
  );
}
