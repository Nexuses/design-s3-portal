import { NextResponse } from "next/server";
import { uploadProjectLogo } from "@/lib/projects";
import { requestOrigin, requireAdmin } from "@/lib/require-auth";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function POST(request: Request, context: RouteContext) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id } = await context.params;

  try {
    const form = await request.formData();
    const file = form.get("logo");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Logo file is required." },
        { status: 400 },
      );
    }

    if (!file.type.startsWith("image/")) {
      return NextResponse.json(
        { error: "Logo must be an image." },
        { status: 400 },
      );
    }

    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json(
        { error: "Logo must be 5MB or smaller." },
        { status: 400 },
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const project = await uploadProjectLogo(
      id,
      {
        buffer,
        contentType: file.type || "application/octet-stream",
        filename: file.name || "logo.png",
      },
      requestOrigin(request),
    );

    if (!project) {
      return NextResponse.json({ error: "Project not found." }, { status: 404 });
    }

    return NextResponse.json({ project });
  } catch (err) {
    console.error("Logo upload failed:", err);
    return NextResponse.json(
      { error: "Unable to upload logo." },
      { status: 500 },
    );
  }
}
