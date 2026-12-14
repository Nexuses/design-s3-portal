"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Breadcrumbs } from "@/components/admin/breadcrumbs";
import { FileRowMenu } from "@/components/admin/file-row-menu";
import { FileTypeIcon } from "@/components/admin/file-type-icon";
import { ImagePreviewModal } from "@/components/admin/image-preview-modal";
import { UploadZone } from "@/components/admin/upload-zone";
import {
  isImageFile,
  matchesTypeFilter,
  type FileTypeFilter,
} from "@/lib/file-icons";
import { formatBytes, formatDate } from "@/lib/format";
import type {
  BreadcrumbItem,
  FileDTO,
  FolderDTO,
} from "@/lib/types";

type BrowseData = {
  project: { id: string; name: string; storageBytes: number };
  folder: FolderDTO | null;
  folders: FolderDTO[];
  files: FileDTO[];
  breadcrumbs: BreadcrumbItem[];
};

type FileBrowserProps = {
  projectId: string;
  folderId: string | null;
  onStorageChange?: () => void;
};

type SortOption =
  | "recent"
  | "oldest"
  | "name-asc"
  | "name-desc"
  | "largest"
  | "smallest";

type ViewMode = "list" | "gallery";

type BrowserItem =
  | { type: "folder"; folder: FolderDTO; name: string; size: number; modified: string }
  | { type: "file"; file: FileDTO; name: string; size: number; modified: string };

const SORT_OPTIONS: Array<{ value: SortOption; label: string }> = [
  { value: "recent", label: "Recently Uploaded" },
  { value: "oldest", label: "Oldest First" },
  { value: "name-asc", label: "Name A–Z" },
  { value: "name-desc", label: "Name Z–A" },
  { value: "largest", label: "Largest First" },
  { value: "smallest", label: "Smallest First" },
];

const TYPE_FILTERS: Array<{ value: FileTypeFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "images", label: "Images" },
  { value: "videos", label: "Videos" },
  { value: "documents", label: "Documents" },
  { value: "svg", label: "SVG Icons" },
  { value: "pdfs", label: "PDFs" },
];

