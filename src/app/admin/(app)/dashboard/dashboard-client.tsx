"use client";

import { useCallback, useEffect, useState } from "react";
import { CreateProjectModal } from "@/components/admin/create-project-modal";
import { ProjectCard } from "@/components/admin/project-card";
import { formatBytes, formatDate } from "@/lib/format";
import type { FileDTO, ProjectDTO } from "@/lib/types";

type DashboardData = {
  totals: {
    projects: number;
    files: number;
    storageBytes: number;
  };
  projects: ProjectDTO[];
  recentUploads: FileDTO[];
};

export function DashboardClient() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [query, setQuery] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/dashboard");
      const json = (await response.json()) as DashboardData & { error?: string };
      if (!response.ok) {
        setError(json.error ?? "Unable to load dashboard.");
        setLoading(false);
        return;
      }
      setData(json);
    } catch {
      setError("Unable to load dashboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredProjects =
    data?.projects.filter((project) =>
      project.name.toLowerCase().includes(query.trim().toLowerCase()),
    ) ?? [];

  return (
    <div className="animate-[fadeRise_400ms_ease-out] px-4 py-5 sm:px-6 sm:py-6 lg:px-8">
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full max-w-xl">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]">
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" strokeLinecap="round" />
            </svg>
          </span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search projects"
            className="h-11 w-full rounded-xl border border-[var(--line)] bg-white pl-10 pr-4 text-sm outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)]"
          />
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex h-11 w-full items-center justify-center rounded-xl bg-[var(--accent)] px-5 text-sm font-semibold text-white transition hover:bg-[var(--accent-hover)] sm:w-auto"
        >
          + Create New
        </button>
      </div>

      {error ? (
        <p className="mb-4 rounded-xl bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--danger)]">
          {error}
        </p>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { label: "Total Projects", value: data?.totals.projects ?? 0 },
          { label: "Total Files", value: data?.totals.files ?? 0 },
          {
            label: "Total Storage",
            value: formatBytes(data?.totals.storageBytes ?? 0),
          },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-2xl border border-[var(--line)] bg-white p-5 shadow-[var(--shadow-card)]"
          >
            <p className="text-sm text-[var(--ink-muted)]">{stat.label}</p>
            <p className="mt-2 font-[family-name:var(--font-display)] text-3xl font-semibold text-[var(--ink)]">
              {loading ? "…" : stat.value}
            </p>
          </div>
        ))}
      </div>

      <section className="mt-8">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-[family-name:var(--font-display)] text-xl font-semibold">
            Projects
          </h2>
        </div>
        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <div
                key={index}
                className="h-24 animate-pulse rounded-2xl bg-[var(--surface-muted)]"
              />
            ))}
          </div>
        ) : filteredProjects.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--line)] bg-white px-6 py-12 text-center">
            <p className="font-medium text-[var(--ink)]">No projects yet</p>
            <p className="mt-1 text-sm text-[var(--ink-muted)]">
              Create your first project to start organizing assets.
            </p>
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="mt-4 inline-flex h-10 items-center rounded-xl bg-[var(--accent)] px-4 text-sm font-semibold text-white hover:bg-[var(--accent-hover)]"
            >
              Create project
            </button>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {filteredProjects.map((project) => (
              <ProjectCard key={project.id} project={project} />
            ))}
          </div>
        )}
      </section>

      <section className="mt-8">
        <h2 className="mb-4 font-[family-name:var(--font-display)] text-xl font-semibold">
          Recent Uploads
        </h2>
        <div className="overflow-hidden rounded-2xl border border-[var(--line)] bg-white shadow-[var(--shadow-card)]">
          <div className="hidden grid-cols-[1.5fr_1fr_0.7fr_0.9fr] gap-3 border-b border-[var(--line)] px-5 py-3 text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)] md:grid">
            <span>Name</span>
            <span>Project</span>
            <span>Size</span>
            <span>Uploaded</span>
          </div>
          {loading ? (
            <div className="space-y-3 p-5">
              {Array.from({ length: 3 }).map((_, index) => (
                <div
                  key={index}
                  className="h-8 animate-pulse rounded bg-[var(--surface-muted)]"
                />
              ))}
            </div>
          ) : (data?.recentUploads.length ?? 0) === 0 ? (
            <p className="px-5 py-8 text-sm text-[var(--ink-muted)]">
              No uploads yet. Files will appear here once you add assets to a project.
            </p>
          ) : (
            <ul>
              {data!.recentUploads.map((file) => (
                <li
                  key={file.id}
                  className="flex flex-col gap-1 border-b border-[var(--line)] px-4 py-3 text-sm last:border-b-0 sm:px-5 md:grid md:grid-cols-[1.5fr_1fr_0.7fr_0.9fr] md:items-center md:gap-3"
                >
                  <a
                    href={file.s3Url}
                    target="_blank"
                    rel="noreferrer"
                    className="truncate font-medium text-[var(--ink)] hover:text-[var(--accent)]"
                  >
                    {file.name}
                  </a>
                  <span className="truncate text-[var(--ink-muted)]">
                    {file.projectName ?? "—"}
                  </span>
                  <span className="text-[var(--ink-muted)]">
                    {formatBytes(file.size)}
                    <span className="md:hidden">
                      {" "}
                      · {formatDate(file.createdAt)}
                    </span>
                  </span>
                  <span className="hidden text-[var(--ink-muted)] md:inline">
                    {formatDate(file.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <CreateProjectModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={() => void load()}
      />
    </div>
  );
}
