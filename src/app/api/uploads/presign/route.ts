import { NextResponse } from "next/server";
import { createPresignedUploads } from "@/lib/files";
import { requireAdmin } from "@/lib/require-auth";

export async function POST(request: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const body = (await request.json()) as {
      projectId?: string;
      folderId?: string | null;
      files?: Array<{ name: string; type: string; size: number }>;
    };

    if (!body.projectId || !Array.isArray(body.files) || body.files.length === 0) {
      return NextResponse.json(
        { error: "projectId and files are required." },
        { status: 400 },
      );
    }

    const uploads = await createPresignedUploads({
      projectId: body.projectId,
      folderId: body.folderId ?? null,
      files: body.files,
    });

    return NextResponse.json({ uploads });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Unable to prepare uploads.";
    const status = message.includes("not found") ? 404 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
