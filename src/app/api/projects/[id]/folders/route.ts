import { NextResponse } from "next/server";
import { createFolder } from "@/lib/folders";
import { requestOrigin, requireAdmin } from "@/lib/require-auth";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id } = await context.params;

  try {
    const body = (await request.json()) as {
      name?: string;
      parentId?: string | null;
    };
    const folder = await createFolder({
      projectId: id,
      parentId: body.parentId ?? null,
      name: body.name ?? "",
      origin: requestOrigin(request),
    });
    return NextResponse.json({ folder }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Unable to create folder.";
    const status = message.includes("not found") ? 404 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
