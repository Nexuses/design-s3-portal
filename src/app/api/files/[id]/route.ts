import { NextResponse } from "next/server";
import { deleteFileById, renameFile } from "@/lib/files";
import { requireAdmin } from "@/lib/require-auth";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function PATCH(request: Request, context: RouteContext) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id } = await context.params;
  try {
    const body = (await request.json()) as { name?: string };
    if (typeof body.name !== "string") {
      return NextResponse.json(
        { error: "File name is required." },
        { status: 400 },
      );
    }

    const file = await renameFile(id, body.name);
    if (!file) {
      return NextResponse.json({ error: "File not found." }, { status: 404 });
    }
    return NextResponse.json({ file });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Unable to rename file.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id } = await context.params;
  try {
    const deleted = await deleteFileById(id);
    if (!deleted) {
      return NextResponse.json({ error: "File not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Delete file failed:", err);
    return NextResponse.json(
      { error: "Unable to delete file." },
      { status: 500 },
    );
  }
}
