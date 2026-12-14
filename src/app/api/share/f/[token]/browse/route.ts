import { NextResponse } from "next/server";
import { browseSharedFolder } from "@/lib/public-share";
import { requestOrigin } from "@/lib/require-auth";

type RouteContext = {
  params: Promise<{ token: string }>;
};

export async function GET(request: Request, context: RouteContext) {
  const { token } = await context.params;
  const url = new URL(request.url);
  const folderId = url.searchParams.get("folderId");

  try {
    const data = await browseSharedFolder({
      slugOrToken: token,
      folderId,
      origin: requestOrigin(request),
    });
    return NextResponse.json(data);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Unable to open shared folder.";
    const status = message.toLowerCase().includes("invalid") ? 404 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
