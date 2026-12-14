import { NextResponse } from "next/server";
import {
  deleteFolderCascade,
  ensureFolderShare,
  getFolderById,
  regenerateFolderShareLink,
  renameFolder,
} from "@/lib/folders";
import { requestOrigin, requireAdmin } from "@/lib/require-auth";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(request: Request, context: RouteContext) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id } = await context.params;
  const folder = await getFolderById(id, requestOrigin(request));
  if (!folder) {
    return NextResponse.json({ error: "Folder not found." }, { status: 404 });
  }
  return NextResponse.json({ folder });
}

export async function PATCH(request: Request, context: RouteContext) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id } = await context.params;
  try {
    const body = (await request.json()) as {
      name?: string;
      ensureShare?: boolean;
      regenerateShareLink?: boolean;
    };
    const origin = requestOrigin(request);

    let folder = null;
    if (typeof body.name === "string") {
      folder = await renameFolder(id, body.name, origin);
    }
    if (body.ensureShare === true) {
      folder = await ensureFolderShare(id, origin);
    }
    if (body.regenerateShareLink === true) {
      folder = await regenerateFolderShareLink(id, origin);
    }

    if (!folder) {
      return NextResponse.json({ error: "Folder not found." }, { status: 404 });
    }
    return NextResponse.json({ folder });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Unable to update folder.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id } = await context.params;
  try {
    const deleted = await deleteFolderCascade(id);
    if (!deleted) {
      return NextResponse.json({ error: "Folder not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Delete folder failed:", err);
    return NextResponse.json(
      { error: "Unable to delete folder." },
      { status: 500 },
    );
  }
}
