import { NextResponse } from "next/server";
import { buildPublicFolderInventory } from "@/lib/public-share";
import { requestOrigin } from "@/lib/require-auth";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(request: Request, context: RouteContext) {
  const { id } = await context.params;

  try {
    const inventory = await buildPublicFolderInventory({
      slugOrToken: id,
      origin: requestOrigin(request),
    });
    return NextResponse.json(inventory, {
      headers: {
        "Cache-Control": "public, max-age=60",
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Unable to load shared folder.";
    return NextResponse.json({ error: message }, { status: 404 });
  }
}
