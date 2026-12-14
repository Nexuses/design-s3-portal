export type FileKind = "folder" | "image" | "pdf" | "doc" | "code" | "other";

export function getFileKind(mimeType?: string, name?: string): FileKind {
  const mime = (mimeType || "").toLowerCase();
  const lowerName = (name || "").toLowerCase();

  if (mime.startsWith("image/") || /\.(png|jpe?g|gif|webp|svg|ico|bmp|avif)$/.test(lowerName)) {
    return "image";
  }
  if (mime === "application/pdf" || lowerName.endsWith(".pdf")) {
    return "pdf";
  }
  if (
    mime.includes("word") ||
    mime.includes("excel") ||
    mime.includes("powerpoint") ||
    mime.includes("spreadsheet") ||
    mime.includes("presentation") ||
    /\.(docx?|xlsx?|pptx?|txt|md|csv)$/.test(lowerName)
  ) {
    return "doc";
  }
  if (
    mime.includes("javascript") ||
    mime.includes("json") ||
    mime.includes("xml") ||
    mime === "text/html" ||
    /\.(js|ts|tsx|jsx|json|css|html?|xml)$/.test(lowerName)
  ) {
    return "code";
  }
  return "other";
}

export function isImageFile(mimeType?: string, name?: string) {
  return getFileKind(mimeType, name) === "image";
}

export type FileTypeFilter =
  | "all"
  | "images"
  | "videos"
  | "documents"
  | "svg"
  | "pdfs";

export function matchesTypeFilter(
  filter: FileTypeFilter,
  mimeType?: string,
  name?: string,
) {
  if (filter === "all") return true;

  const mime = (mimeType || "").toLowerCase();
  const lowerName = (name || "").toLowerCase();

  switch (filter) {
    case "images":
      return (
        (mime.startsWith("image/") && mime !== "image/svg+xml") ||
        /\.(png|jpe?g|gif|webp|ico|bmp|avif)$/.test(lowerName)
      );
    case "videos":
      return mime.startsWith("video/") || /\.(mp4|webm|mov|mkv|avi)$/.test(lowerName);
    case "documents":
      return (
        mime.includes("word") ||
        mime.includes("excel") ||
        mime.includes("powerpoint") ||
        mime.includes("spreadsheet") ||
        mime.includes("presentation") ||
        mime === "text/plain" ||
        mime === "text/markdown" ||
        mime === "text/csv" ||
        /\.(docx?|xlsx?|pptx?|txt|md|csv)$/.test(lowerName)
      );
    case "svg":
      return mime === "image/svg+xml" || lowerName.endsWith(".svg");
    case "pdfs":
      return mime === "application/pdf" || lowerName.endsWith(".pdf");
    default:
      return true;
  }
}

export const kindColors: Record<FileKind, string> = {
  folder: "#3b82f6",
  image: "#22c55e",
  pdf: "#ef4444",
  doc: "#eab308",
  code: "#a855f7",
  other: "#94a3b8",
};
