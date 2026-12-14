import { NextResponse } from "next/server";
import { buildPublicProjectInventory } from "@/lib/public-share";
import { requestOrigin } from "@/lib/require-auth";

type RouteContext = {
  params: Promise<{ token: string }>;
};

export async function GET(request: Request, context: RouteContext) {
  const { token } = await context.params;

  try {
    const inventory = await buildPublicProjectInventory({
      token,
      origin: requestOrigin(request),
    });
    return NextResponse.json(inventory, {
      headers: {
        "Cache-Control": "public, max-age=60",
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Unable to load shared project.";
    return NextResponse.json({ error: message }, { status: 404 });
  }
}
