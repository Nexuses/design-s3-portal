"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { FileBrowser } from "@/components/admin/file-browser";
import { formatBytes } from "@/lib/format";
import type { ProjectDTO } from "@/lib/types";

type ProjectWorkspaceProps = {
  projectId: string;
  folderId?: string | null;
};

export function ProjectWorkspace({
  projectId,
  folderId = null,
}: ProjectWorkspaceProps) {
  const [project, setProject] = useState<ProjectDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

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

  async function rename() {
    if (!project) return;
    const next = window.prompt("Rename project", project.name);
    if (!next || next.trim() === project.name) return;
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/projects/${project.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: next }),
      });
      const json = (await response.json()) as {
        project?: ProjectDTO;
        error?: string;
      };
      if (!response.ok) {
        setMessage(json.error ?? "Rename failed.");
      } else if (json.project) {
        setProject(json.project);
      }
    } finally {
      setBusy(false);
    }
  }

  async function changeLogo(file: File | null) {
    if (!project || !file) return;
    setBusy(true);
    setMessage(null);
    try {
      const form = new FormData();
      form.append("logo", file);
      const response = await fetch(`/api/projects/${project.id}/logo`, {
        method: "POST",
        body: form,
      });
      const json = (await response.json()) as {
        project?: ProjectDTO;
        error?: string;
      };
      if (!response.ok) {
        setMessage(json.error ?? "Logo upload failed.");
      } else if (json.project) {
        setProject(json.project);
        setMessage("Logo updated.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function toggleSharing() {
    if (!project) return;
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/projects/${project.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sharingEnabled: !project.sharingEnabled }),
      });
      const json = (await response.json()) as {
        project?: ProjectDTO;
        error?: string;
      };
      if (!response.ok) {
        setMessage(json.error ?? "Unable to update sharing.");
      } else if (json.project) {
        setProject(json.project);
      }
    } finally {
      setBusy(false);
    }
  }

  async function copyShareLink() {
    if (!project?.sharingEnabled || !project.publicShareUrl) {
      setMessage("Enable sharing before copying the link.");
      return;
    }
    const absolute = project.publicShareUrl.startsWith("http")
      ? project.publicShareUrl
      : `${window.location.origin}${project.publicShareUrl}`;
    await navigator.clipboard.writeText(absolute);
    setMessage("Public link copied.");
  }

  async function removeProject() {
    if (!project) return;
    if (!window.confirm(`Delete “${project.name}”? This cannot be undone.`)) {
      return;
    }
    setBusy(true);
    const response = await fetch(`/api/projects/${project.id}`, {
      method: "DELETE",
    });
    if (response.ok) {
      window.location.href = "/admin/projects";
      return;
    }
    const json = (await response.json()) as { error?: string };
    setMessage(json.error ?? "Delete failed.");
    setBusy(false);
  }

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
          href="/admin/projects"
          className="mt-4 inline-flex text-sm font-medium text-[var(--accent)]"
        >
          Back to projects
        </Link>
      </div>
    );
  }

  const storagePct = Math.min(
    100,
    project.storageBytes > 0
      ? Math.max(8, (project.storageBytes / (5 * 1024 ** 3)) * 100)
      : 0,
  );

  return (
    <div className="animate-[fadeRise_400ms_ease-out] px-4 py-5 sm:px-6 sm:py-6 lg:px-8">
      <Link
        href="/admin/projects"
        className="text-sm font-medium text-[var(--ink-muted)] hover:text-[var(--accent)]"
      >
        ← Projects
      </Link>

      {message ? (
        <p className="mt-4 rounded-xl bg-[var(--accent-soft)] px-4 py-3 text-sm text-[var(--accent)]">
          {message}
        </p>
      ) : null}

      <div className="mt-4 grid gap-4 sm:gap-6 xl:grid-cols-[1.7fr_0.9fr]">
        <section className="rounded-2xl border border-[var(--line)] bg-white p-4 shadow-[var(--shadow-card)] sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-[var(--surface-muted)] sm:h-20 sm:w-20">
              {project.logoUrl ? (
                <Image
                  src={project.logoUrl}
                  alt=""
                  width={80}
                  height={80}
                  className="h-full w-full object-cover"
                  unoptimized
                />
              ) : (
                <span
                  className="h-10 w-10 rounded-xl"
                  style={{ background: "var(--brand-gradient)" }}
                />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="font-[family-name:var(--font-display)] text-2xl font-semibold text-[var(--ink)] sm:text-3xl">
                {project.name}
              </h1>
              <p className="mt-1 text-sm text-[var(--ink-muted)]">
                {project.slug}
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void rename()}
                  className="rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-medium hover:bg-[var(--surface-muted)] disabled:opacity-50"
                >
                  Rename
                </button>
                <label className="cursor-pointer rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-medium hover:bg-[var(--surface-muted)]">
                  Upload logo
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={busy}
                    onChange={(event) =>
                      void changeLogo(event.target.files?.[0] ?? null)
                    }
                  />
                </label>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void toggleSharing()}
                  className="rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-medium hover:bg-[var(--surface-muted)] disabled:opacity-50"
                >
                  {project.sharingEnabled ? "Disable sharing" : "Enable sharing"}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void copyShareLink()}
                  className="rounded-lg border border-[var(--line)] px-3 py-2 text-xs font-medium hover:bg-[var(--surface-muted)] disabled:opacity-50"
                >
                  Copy public link
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void removeProject()}
                  className="rounded-lg border border-[var(--danger)]/30 px-3 py-2 text-xs font-medium text-[var(--danger)] hover:bg-[var(--danger-soft)] disabled:opacity-50"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        </section>

        <aside className="rounded-2xl border border-[var(--line)] bg-white p-4 shadow-[var(--shadow-card)] sm:p-6">
          <h2 className="font-[family-name:var(--font-display)] text-lg font-semibold">
            Storage
          </h2>
          <p className="mt-2 text-2xl font-semibold text-[var(--ink)] sm:text-3xl">
            {formatBytes(project.storageBytes)}
          </p>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            Total S3 storage used by this project
          </p>
          <div className="mt-5 h-3 overflow-hidden rounded-full bg-[var(--surface-muted)]">
            <div
              className="h-full rounded-full"
              style={{
                width: `${storagePct}%`,
                background: "var(--brand-gradient)",
              }}
            />
          </div>
          <div className="mt-6 rounded-xl bg-[var(--surface-muted)] px-4 py-3 text-sm text-[var(--ink-muted)]">
            Sharing:{" "}
            <span className="font-medium text-[var(--ink)]">
              {project.sharingEnabled ? "Enabled" : "Disabled"}
            </span>
          </div>
        </aside>
      </div>

      <div className="mt-6">
        <FileBrowser
          projectId={projectId}
          folderId={folderId}
          onStorageChange={() => void load()}
        />
      </div>
    </div>
  );
}
