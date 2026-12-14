"use client";

import { useEffect, useState } from "react";
import { formatBytes } from "@/lib/format";
import type { PublicInventoryItem } from "@/lib/types";

function isImageItem(item: Extract<PublicInventoryItem, { type: "file" }>) {
  return (
    item.mimeType.startsWith("image/") ||
    /\.(png|jpe?g|gif|webp|svg|ico|bmp|avif)$/i.test(item.name)
  );
}

function FileRow({
  item,
}: {
  item: Extract<PublicInventoryItem, { type: "file" }>;
}) {
  const image = isImageItem(item);

  return (
    <li className="group flex items-center gap-3 border-b border-[var(--line)] px-3 py-3 last:border-b-0 sm:px-4">
      <a
        href={item.url}
        className="flex min-w-0 flex-1 items-center gap-3 text-[var(--ink)] no-underline transition group-hover:text-[var(--accent)]"
      >
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.url}
            alt=""
            className="h-11 w-11 shrink-0 rounded-xl object-cover ring-1 ring-[var(--line)]"
          />
        ) : (
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-muted)] text-xs font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
            {item.name.split(".").pop()?.slice(0, 4) || "file"}
          </span>
        )}
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold">{item.name}</span>
          <span className="mt-0.5 block truncate text-xs text-[var(--ink-muted)]">
            {item.mimeType || "file"} · {formatBytes(item.size)}
          </span>
        </span>
      </a>
      <a
        href={item.downloadUrl}
        className="inline-flex h-9 shrink-0 items-center rounded-full border border-[var(--line)] bg-white px-3 text-xs font-semibold text-[var(--ink)] no-underline transition hover:border-[var(--accent)] hover:bg-[var(--accent-soft)] hover:text-[var(--accent)]"
      >
        Download
      </a>
    </li>
  );
}

function InventoryList({
  items,
  depth = 0,
}: {
  items: PublicInventoryItem[];
  depth?: number;
}) {
  if (items.length === 0) {
    return (
      <p className="px-4 py-8 text-sm text-[var(--ink-muted)]">
        No files or folders in this share.
      </p>
    );
  }

  return (
    <ul className="list-none">
      {items.map((item) =>
        item.type === "folder" ? (
          <li key={`folder-${item.id}`} className="border-b border-[var(--line)] last:border-b-0">
            <div className="flex items-start gap-3 bg-[var(--surface-muted)]/60 px-3 py-3 sm:px-4">
              <span
                aria-hidden
                className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-[var(--accent)] shadow-sm ring-1 ring-[var(--line)]"
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
                  <path d="M10 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-8l-2-2Z" />
                </svg>
              </span>
              <div className="min-w-0 flex-1" style={{ paddingLeft: depth * 12 }}>
                <p className="truncate text-sm font-semibold text-[var(--ink)]">
                  {item.name}
                </p>
                <p className="mt-0.5 truncate text-xs text-[var(--ink-muted)]">
                  {item.path}
                </p>
              </div>
            </div>
            {item.children.length > 0 ? (
              <div className="border-t border-[var(--line)]">
                <InventoryList items={item.children} depth={depth + 1} />
              </div>
            ) : null}
          </li>
        ) : (
          <FileRow key={`file-${item.id}`} item={item} />
        ),
      )}
    </ul>
  );
}

function countItems(items: PublicInventoryItem[]) {
  let files = 0;
  let folders = 0;
  for (const item of items) {
    if (item.type === "file") files += 1;
    else {
      folders += 1;
      const nested = countItems(item.children);
      files += nested.files;
      folders += nested.folders;
    }
  }
  return { files, folders };
}

type InventoryPayload = {
  project: { id: string; name: string; slug: string } | null;
  folder: {
    id: string;
    name: string;
    path: string;
    shareSlug: string | null;
    shareUrl: string;
  };
  jsonUrl: string;
  generatedAt: string;
  items: PublicInventoryItem[];
  error?: string;
};

type ShareInventoryProps = {
  shareKey: string;
  shareKind?: "folder" | "project";
};

