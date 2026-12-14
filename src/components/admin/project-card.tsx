"use client";

import Image from "next/image";
import Link from "next/link";
import { formatBytes } from "@/lib/format";
import type { ProjectDTO } from "@/lib/types";

type ProjectCardProps = {
  project: ProjectDTO;
};

export function ProjectCard({ project }: ProjectCardProps) {
  return (
    <Link
      href={`/admin/projects/${project.id}`}
      className="group rounded-2xl border border-[var(--line)] bg-white p-4 shadow-[var(--shadow-card)] transition hover:-translate-y-0.5 hover:border-[var(--accent-soft)]"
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
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-[var(--ink)] group-hover:text-[var(--accent)]">
            {project.name}
          </p>
          <p className="mt-1 text-sm text-[var(--ink-muted)]">
            {formatBytes(project.storageBytes)} used
          </p>
        </div>
      </div>
    </Link>
  );
}
