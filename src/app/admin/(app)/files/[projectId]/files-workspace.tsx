"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { FileBrowser } from "@/components/admin/file-browser";
import { formatBytes } from "@/lib/format";
import type { ProjectDTO } from "@/lib/types";

type FilesWorkspaceProps = {
  projectId: string;
  folderId?: string | null;
};

export function FilesWorkspace({
  projectId,
  folderId = null,
}: FilesWorkspaceProps) {
  const [project, setProject] = useState<ProjectDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/projects/${projectId}`);
      const json = (await response.json()) as {
        project?: ProjectDTO;
        error?: string;
      };
      if (!response.ok || !json.project) {
        setError(json.error ?? "Project not found.");
        setLoading(false);
        return;
      }
      setProject(json.project);
    } catch {
      setError("Unable to load project.");
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <div className="px-4 py-5 sm:px-6 sm:py-6 lg:px-8">
        <div className="h-40 animate-pulse rounded-2xl bg-[var(--surface-muted)]" />
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="px-4 py-5 sm:px-6 sm:py-6 lg:px-8">
        <p className="rounded-xl bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--danger)]">
          {error ?? "Project not found."}
        </p>
        <Link
          href="/admin/files"
          className="mt-4 inline-flex text-sm font-medium text-[var(--accent)]"
        >
          Back to File Management
        </Link>
      </div>
    );
  }

  return (
    <div className="animate-[fadeRise_400ms_ease-out] px-4 py-5 sm:px-6 sm:py-6 lg:px-8">
      <div className="mb-5 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/admin/files"
            className="text-sm font-medium text-[var(--ink-muted)] hover:text-[var(--accent)]"
          >
            ← File Management
          </Link>
          <h1 className="mt-2 font-[family-name:var(--font-display)] text-2xl font-semibold text-[var(--ink)] sm:text-3xl">
            {project.name}
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            {formatBytes(project.storageBytes)} used
          </p>
        </div>
        <Link
          href={`/admin/projects/${project.id}`}
          className="inline-flex h-10 items-center rounded-xl border border-[var(--line)] px-4 text-sm font-medium hover:bg-[var(--surface-muted)]"
        >
          Project settings
        </Link>
      </div>

      <FileBrowser
        projectId={projectId}
        folderId={folderId}
        onStorageChange={() => void load()}
      />
    </div>
  );
}