export function ShareInventory({
  shareKey,
  shareKind = "folder",
}: ShareInventoryProps) {
  const [data, setData] = useState<InventoryPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);

    const endpoint =
      shareKind === "project"
        ? `/api/public/projects/${encodeURIComponent(shareKey)}`
        : `/api/public/folders/${encodeURIComponent(shareKey)}`;

    void fetch(endpoint)
      .then(async (response) => {
        const json = (await response.json()) as InventoryPayload;
        if (cancelled) return;
        if (!response.ok) {
          setError(json.error ?? "Unable to load inventory.");
          setData(null);
          return;
        }
        setData(json);
      })
      .catch(() => {
        if (!cancelled) setError("Unable to load inventory.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [shareKey, shareKind]);

  if (loading) {
    return (
      <section className="border-t border-[var(--line)] bg-[var(--surface)] px-4 py-10 sm:px-8">
        <div className="mx-auto max-w-6xl">
          <div className="h-48 animate-pulse rounded-3xl bg-[var(--surface-muted)]" />
        </div>
      </section>
    );
  }

  if (error || !data) {
    return null;
  }

  const counts = countItems(data.items);
  const generatedLabel = new Date(data.generatedAt).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });

  return (
    <section className="relative border-t border-[var(--line)] bg-[var(--surface)]">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-40"
        style={{
          background:
            "radial-gradient(ellipse at top left, rgba(233,30,99,0.08), transparent 55%), radial-gradient(ellipse at top right, rgba(123,31,162,0.08), transparent 50%)",
        }}
      />

      <div className="relative mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-10">
        <article className="overflow-hidden rounded-3xl border border-[var(--line)] bg-white shadow-[var(--shadow-card)]">
          <header className="border-b border-[var(--line)] px-5 py-6 sm:px-8">
            <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--ink-muted)]">
                  {shareKind === "project" ? "Shared project" : "Shared folder"}
                </p>
                <h1 className="mt-2 font-[family-name:var(--font-display)] text-3xl font-semibold tracking-tight text-[var(--ink)] sm:text-4xl">
                  {data.folder.name}
                </h1>
                <div className="mt-4 flex flex-wrap gap-2">
                  {data.project?.name ? (
                    <span className="inline-flex items-center rounded-full bg-[var(--surface-muted)] px-3 py-1 text-xs font-medium text-[var(--ink)]">
                      Project · {data.project.name}
                    </span>
                  ) : null}
                  <span className="inline-flex max-w-full items-center rounded-full bg-[var(--surface-muted)] px-3 py-1 text-xs font-medium text-[var(--ink-muted)]">
                    <span className="truncate">Path · {data.folder.path}</span>
                  </span>
                  <span className="inline-flex items-center rounded-full bg-[var(--surface-muted)] px-3 py-1 text-xs font-medium text-[var(--ink-muted)]">
                    {counts.folders} folders · {counts.files} files
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={data.folder.shareUrl}
                  className="inline-flex h-10 items-center rounded-full border border-[var(--line)] bg-white px-4 text-sm font-semibold text-[var(--ink)] no-underline transition hover:bg-[var(--surface-muted)]"
                >
                  Share page
                </a>
                <a
                  href={data.jsonUrl}
                  className="inline-flex h-10 items-center rounded-full bg-[var(--accent)] px-4 text-sm font-semibold text-white no-underline transition hover:bg-[var(--accent-hover)]"
                >
                  JSON feed
                </a>
              </div>
            </div>
            <p className="mt-4 text-xs text-[var(--ink-muted)]">
              Generated {generatedLabel}
            </p>
          </header>

          <div className="px-5 py-5 sm:px-8 sm:py-6">
            <div className="mb-4 flex items-center justify-between gap-3">
              <h2 className="font-[family-name:var(--font-display)] text-lg font-semibold text-[var(--ink)]">
                Folder inventory
              </h2>
              <p className="text-xs text-[var(--ink-muted)]">
                Machine-readable listing for AI tools
              </p>
            </div>

            <div className="overflow-hidden rounded-2xl border border-[var(--line)] bg-white">
              <InventoryList items={data.items} />
            </div>
          </div>
        </article>
      </div>
    </section>
  );
}
