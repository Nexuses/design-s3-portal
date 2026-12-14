"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { formatBytes } from "@/lib/format";
import type { ProjectDTO } from "@/lib/types";

export function FilesHubClient() {
  const [projects, setProjects] = useState<ProjectDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");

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

  const filtered = projects.filter((project) =>
    project.name.toLowerCase().includes(query.trim().toLowerCase()),
  );

  return (
    <div className="animate-[fadeRise_400ms_ease-out] px-4 py-5 sm:px-6 sm:py-6 lg:px-8">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-[family-name:var(--font-display)] text-2xl font-semibold text-[var(--ink)] sm:text-3xl">
            File Management
          </h1>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            Choose a project to browse folders, upload files, and manage assets.
          </p>
        </div>
        <div className="relative w-full max-w-sm">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" strokeLinecap="round" />
            </svg>
          </span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search projects..."
            className="h-10 w-full rounded-xl border border-[var(--line)] bg-white pl-9 pr-3 text-sm outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)]"
          />
        </div>
      </div>

      {error ? (
        <p className="mb-4 rounded-xl bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--danger)]">
          {error}
        </p>
      ) : null}

      {loading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 3 }).map((_, index) => (
            <div
              key={index}
              className="h-28 animate-pulse rounded-2xl bg-[var(--surface-muted)]"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--line)] bg-white px-6 py-12 text-center">
          <p className="font-medium text-[var(--ink)]">No projects found</p>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            Create a project first, then manage its files here.
          </p>
          <Link
            href="/admin/projects"
            className="mt-4 inline-flex h-10 items-center rounded-xl bg-[var(--accent)] px-4 text-sm font-semibold text-white hover:bg-[var(--accent-hover)]"
          >
            Go to Projects
          </Link>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((project) => (
            <Link
              key={project.id}
              href={`/admin/files/${project.id}`}
              className="rounded-2xl border border-[var(--line)] bg-white p-4 shadow-[var(--shadow-card)] transition hover:-translate-y-0.5 hover:border-[var(--accent-soft)]"
            >
              <div className="flex items-start gap-3">
                <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-xl bg-[var(--surface-muted)]">
                  {project.logoUrl ? (
                    <Image
                      src={project.logoUrl}
                      alt=""
                      width={48}
                      height={48}
                      className="h-full w-full object-cover"
                      unoptimized
                    />
                  ) : (
                    <span
                      className="h-7 w-7 rounded-lg"
                      style={{ background: "var(--brand-gradient)" }}
                    />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="truncate font-semibold text-[var(--ink)]">
                    {project.name}
                  </p>
                  <p className="mt-1 text-sm text-[var(--ink-muted)]">
                    {formatBytes(project.storageBytes)} · Open files
                  </p>
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