function downloadFromUrl(url: string, filename: string) {
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.target = "_blank";
  anchor.rel = "noreferrer";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

export function FileBrowser({
  projectId,
  folderId,
  onStorageChange,
}: FileBrowserProps) {
  const router = useRouter();
  const [data, setData] = useState<BrowseData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [query, setQuery] = useState("");
  const [sortOption, setSortOption] = useState<SortOption>("recent");
  const [typeFilter, setTypeFilter] = useState<FileTypeFilter>("all");
  const [view, setView] = useState<ViewMode>("list");
  const [showUpload, setShowUpload] = useState(false);
  const [preview, setPreview] = useState<{ src: string; alt: string } | null>(
    null,
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = folderId ? `?folderId=${encodeURIComponent(folderId)}` : "";
      const response = await fetch(`/api/projects/${projectId}/browse${qs}`);
      const json = (await response.json()) as BrowseData & { error?: string };
      if (!response.ok) {
        setError(json.error ?? "Unable to load folder.");
        setLoading(false);
        return;
      }
      setData(json);
    } catch {
      setError("Unable to load folder.");
    } finally {
      setLoading(false);
    }
  }, [projectId, folderId]);

  useEffect(() => {
    void load();
  }, [load]);

  const items = useMemo(() => {
    if (!data) return [] as BrowserItem[];
    const q = query.trim().toLowerCase();

    // Folders stay visible for "all" filter; type filters focus on matching files.
    const folderItems: BrowserItem[] =
      typeFilter === "all"
        ? data.folders
            .filter((folder) => !q || folder.name.toLowerCase().includes(q))
            .map((folder) => ({
              type: "folder" as const,
              folder,
              name: folder.name,
              size: 0,
              modified: folder.updatedAt,
            }))
        : [];

    const fileItems: BrowserItem[] = data.files
      .filter((file) => !q || file.name.toLowerCase().includes(q))
      .filter((file) => matchesTypeFilter(typeFilter, file.mimeType, file.name))
      .map((file) => ({
        type: "file" as const,
        file,
        name: file.name,
        size: file.size,
        modified: file.updatedAt || file.createdAt,
      }));

    const combined = [...folderItems, ...fileItems];
    combined.sort((a, b) => {
      if (typeFilter === "all" && a.type !== b.type) {
        return a.type === "folder" ? -1 : 1;
      }

      switch (sortOption) {
        case "name-asc":
          return a.name.localeCompare(b.name);
        case "name-desc":
          return b.name.localeCompare(a.name);
        case "largest":
          return b.size - a.size;
        case "smallest":
          return a.size - b.size;
        case "oldest":
          return (
            new Date(a.modified).getTime() - new Date(b.modified).getTime()
          );
        case "recent":
        default:
          return (
            new Date(b.modified).getTime() - new Date(a.modified).getTime()
          );
      }
    });
    return combined;
  }, [data, query, sortOption, typeFilter]);

  async function createFolder() {
    const name = window.prompt("Folder name");
    if (!name?.trim()) return;
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/projects/${projectId}/folders`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, parentId: folderId }),
      });
      const json = (await response.json()) as { error?: string };
      if (!response.ok) setMessage(json.error ?? "Could not create folder.");
      else await load();
    } finally {
      setBusy(false);
    }
  }

  async function renameFolder(folder: FolderDTO) {
    const name = window.prompt("Rename folder", folder.name);
    if (!name || name.trim() === folder.name) return;
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/folders/${folder.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const json = (await response.json()) as { error?: string };
      if (!response.ok) setMessage(json.error ?? "Rename failed.");
      else await load();
    } finally {
      setBusy(false);
    }
  }

  async function deleteFolder(folder: FolderDTO) {
    if (
      !window.confirm(
        `Delete “${folder.name}” and all of its contents? This cannot be undone.`,
      )
    ) {
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/folders/${folder.id}`, {
        method: "DELETE",
      });
      const json = (await response.json()) as { error?: string };
      if (!response.ok) {
        setMessage(json.error ?? "Delete failed.");
        return;
      }

      setMessage(`Folder “${folder.name}” deleted.`);
      onStorageChange?.();

      // If we deleted the folder currently open, go back to parent/root.
      if (folderId === folder.id) {
        const parentId = folder.parentId;
        router.replace(
          parentId
            ? `/admin/files/${projectId}/f/${parentId}`
            : `/admin/files/${projectId}`,
        );
        return;
      }

      await load();
    } finally {
      setBusy(false);
    }
  }

  async function copyFolderLink(folder: FolderDTO) {
    if (!folder.sharingEnabled || !folder.publicShareUrl) {
      setMessage("Enable folder sharing first to copy a public link.");
      return;
    }
    const absolute = folder.publicShareUrl.startsWith("http")
      ? folder.publicShareUrl
      : `${window.location.origin}${folder.publicShareUrl}`;
    await navigator.clipboard.writeText(absolute);
    setMessage("Sharing link copied.");
  }

  async function setFolderSharingEnabled(folder: FolderDTO, enabled: boolean) {
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/folders/${folder.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sharingEnabled: enabled }),
      });
      const json = (await response.json()) as {
        folder?: FolderDTO;
        error?: string;
      };
      if (!response.ok || !json.folder) {
        setMessage(json.error ?? "Unable to update sharing.");
        return;
      }
      setMessage(enabled ? "Folder sharing enabled." : "Folder sharing disabled.");
      await load();
      if (enabled && json.folder.publicShareUrl) {
        await copyFolderLink(json.folder);
      }
    } finally {
      setBusy(false);
    }
  }

  async function regenerateFolderShare(folder: FolderDTO) {
    if (
      !window.confirm(
        "Regenerate this sharing link? The old token URL will stop working. The slug URL stays the same.",
      )
    ) {
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/folders/${folder.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ regenerateShareLink: true }),
      });
      const json = (await response.json()) as {
        folder?: FolderDTO;
        error?: string;
      };
      if (!response.ok || !json.folder) {
        setMessage(json.error ?? "Unable to regenerate link.");
        return;
      }
      await load();
      await copyFolderLink(json.folder);
      setMessage("Sharing link regenerated and copied.");
    } finally {
      setBusy(false);
    }
  }

  async function renameFileItem(file: FileDTO) {
    const name = window.prompt("Rename file", file.name);
    if (!name || name.trim() === file.name) return;
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/files/${file.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const json = (await response.json()) as { error?: string };
      if (!response.ok) setMessage(json.error ?? "Rename failed.");
      else {
        setMessage("File renamed.");
        await load();
      }
    } finally {
      setBusy(false);
    }
  }

  async function deleteFileItem(file: FileDTO) {
    if (!window.confirm(`Delete “${file.name}”? This cannot be undone.`)) {
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/files/${file.id}`, {
        method: "DELETE",
      });
      const json = (await response.json()) as { error?: string };
      if (!response.ok) {
        setMessage(json.error ?? "Delete failed.");
        return;
      }
      setMessage(`File “${file.name}” deleted.`);
      await load();
      onStorageChange?.();
    } finally {
      setBusy(false);
    }
  }

  async function copyFileLink(file: FileDTO) {
    await navigator.clipboard.writeText(file.s3Url);
    setMessage("File link copied.");
  }

  const currentTitle =
    data?.breadcrumbs[data.breadcrumbs.length - 1]?.name ?? "Files";

  return (
    <section className="rounded-2xl border border-[var(--line)] bg-white p-4 shadow-[var(--shadow-card)] sm:p-6">
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <h2 className="font-[family-name:var(--font-display)] text-lg font-semibold text-[var(--ink)] sm:text-xl">
              {currentTitle}
            </h2>
            {data ? (
              <div className="mt-2 overflow-x-auto">
                <Breadcrumbs items={data.breadcrumbs} />
              </div>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-0 w-full flex-1 sm:min-w-[200px] sm:max-w-xs">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]">
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-3.5-3.5" strokeLinecap="round" />
                </svg>
              </span>
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search in this folder..."
                className="h-10 w-full rounded-xl border border-[var(--line)] bg-white pl-9 pr-3 text-sm outline-none transition focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)]"
              />
            </div>

            <label className="flex h-10 items-center gap-2 rounded-xl border border-[var(--line)] bg-white px-3 text-sm text-[var(--ink-muted)]">
              <span className="hidden sm:inline">Sort</span>
              <select
                value={sortOption}
                onChange={(event) =>
                  setSortOption(event.target.value as SortOption)
                }
                className="max-w-[180px] bg-transparent font-medium text-[var(--ink)] outline-none"
                aria-label="Sort files"
              >
                {SORT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              disabled={busy || loading}
              onClick={() => void createFolder()}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--line)] bg-white px-3 text-sm font-medium hover:bg-[var(--surface-muted)] disabled:opacity-50"
            >
              + New Folder
            </button>
            <button
              type="button"
              onClick={() => setShowUpload((value) => !value)}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[var(--accent)] px-3 text-sm font-semibold text-white hover:bg-[var(--accent-hover)]"
            >
              Upload
            </button>

            <div className="inline-flex overflow-hidden rounded-xl border border-[var(--line)]">
              <button
                type="button"
                aria-label="List view"
                onClick={() => setView("list")}
                className={`px-3 py-2 ${view === "list" ? "bg-[var(--accent-soft)] text-[var(--accent)]" : "text-[var(--ink-muted)] hover:bg-[var(--surface-muted)]"}`}
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M8 7h12M8 12h12M8 17h12M4 7h.01M4 12h.01M4 17h.01" strokeLinecap="round" />
                </svg>
              </button>
              <button
                type="button"
                aria-label="Gallery view"
                onClick={() => setView("gallery")}
                className={`px-3 py-2 ${view === "gallery" ? "bg-[var(--accent-soft)] text-[var(--accent)]" : "text-[var(--ink-muted)] hover:bg-[var(--surface-muted)]"}`}
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <rect x="4" y="4" width="7" height="7" rx="1.5" />
                  <rect x="13" y="4" width="7" height="7" rx="1.5" />
                  <rect x="4" y="13" width="7" height="7" rx="1.5" />
                  <rect x="13" y="13" width="7" height="7" rx="1.5" />
                </svg>
              </button>
            </div>
          </div>
        </div>

        <div className="-mx-1 flex items-center gap-2 overflow-x-auto px-1 pb-1 text-sm [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <span className="shrink-0 text-[var(--ink-muted)]">Filter:</span>
          {TYPE_FILTERS.map((filter) => (
            <button
              key={filter.value}
              type="button"
              onClick={() => setTypeFilter(filter.value)}
              className={`shrink-0 rounded-full px-3 py-1 ${
                typeFilter === filter.value
                  ? "bg-[var(--accent-soft)] font-medium text-[var(--accent)]"
                  : "bg-[var(--surface-muted)] text-[var(--ink-muted)] hover:text-[var(--ink)]"
              }`}
            >
              {filter.label}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <p className="mt-4 rounded-xl bg-[var(--danger-soft)] px-4 py-3 text-sm text-[var(--danger)]">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="mt-4 rounded-xl bg-[var(--accent-soft)] px-4 py-3 text-sm text-[var(--accent)]">
          {message}
        </p>
      ) : null}

      {showUpload ? (
        <div className="mt-4">
          <UploadZone
            projectId={projectId}
            folderId={folderId}
            onUploaded={() => {
              void load();
              onStorageChange?.();
              setMessage("Upload complete.");
            }}
          />
        </div>
      ) : null}

      {loading ? (
        <div className="mt-6 space-y-2">
          {Array.from({ length: 5 }).map((_, index) => (
            <div
              key={index}
              className="h-12 animate-pulse rounded-xl bg-[var(--surface-muted)]"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <p className="mt-8 text-sm text-[var(--ink-muted)]">
          {query || typeFilter !== "all"
            ? "No items match your search or filter in this folder."
            : "This folder is empty. Create a folder or upload files."}
        </p>
      ) : view === "list" ? (
        <div className="mt-5 rounded-xl border border-[var(--line)]">
          <div className="hidden grid-cols-[minmax(0,1.4fr)_0.55fr_0.75fr_minmax(120px,0.8fr)] gap-3 rounded-t-xl border-b border-[var(--line)] bg-[var(--surface-muted)]/40 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)] md:grid">
            <span>Name</span>
            <span>Size</span>
            <span>Modified</span>
            <span className="text-right">Actions</span>
          </div>
          <ul className="relative">
            {items.map((item) =>
              item.type === "folder" ? (
                <li
                  key={`folder-${item.folder.id}`}
                  className="flex items-center gap-3 border-b border-[var(--line)] px-3 py-3.5 last:border-b-0 sm:px-4 md:grid md:grid-cols-[minmax(0,1.4fr)_0.55fr_0.75fr_minmax(120px,0.8fr)]"
                >
                  <Link
                    href={`/admin/files/${projectId}/f/${item.folder.id}`}
                    className="flex min-w-0 flex-1 items-center gap-3 font-medium text-[var(--ink)] hover:text-[var(--accent)]"
                  >
                    <FileTypeIcon kind="folder" />
                    <span className="min-w-0">
                      <span className="block truncate">{item.folder.name}</span>
                      <span className="mt-0.5 block text-xs text-[var(--ink-muted)] md:hidden">
                        {formatDate(item.folder.updatedAt)}
                        {item.folder.sharingEnabled ? " · Shared" : ""}
                      </span>
                    </span>
                    {item.folder.sharingEnabled ? (
                      <span className="hidden rounded-md bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--accent)] md:inline">
                        Shared
                      </span>
                    ) : null}
                  </Link>
                  <span className="hidden text-sm text-[var(--ink-muted)] md:inline">
                    —
                  </span>
                  <span className="hidden text-sm text-[var(--ink-muted)] md:inline">
                    {formatDate(item.folder.updatedAt)}
                  </span>
                  <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                    <FileRowMenu
                      disabled={busy}
                      sharingEnabled={item.folder.sharingEnabled}
                      onRename={() => void renameFolder(item.folder)}
                      onEnableSharing={() =>
                        void setFolderSharingEnabled(item.folder, true)
                      }
                      onDisableSharing={() =>
                        void setFolderSharingEnabled(item.folder, false)
                      }
                      onCopyShareLink={() => void copyFolderLink(item.folder)}
                      onRegenerateShareLink={() =>
                        void regenerateFolderShare(item.folder)
                      }
                      onDelete={() => void deleteFolder(item.folder)}
                    />
                  </div>
                </li>
              ) : (
                <li
                  key={`file-${item.file.id}`}
                  className="flex items-center gap-3 border-b border-[var(--line)] px-3 py-3.5 last:border-b-0 sm:px-4 md:grid md:grid-cols-[minmax(0,1.4fr)_0.55fr_0.75fr_minmax(120px,0.8fr)]"
                >
                  <button
                    type="button"
                    className="flex min-w-0 flex-1 items-center gap-3 text-left font-medium text-[var(--ink)] hover:text-[var(--accent)]"
                    onClick={() => {
                      if (isImageFile(item.file.mimeType, item.file.name)) {
                        setPreview({
                          src: item.file.s3Url,
                          alt: item.file.name,
                        });
                      } else {
                        window.open(item.file.s3Url, "_blank", "noreferrer");
                      }
                    }}
                  >
                    {isImageFile(item.file.mimeType, item.file.name) ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={item.file.s3Url}
                        alt=""
                        className="h-8 w-8 shrink-0 rounded-lg object-cover"
                      />
                    ) : (
                      <FileTypeIcon
                        mimeType={item.file.mimeType}
                        name={item.file.name}
                      />
                    )}
                    <span className="min-w-0">
                      <span className="block truncate">{item.file.name}</span>
                      <span className="mt-0.5 block text-xs text-[var(--ink-muted)] md:hidden">
                        {formatBytes(item.file.size)} ·{" "}
                        {formatDate(item.file.updatedAt || item.file.createdAt)}
                      </span>
                    </span>
                  </button>
                  <span className="hidden text-sm text-[var(--ink-muted)] md:inline">
                    {formatBytes(item.file.size)}
                  </span>
                  <span className="hidden text-sm text-[var(--ink-muted)] md:inline">
                    {formatDate(item.file.updatedAt || item.file.createdAt)}
                  </span>
                  <div className="flex shrink-0 flex-wrap items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => void copyFileLink(item.file)}
                      className="rounded-lg px-2 py-1.5 text-xs font-medium text-[var(--accent)] hover:bg-[var(--accent-soft)]"
                    >
                      <span className="sm:hidden">Copy</span>
                      <span className="hidden sm:inline">Copy Link</span>
                    </button>
                    <FileRowMenu
                      disabled={busy}
                      onRename={() => void renameFileItem(item.file)}
                      onDownload={() =>
                        downloadFromUrl(item.file.s3Url, item.file.name)
                      }
                      onDelete={() => void deleteFileItem(item.file)}
                    />
                  </div>
                </li>
              ),
            )}
          </ul>
        </div>
      ) : (
        <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {items.map((item) =>
            item.type === "folder" ? (
              <div
                key={`folder-card-${item.folder.id}`}
                className="rounded-2xl border border-[var(--line)] bg-white p-4 shadow-sm"
              >
                <Link
                  href={`/admin/files/${projectId}/f/${item.folder.id}`}
                  className="flex flex-col items-start gap-3"
                >
                  <FileTypeIcon kind="folder" size="lg" />
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{item.folder.name}</p>
                    <p className="mt-1 text-xs text-[var(--ink-muted)]">
                      {formatDate(item.folder.updatedAt)}
                    </p>
                  </div>
                </Link>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <span className="text-xs text-[var(--ink-muted)]">
                    {item.folder.sharingEnabled ? "Sharing on" : "Private"}
                  </span>
                  <FileRowMenu
                    disabled={busy}
                    sharingEnabled={item.folder.sharingEnabled}
                    onRename={() => void renameFolder(item.folder)}
                    onEnableSharing={() =>
                      void setFolderSharingEnabled(item.folder, true)
                    }
                    onDisableSharing={() =>
                      void setFolderSharingEnabled(item.folder, false)
                    }
                    onCopyShareLink={() => void copyFolderLink(item.folder)}
                    onRegenerateShareLink={() =>
                      void regenerateFolderShare(item.folder)
                    }
                    onDelete={() => void deleteFolder(item.folder)}
                  />
                </div>
              </div>
            ) : (
              <div
                key={`file-card-${item.file.id}`}
                className="rounded-2xl border border-[var(--line)] bg-white p-3 shadow-sm"
              >
                <button
                  type="button"
                  className="block w-full overflow-hidden rounded-xl bg-[var(--surface-muted)]"
                  onClick={() => {
                    if (isImageFile(item.file.mimeType, item.file.name)) {
                      setPreview({
                        src: item.file.s3Url,
                        alt: item.file.name,
                      });
                    } else {
                      window.open(item.file.s3Url, "_blank", "noreferrer");
                    }
                  }}
                >
                  {isImageFile(item.file.mimeType, item.file.name) ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.file.s3Url}
                      alt={item.file.name}
                      className="aspect-[4/3] w-full object-cover"
                    />
                  ) : (
                    <div className="flex aspect-[4/3] items-center justify-center">
                      <FileTypeIcon
                        mimeType={item.file.mimeType}
                        name={item.file.name}
                        size="lg"
                      />
                    </div>
                  )}
                </button>
                <div className="mt-3 min-w-0 px-1">
                  <p className="truncate text-sm font-semibold">{item.file.name}</p>
                  <p className="mt-1 text-xs text-[var(--ink-muted)]">
                    {formatBytes(item.file.size)} ·{" "}
                    {formatDate(item.file.updatedAt || item.file.createdAt)}
                  </p>
                </div>
                <div className="mt-2 flex items-center justify-between gap-2 px-1">
                  <button
                    type="button"
                    onClick={() => void copyFileLink(item.file)}
                    className="text-xs font-medium text-[var(--accent)]"
                  >
                    Copy Link
                  </button>
                  <FileRowMenu
                    disabled={busy}
                    onRename={() => void renameFileItem(item.file)}
                    onDownload={() =>
                      downloadFromUrl(item.file.s3Url, item.file.name)
                    }
                    onDelete={() => void deleteFileItem(item.file)}
                  />
                </div>
              </div>
            ),
          )}
        </div>
      )}

      <ImagePreviewModal
        open={Boolean(preview)}
        src={preview?.src ?? null}
        alt={preview?.alt}
        onClose={() => setPreview(null)}
      />
    </section>
  );
}
