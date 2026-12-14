"use client";

import { useRef, useState } from "react";
import { formatBytes } from "@/lib/format";
import { validateUploadFile } from "@/lib/upload-rules";

type UploadItem = {
  id: string;
  file: File;
  progress: number;
  status: "queued" | "uploading" | "done" | "error";
  error?: string;
};

type PresignUpload = {
  name: string;
  type: string;
  size: number;
  s3Key: string;
  s3Url: string;
  uploadUrl: string;
};

type UploadZoneProps = {
  projectId: string;
  folderId: string | null;
  onUploaded: () => void;
};

function uploadWithProgress(
  url: string,
  file: File,
  onProgress: (pct: number) => void,
) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
    xhr.upload.onprogress = (event) => {
      if (!event.lengthComputable) return;
      onProgress(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new Error(`Upload failed (${xhr.status})`));
    };
    xhr.onerror = () => reject(new Error("Network error during upload"));
    xhr.send(file);
  });
}

export function UploadZone({ projectId, folderId, onUploaded }: UploadZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [items, setItems] = useState<UploadItem[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function updateItem(id: string, patch: Partial<UploadItem>) {
    setItems((current) =>
      current.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  }

  async function processFiles(fileList: FileList | File[]) {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setMessage(null);
    const prepared: UploadItem[] = [];
    const validFiles: File[] = [];

    for (const file of files) {
      const id = `${file.name}-${file.size}-${file.lastModified}-${Math.random()}`;
      const error = validateUploadFile({
        name: file.name,
        type: file.type,
        size: file.size,
      });
      if (error) {
        prepared.push({
          id,
          file,
          progress: 0,
          status: "error",
          error,
        });
      } else {
        prepared.push({ id, file, progress: 0, status: "queued" });
        validFiles.push(file);
      }
    }

    setItems(prepared);
    if (validFiles.length === 0) {
      setMessage("No valid files to upload.");
      return;
    }

    setBusy(true);
    try {
      const presignResponse = await fetch("/api/uploads/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          projectId,
          folderId,
          files: validFiles.map((file) => ({
            name: file.name,
            type: file.type || "application/octet-stream",
            size: file.size,
          })),
        }),
      });
      const presignJson = (await presignResponse.json()) as {
        uploads?: PresignUpload[];
        error?: string;
      };
      if (!presignResponse.ok || !presignJson.uploads) {
        setMessage(presignJson.error ?? "Unable to prepare uploads.");
        setBusy(false);
        return;
      }

      const completed: PresignUpload[] = [];
      for (let index = 0; index < validFiles.length; index += 1) {
        const file = validFiles[index];
        const upload = presignJson.uploads[index];
        const item = prepared.find(
          (entry) =>
            entry.file === file ||
            (entry.file.name === file.name && entry.file.size === file.size),
        );
        if (!item || !upload) continue;

        updateItem(item.id, { status: "uploading", progress: 0 });
        try {
          await uploadWithProgress(upload.uploadUrl, file, (progress) => {
            updateItem(item.id, { progress });
          });
          updateItem(item.id, { status: "done", progress: 100 });
          completed.push(upload);
        } catch (err) {
          updateItem(item.id, {
            status: "error",
            error: err instanceof Error ? err.message : "Upload failed",
          });
        }
      }

      if (completed.length > 0) {
        const completeResponse = await fetch("/api/uploads/complete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            projectId,
            folderId,
            files: completed.map((file) => ({
              name: file.name,
              type: file.type,
              size: file.size,
              s3Key: file.s3Key,
              s3Url: file.s3Url,
            })),
          }),
        });
        const completeJson = (await completeResponse.json()) as {
          error?: string;
        };
        if (!completeResponse.ok) {
          setMessage(completeJson.error ?? "Files uploaded but saving failed.");
        } else {
          setMessage(
            completed.length === 1
              ? "1 file uploaded successfully."
              : `${completed.length} files uploaded successfully.`,
          );
          onUploaded();
        }
      } else {
        setMessage("No files finished uploading.");
      }
    } catch {
      setMessage("Upload failed. Please try again.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div className="space-y-3">
      <div
        onDragEnter={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={(event) => {
          event.preventDefault();
          setDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          void processFiles(event.dataTransfer.files);
        }}
        className={`rounded-2xl border-2 border-dashed px-4 py-8 text-center transition sm:px-6 sm:py-10 ${
          dragging
            ? "border-[var(--accent)] bg-[var(--accent-soft)]"
            : "border-[var(--line)] bg-[var(--surface-muted)]/40"
        }`}
      >
        <p className="font-medium text-[var(--ink)]">
          <span className="sm:hidden">Tap to choose files</span>
          <span className="hidden sm:inline">Drag and drop files here</span>
        </p>
        <p className="mt-1 text-sm text-[var(--ink-muted)]">
          Any file type (HTML, images, docs, and more) · max 150 MB each
        </p>
        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          className="mt-4 inline-flex h-10 items-center rounded-xl bg-[var(--accent)] px-4 text-sm font-semibold text-white hover:bg-[var(--accent-hover)] disabled:opacity-60"
        >
          {busy ? "Uploading…" : "Upload files"}
        </button>
        <input
          ref={inputRef}
          type="file"
          multiple
          className="hidden"
          onChange={(event) => {
            if (event.target.files) void processFiles(event.target.files);
          }}
        />
      </div>

      {message ? (
        <p className="rounded-xl bg-[var(--accent-soft)] px-3 py-2 text-sm text-[var(--accent)]">
          {message}
        </p>
      ) : null}

      {items.length > 0 ? (
        <ul className="space-y-2">
          {items.map((item) => (
            <li
              key={item.id}
              className="rounded-xl border border-[var(--line)] bg-white px-3 py-2"
            >
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="truncate font-medium">{item.file.name}</span>
                <span className="shrink-0 text-[var(--ink-muted)]">
                  {formatBytes(item.file.size)}
                </span>
              </div>
              {item.status === "error" ? (
                <p className="mt-1 text-xs text-[var(--danger)]">{item.error}</p>
              ) : (
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--surface-muted)]">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${item.progress}%`,
                      background: "var(--brand-gradient)",
                    }}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
