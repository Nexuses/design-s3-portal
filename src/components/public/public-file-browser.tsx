"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BrandLogo } from "@/components/brand-logo";
import { FileTypeIcon } from "@/components/admin/file-type-icon";
import { ImagePreviewModal } from "@/components/admin/image-preview-modal";
import { PublicItemMenu } from "@/components/public/public-item-menu";
import { isImageFile } from "@/lib/file-icons";
import { formatBytes, formatDate } from "@/lib/format";
import type {
  BreadcrumbItem,
  FileDTO,
  FolderDTO,
} from "@/lib/types";

type ShareBrowseData = {
  root: FolderDTO;
  folder: FolderDTO;
  folders: FolderDTO[];
  files: FileDTO[];
  breadcrumbs: BreadcrumbItem[];
  shareUrl: string;
  jsonUrl?: string;
  shareKey?: string;
  error?: string;
};

type ShareKind = "folder" | "project";

type PublicFileBrowserProps = {
  shareKey: string;
  folderId?: string | null;
  shareKind?: ShareKind;
};

type SortOption = "recent" | "oldest" | "name-asc" | "name-desc" | "largest" | "smallest";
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

export function PublicFileBrowser({
  shareKey,
  folderId = null,
  shareKind = "folder",
}: PublicFileBrowserProps) {
  const [data, setData] = useState<ShareBrowseData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [sortOption, setSortOption] = useState<SortOption>("name-asc");
  const [view, setView] = useState<ViewMode>("gallery");
  const [preview, setPreview] = useState<{ src: string; alt: string } | null>(
    null,
  );
  const apiBase =
    shareKind === "project"
      ? `/api/share/p/${encodeURIComponent(shareKey)}`
      : `/api/share/f/${encodeURIComponent(shareKey)}`;
  const pageBase =
    shareKind === "project"
      ? `/share/p/${encodeURIComponent(shareKey)}`
      : `/share/${encodeURIComponent(shareKey)}`;

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = folderId ? `?folderId=${encodeURIComponent(folderId)}` : "";
      const response = await fetch(`${apiBase}/browse${qs}`);
      const json = (await response.json()) as ShareBrowseData;
      if (!response.ok) {
        setError(json.error ?? "Unable to open shared folder.");
        setLoading(false);
        return;
      }
      setData(json);
    } catch {
      setError("Unable to open shared folder.");
    } finally {
      setLoading(false);
    }
  }, [apiBase, folderId]);

  useEffect(() => {
    void load();
  }, [load]);

  const items = useMemo(() => {
    if (!data) return [] as BrowserItem[];
    const q = query.trim().toLowerCase();

    const folderItems: BrowserItem[] = data.folders
      .filter((folder) => !q || folder.name.toLowerCase().includes(q))
      .map((folder) => ({
        type: "folder" as const,
        folder,
        name: folder.name,
        size: 0,
        modified: folder.updatedAt,
      }));

    const fileItems: BrowserItem[] = data.files
      .filter((file) => !q || file.name.toLowerCase().includes(q))
      .map((file) => ({
        type: "file" as const,
        file,
        name: file.name,
        size: file.size,
        modified: file.updatedAt || file.createdAt,
      }));

    const combined = [...folderItems, ...fileItems];
    combined.sort((a, b) => {
      if (a.type !== b.type) return a.type === "folder" ? -1 : 1;
      switch (sortOption) {
        case "name-desc":
          return b.name.localeCompare(a.name);
        case "largest":
          return b.size - a.size;
        case "smallest":
          return a.size - b.size;
        case "oldest":
          return new Date(a.modified).getTime() - new Date(b.modified).getTime();
        case "recent":
          return new Date(b.modified).getTime() - new Date(a.modified).getTime();
        case "name-asc":
        default:
          return a.name.localeCompare(b.name);
      }
    });
    return combined;
  }, [data, query, sortOption]);

  async function copyText(value: string, success: string) {
    await navigator.clipboard.writeText(value);
    setMessage(success);
  }

  function folderHref(id: string) {
    return `${pageBase}/f/${id}`;
  }

  function downloadFolder(targetFolderId: string) {
    window.location.href = `${apiBase}/download?folderId=${encodeURIComponent(targetFolderId)}`;
  }

  if (loading) {
    return (
      <main className="min-h-full flex-1 bg-[var(--surface)] px-4 py-8 sm:px-8">
        <div className="mx-auto max-w-6xl">
          <div className="h-12 w-48 animate-pulse rounded-xl bg-[var(--surface-muted)]" />
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }).map((_, index) => (
              <div
                key={index}
                className="aspect-[4/3] animate-pulse rounded-2xl bg-[var(--surface-muted)]"
              />
            ))}
          </div>
        </div>
      </main>
    );
  }

  if (error || !data) {
    return (
      <main className="flex min-h-full flex-1 items-center justify-center bg-[var(--surface)] px-6 py-16">
        <div className="w-full max-w-md rounded-2xl border border-[var(--line)] bg-white p-8 text-center shadow-[var(--shadow-card)]">
          <BrandLogo width={160} height={40} />
          <h1 className="mt-6 font-[family-name:var(--font-display)] text-2xl font-semibold">
            Link unavailable
          </h1>
          <p className="mt-2 text-sm text-[var(--ink-muted)]">
            {error ?? "This share link is invalid or sharing has been disabled."}
          </p>
        </div>
      </main>
    );
  }

  const currentTitle = data.folder.name;

  return (
    <main className="min-h-full flex-1 bg-[var(--surface)]">
      <header className="sticky top-0 z-30 border-b border-[var(--line)] bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <BrandLogo width={140} height={34} />
          <div className="relative w-full max-w-xl">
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
              className="h-11 w-full rounded-full border border-[var(--line)] bg-[var(--surface)] pl-9 pr-4 text-sm outline-none focus:border-[var(--accent)] focus:ring-2 focus:ring-[var(--accent-soft)]"
            />
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-8">
        <div className="rounded-3xl border border-[var(--line)] bg-white p-4 shadow-[var(--shadow-card)] sm:p-6">
        <div className="flex flex-col gap-4">
          <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1 overflow-x-auto text-sm">
            {data.breadcrumbs.map((crumb: BreadcrumbItem, index) => {
              const isLast = index === data.breadcrumbs.length - 1;
              return (
                <span key={`${crumb.href}-${crumb.id}`} className="flex items-center gap-1">
                  {index > 0 ? <span className="text-[var(--ink-muted)]">/</span> : null}
                  {isLast ? (
                    <span className="font-semibold text-[var(--ink)]">{crumb.name}</span>
                  ) : (
                    <Link href={crumb.href} className="text-[var(--ink-muted)] hover:text-[var(--accent)]">
                      {crumb.name}
                    </Link>
                  )}
                </span>
              );
            })}
          </nav>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--ink-muted)]">
                {shareKind === "project" ? "Shared project" : "Shared folder"}
              </p>
              <h1 className="mt-1 font-[family-name:var(--font-display)] text-2xl font-semibold tracking-tight text-[var(--ink)] sm:text-3xl">
                {currentTitle}
              </h1>
            </div>

            <div className="flex flex-wrap items-center gap-2">
            <label className="flex h-9 items-center gap-2 rounded-full border border-[var(--line)] bg-[var(--surface)] px-3 text-sm text-[var(--ink-muted)]">
              <span className="hidden sm:inline">Sort</span>
              <select
                value={sortOption}
                onChange={(event) => setSortOption(event.target.value as SortOption)}
                className="max-w-[160px] bg-transparent font-medium text-[var(--ink)] outline-none"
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
              onClick={() => downloadFolder(data.folder.id)}
              className="inline-flex h-9 items-center rounded-full border border-[var(--line)] bg-[var(--surface)] px-3 text-sm font-medium hover:bg-[var(--surface-muted)]"
            >
              <span className="sm:hidden">Download</span>
              <span className="hidden sm:inline">Download folder</span>
            </button>
            <button
              type="button"
              onClick={() =>
                void copyText(
                  data.shareUrl.startsWith("http")
                    ? data.shareUrl
                    : `${window.location.origin}${data.shareUrl}`,
                  "Folder link copied.",
                )
              }
              className="inline-flex h-9 items-center rounded-full border border-[var(--line)] bg-[var(--surface)] px-3 text-sm font-medium hover:bg-[var(--surface-muted)]"
            >
              <span className="sm:hidden">Copy link</span>
              <span className="hidden sm:inline">Copy folder link</span>
            </button>
            {data.jsonUrl ? (
              <a
                href={data.jsonUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex h-9 items-center rounded-full border border-[var(--line)] bg-[var(--surface)] px-3 text-sm font-medium hover:bg-[var(--surface-muted)]"
              >
                <span className="sm:hidden">JSON</span>
                <span className="hidden sm:inline">JSON feed</span>
              </a>
            ) : null}

            <div className="ml-auto inline-flex overflow-hidden rounded-full border border-[var(--line)] bg-[var(--surface)] sm:ml-0">
              <button
                type="button"
                aria-label="List view"
                onClick={() => setView("list")}
                className={`px-3 py-2 ${view === "list" ? "bg-[var(--accent-soft)] text-[var(--accent)]" : "text-[var(--ink-muted)]"}`}
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M8 7h12M8 12h12M8 17h12M4 7h.01M4 12h.01M4 17h.01" strokeLinecap="round" />
                </svg>
              </button>
              <button
                type="button"
                aria-label="Gallery view"
                onClick={() => setView("gallery")}
                className={`px-3 py-2 ${view === "gallery" ? "bg-[var(--accent-soft)] text-[var(--accent)]" : "text-[var(--ink-muted)]"}`}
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
        </div>

        {message ? (
          <p className="mt-3 rounded-xl bg-[var(--accent-soft)] px-4 py-2 text-sm text-[var(--accent)]">
            {message}
          </p>
        ) : null}

        {items.length === 0 ? (
          <p className="mt-10 text-sm text-[var(--ink-muted)]">
            {query
              ? "No items match your search in this folder."
              : "This shared folder is empty."}
          </p>
        ) : view === "list" ? (
          <div className="mt-5 overflow-hidden rounded-2xl border border-[var(--line)] bg-[var(--surface)]/40">
            <div className="hidden grid-cols-[minmax(0,1.6fr)_0.6fr_0.8fr_0.7fr] gap-3 border-b border-[var(--line)] bg-[var(--surface-muted)]/50 px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)] md:grid">
              <span>Name</span>
              <span>Size</span>
              <span>Modified</span>
              <span className="text-right">Actions</span>
            </div>
            <ul>
              {items.map((item) =>
                item.type === "folder" ? (
                  <li
                    key={`folder-${item.folder.id}`}
                    className="flex items-center gap-3 border-b border-[var(--line)] px-3 py-3.5 last:border-b-0 sm:px-4 md:grid md:grid-cols-[minmax(0,1.6fr)_0.6fr_0.8fr_0.7fr]"
                  >
                    <Link
                      href={folderHref(item.folder.id)}
                      className="flex min-w-0 flex-1 items-center gap-3 font-medium hover:text-[var(--accent)]"
                    >
                      <FileTypeIcon kind="folder" />
                      <span className="min-w-0">
                        <span className="block truncate">{item.folder.name}</span>
                        <span className="mt-0.5 block text-xs text-[var(--ink-muted)] md:hidden">
                          {formatDate(item.folder.updatedAt)}
                        </span>
                      </span>
                    </Link>
                    <span className="hidden text-sm text-[var(--ink-muted)] md:inline">
                      —
                    </span>
                    <span className="hidden text-sm text-[var(--ink-muted)] md:inline">
                      {formatDate(item.folder.updatedAt)}
                    </span>
                    <div className="flex shrink-0 justify-end">
                      <PublicItemMenu
                        actions={[
                          {
                            label: "Open",
                            onClick: () => {
                              window.location.href = folderHref(item.folder.id);
                            },
                          },
                          {
                            label: "Download folder",
                            onClick: () => downloadFolder(item.folder.id),
                          },
                          {
                            label: "Copy folder link",
                            onClick: () =>
                              void copyText(
                                `${window.location.origin}${folderHref(item.folder.id)}`,
                                "Folder link copied.",
                              ),
                          },
                        ]}
                      />
                    </div>
                  </li>
                ) : (
                  <li
                    key={`file-${item.file.id}`}
                    className="flex items-center gap-3 border-b border-[var(--line)] px-3 py-3.5 last:border-b-0 sm:px-4 md:grid md:grid-cols-[minmax(0,1.6fr)_0.6fr_0.8fr_0.7fr]"
                  >
                    <button
                      type="button"
                      className="flex min-w-0 flex-1 items-center gap-3 text-left font-medium hover:text-[var(--accent)]"
                      onClick={() => {
                        if (isImageFile(item.file.mimeType, item.file.name)) {
                          setPreview({ src: item.file.s3Url, alt: item.file.name });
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
                    <div className="flex shrink-0 justify-end">
                      <PublicItemMenu
                        actions={[
                          ...(isImageFile(item.file.mimeType, item.file.name)
                            ? [
                                {
                                  label: "Preview",
                                  onClick: () =>
                                    setPreview({
                                      src: item.file.s3Url,
                                      alt: item.file.name,
                                    }),
                                },
                              ]
                            : [
                                {
                                  label: "Open",
                                  onClick: () =>
                                    window.open(
                                      item.file.s3Url,
                                      "_blank",
                                      "noreferrer",
                                    ),
                                },
                              ]),
                          {
                            label: "Download",
                            onClick: () =>
                              downloadFromUrl(item.file.s3Url, item.file.name),
                          },
                          {
                            label: "Copy file link",
                            onClick: () =>
                              void copyText(item.file.s3Url, "File link copied."),
                          },
                        ]}
                      />
                    </div>
                  </li>
                ),
              )}
            </ul>
          </div>
        ) : (
          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {items.map((item) =>
              item.type === "folder" ? (
                <div
                  key={`folder-card-${item.folder.id}`}
                  className="rounded-2xl border border-[var(--line)] bg-white p-3 shadow-sm"
                >
                  <div className="mb-2 flex items-center justify-between gap-2 px-1">
                    <Link
                      href={folderHref(item.folder.id)}
                      className="flex min-w-0 items-center gap-2 font-medium hover:text-[var(--accent)]"
                    >
                      <FileTypeIcon kind="folder" />
                      <span className="truncate text-sm">{item.folder.name}</span>
                    </Link>
                    <PublicItemMenu
                      actions={[
                        {
                          label: "Open",
                          onClick: () => {
                            window.location.href = folderHref(item.folder.id);
                          },
                        },
                        {
                          label: "Download folder",
                          onClick: () => downloadFolder(item.folder.id),
                        },
                        {
                          label: "Copy folder link",
                          onClick: () =>
                            void copyText(
                              `${window.location.origin}${folderHref(item.folder.id)}`,
                              "Folder link copied.",
                            ),
                        },
                      ]}
                    />
                  </div>
                  <Link
                    href={folderHref(item.folder.id)}
                    className="flex aspect-[4/3] items-center justify-center rounded-xl bg-[var(--surface-muted)]"
                  >
                    <FileTypeIcon kind="folder" size="lg" />
                  </Link>
                </div>
              ) : (
                <div
                  key={`file-card-${item.file.id}`}
                  className="rounded-2xl border border-[var(--line)] bg-white p-3 shadow-sm"
                >
                  <div className="mb-2 flex items-center justify-between gap-2 px-1">
                    <div className="flex min-w-0 items-center gap-2">
                      <FileTypeIcon
                        mimeType={item.file.mimeType}
                        name={item.file.name}
                      />
                      <span className="truncate text-sm font-medium">
                        {item.file.name}
                      </span>
                    </div>
                    <PublicItemMenu
                      actions={[
                        ...(isImageFile(item.file.mimeType, item.file.name)
                          ? [
                              {
                                label: "Preview",
                                onClick: () =>
                                  setPreview({
                                    src: item.file.s3Url,
                                    alt: item.file.name,
                                  }),
                              },
                            ]
                          : [
                              {
                                label: "Open",
                                onClick: () =>
                                  window.open(
                                    item.file.s3Url,
                                    "_blank",
                                    "noreferrer",
                                  ),
                              },
                            ]),
                        {
                          label: "Download",
                          onClick: () =>
                            downloadFromUrl(item.file.s3Url, item.file.name),
                        },
                        {
                          label: "Copy file link",
                          onClick: () =>
                            void copyText(item.file.s3Url, "File link copied."),
                        },
                      ]}
                    />
                  </div>
                  <button
                    type="button"
                    className="block w-full overflow-hidden rounded-xl bg-[var(--surface-muted)]"
                    onClick={() => {
                      if (isImageFile(item.file.mimeType, item.file.name)) {
                        setPreview({ src: item.file.s3Url, alt: item.file.name });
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
                </div>
              ),
            )}
          </div>
        )}
        </div>
      </div>

      <ImagePreviewModal
        open={Boolean(preview)}
        src={preview?.src ?? null}
        alt={preview?.alt}
        onClose={() => setPreview(null)}
      />
    </main>
  );
}
