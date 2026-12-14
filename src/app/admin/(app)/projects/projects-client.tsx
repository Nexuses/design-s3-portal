"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { CreateProjectModal } from "@/components/admin/create-project-modal";
import { formatBytes } from "@/lib/format";
import type { ProjectDTO } from "@/lib/types";

export function ProjectsClient() {
  const [projects, setProjects] = useState<ProjectDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/projects");
      const json = (await response.json()) as {
        projects?: ProjectDTO[];
        error?: string;
      };
      if (!response.ok) {
        setError(json.error ?? "Unable to load projects.");
        setLoading(false);
        return;
      }
      setProjects(json.projects ?? []);
    } catch {
      setError("Unable to load projects.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function renameProject(project: ProjectDTO) {
    const next = window.prompt("Rename project", project.name);
    if (!next || next.trim() === project.name) return;
    setBusyId(project.id);
    setMessage(null);
    try {
      const response = await fetch(`/api/projects/${project.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: next }),
      });
      if (!response.ok) {
        const json = (await response.json()) as { error?: string };
        setMessage(json.error ?? "Rename failed.");
      } else {
        await load();
      }
    } finally {
      setBusyId(null);
    }
  }

  async function deleteProject(project: ProjectDTO) {
    if (!window.confirm(`Delete “${project.name}”? This cannot be undone.`)) {
      return;
    }
    setBusyId(project.id);
    setMessage(null);
    try {
      const response = await fetch(`/api/projects/${project.id}`, {
        method: "DELETE",
      });
      if (!response.ok) {
        const json = (await response.json()) as { error?: string };
        setMessage(json.error ?? "Delete failed.");
      } else {
        await load();
      }
    } finally {
      setBusyId(null);
    }
  }

  async function changeLogo(project: ProjectDTO, file: File | null) {
    if (!file) return;
    setBusyId(project.id);
    setMessage(null);
    try {
      const form = new FormData();
      form.append("logo", file);
      const response = await fetch(`/api/projects/${project.id}/logo`, {
        method: "POST",
        body: form,
      });
      if (!response.ok) {
        const json = (await response.json()) as { error?: string };
        setMessage(json.error ?? "Logo upload failed.");
      } else {
        await load();
      }
    } finally {
      setBusyId(null);
    }
  }

  async function toggleSharing(project: ProjectDTO) {
    setBusyId(project.id);
    setMessage(null);
    try {
      const response = await fetch(`/api/projects/${project.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sharingEnabled: !project.sharingEnabled }),
      });
      if (!response.ok) {
        const json = (await response.json()) as { error?: string };
        setMessage(json.error ?? "Unable to update sharing.");
      } else {
        await load();
      }
    } finally {
      setBusyId(null);
    }
  }

  async function copyShareLink(project: ProjectDTO) {
    if (!project.sharingEnabled || !project.publicShareUrl) {
      setMessage("Enable sharing before copying the link.");
      return;
    }
    const absolute =
      project.publicShareUrl.startsWith("http")
        ? project.publicShareUrl
        : `${window.location.origin}${project.publicShareUrl}`;
    await navigator.clipboard.writeText(absolute);
    setMessage("Public link copied.");
  }

  return (
    <div className="animate-[fadeRise_400ms_ease-out] px-4 py-5 sm:px-6 sm:py-6 lg:px-8">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-[family-name:var(--font-display)] text-2xl font-semibold text-[var(--ink)] sm:text-3xl">
            Projects
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            Create, rename, share, and manage project assets.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-[var(--accent)] px-5 text-sm font-semibold text-white hover:bg-[var(--accent-hover)] sm:w-auto"
        >
          + Create project
        </button>
      </div>

      {error ? (
        <p className="mb-4 rounded-xl bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--danger)]">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="mb-4 rounded-xl bg-[var(--accent-soft)] px-4 py-3 text-sm text-[var(--accent)]">
          {message}
        </p>
      ) : null}

      <div className="overflow-hidden rounded-2xl border border-[var(--line)] bg-white shadow-[var(--shadow-card)]">
        <div className="hidden grid-cols-[1.4fr_0.7fr_0.8fr_1.6fr] gap-3 border-b border-[var(--line)] px-5 py-3 text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)] lg:grid">
          <span>Project</span>
          <span>Storage</span>
          <span>Sharing</span>
          <span>Actions</span>
        </div>

        {loading ? (
          <div className="space-y-3 p-5">
            {Array.from({ length: 4 }).map((_, index) => (
              <div
                key={index}
                className="h-12 animate-pulse rounded-xl bg-[var(--surface-muted)]"
              />
            ))}
          </div>
        ) : projects.length === 0 ? (
          <p className="px-5 py-10 text-sm text-[var(--ink-muted)]">
            No projects yet. Create one to get started.
          </p>
        ) : (
          <ul>
            {projects.map((project) => (
              <li
                key={project.id}
                className="flex flex-col gap-3 border-b border-[var(--line)] px-4 py-4 last:border-b-0 sm:px-5 lg:grid lg:grid-cols-[1.4fr_0.7fr_0.8fr_1.6fr] lg:items-center"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[var(--surface-muted)]">
                    {project.logoUrl ? (
                      <Image
                        src={project.logoUrl}
                        alt=""
                        width={40}
                        height={40}
                        className="h-full w-full object-cover"
                        unoptimized
                      />
                    ) : (
                      <span
                        className="h-5 w-5 rounded-md"
                        style={{ background: "var(--brand-gradient)" }}
                      />
                    )}
                  </div>
                  <div className="min-w-0">
                    <Link
                      href={`/admin/projects/${project.id}`}
                      className="block truncate font-semibold text-[var(--ink)] hover:text-[var(--accent)]"
                    >
                      {project.name}
                    </Link>
                    <p className="truncate text-xs text-[var(--ink-muted)]">
                      {project.slug}
                      <span className="lg:hidden">
                        {" "}
                        · {formatBytes(project.storageBytes)} ·{" "}
                        {project.sharingEnabled ? "Shared" : "Private"}
                      </span>
                    </p>
                  </div>
                </div>

                <span className="hidden text-sm text-[var(--ink-muted)] lg:inline">
                  {formatBytes(project.storageBytes)}
                </span>

                <span className="hidden text-sm text-[var(--ink-muted)] lg:inline">
                  {project.sharingEnabled ? "Enabled" : "Off"}
                </span>

                <div className="flex flex-wrap gap-2">
                  <Link
                    href={`/admin/projects/${project.id}`}
                    className="rounded-lg border border-[var(--line)] px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--surface-muted)]"
                  >
                    Open
                  </Link>
                  <button
                    type="button"
                    disabled={busyId === project.id}
                    onClick={() => void renameProject(project)}
                    className="rounded-lg border border-[var(--line)] px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--surface-muted)] disabled:opacity-50"
                  >
                    Rename
                  </button>
                  <label className="cursor-pointer rounded-lg border border-[var(--line)] px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--surface-muted)]">
                    Logo
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      disabled={busyId === project.id}
                      onChange={(event) =>
                        void changeLogo(project, event.target.files?.[0] ?? null)
                      }
                    />
                  </label>
                  <button
                    type="button"
                    disabled={busyId === project.id}
                    onClick={() => void toggleSharing(project)}
                    className="rounded-lg border border-[var(--line)] px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--surface-muted)] disabled:opacity-50"
                  >
                    {project.sharingEnabled ? "Disable share" : "Enable share"}
                  </button>
                  <button
                    type="button"
                    disabled={busyId === project.id}
                    onClick={() => void copyShareLink(project)}
                    className="rounded-lg border border-[var(--line)] px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--surface-muted)] disabled:opacity-50"
                  >
                    Copy link
                  </button>
                  <button
                    type="button"
                    disabled={busyId === project.id}
                    onClick={() => void deleteProject(project)}
                    className="rounded-lg border border-[var(--danger)]/30 px-2.5 py-1.5 text-xs font-medium text-[var(--danger)] hover:bg-[var(--danger-soft)] disabled:opacity-50"
                  >
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <CreateProjectModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={() => void load()}
      />
    </div>
  );
}
