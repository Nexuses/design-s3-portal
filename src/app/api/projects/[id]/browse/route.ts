import { NextResponse } from "next/server";
import { browseProjectFolder } from "@/lib/browse";
import { requestOrigin, requireAdmin } from "@/lib/require-auth";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(request: Request, context: RouteContext) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id } = await context.params;
  const url = new URL(request.url);
  const folderId = url.searchParams.get("folderId");

  try {
    const data = await browseProjectFolder({
      projectId: id,
      folderId,
      origin: requestOrigin(request),
    });
    return NextResponse.json(data);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unable to browse.";
    const status = message.includes("not found") ? 404 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
