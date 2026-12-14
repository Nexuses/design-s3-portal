export const MAX_UPLOAD_BYTES = 150 * 1024 * 1024;

export function getExtension(filename: string) {
  const parts = filename.toLowerCase().split(".");
  return parts.length > 1 ? parts.at(-1)! : "";
}

export function validateUploadFile(input: {
  name: string;
  type: string;
  size: number;
}) {
  if (!input.name?.trim()) {
    return "File name is required.";
  }
  if (!Number.isFinite(input.size) || input.size <= 0) {
    return "File is empty.";
  }
  if (input.size > MAX_UPLOAD_BYTES) {
    return `“${input.name}” exceeds the 150 MB limit.`;
  }

  return null;
}
