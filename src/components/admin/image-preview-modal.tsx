"use client";

import { useEffect } from "react";

type ImagePreviewModalProps = {
  open: boolean;
  src: string | null;
  alt?: string;
  onClose: () => void;
};

export function ImagePreviewModal({
  open,
  src,
  alt = "Preview",
  onClose,
}: ImagePreviewModalProps) {
  useEffect(() => {
    if (!open) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || !src) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(15,15,28,0.72)] p-3 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Image preview"
    >
      <button
        type="button"
        onClick={onClose}
        className="absolute right-3 top-3 rounded-full bg-white/90 px-3 py-1.5 text-sm font-medium text-[var(--ink)] sm:right-5 sm:top-5"
      >
        Close
      </button>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        onClick={(event) => event.stopPropagation()}
        className="max-h-[80dvh] max-w-[min(96vw,1100px)] rounded-xl object-contain shadow-2xl sm:max-h-[85vh]"
      />
    </div>
  );
}
