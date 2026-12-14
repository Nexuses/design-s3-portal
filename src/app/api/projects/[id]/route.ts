import { NextResponse } from "next/server";
import {
  deleteProject,
  getProjectById,
  getProjectFiles,
  renameProject,
  setProjectSharing,
} from "@/lib/projects";
import { requestOrigin, requireAdmin } from "@/lib/require-auth";

type RouteContext = {
  params: Promise<{ id: string }>;
};

export async function GET(request: Request, context: RouteContext) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id } = await context.params;
  try {
    const project = await getProjectById(id, requestOrigin(request));
    if (!project) {
      return NextResponse.json({ error: "Project not found." }, { status: 404 });
    }
    const files = await getProjectFiles(id);
    return NextResponse.json({ project, files });
  } catch (err) {
    console.error("Get project failed:", err);
    return NextResponse.json(
      { error: "Unable to load project." },
      { status: 500 },
    );
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id } = await context.params;
  try {
    const body = (await request.json()) as {
      name?: string;
      sharingEnabled?: boolean;
    };
    const origin = requestOrigin(request);

    let project = null;
    if (typeof body.name === "string") {
      project = await renameProject(id, body.name, origin);
    }
    if (typeof body.sharingEnabled === "boolean") {
      project = await setProjectSharing(id, body.sharingEnabled, origin);
    }

    if (!project) {
      return NextResponse.json({ error: "Project not found." }, { status: 404 });
    }

    return NextResponse.json({ project });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Unable to update project.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const { error } = await requireAdmin();
  if (error) return error;

  const { id } = await context.params;
  try {
    const deleted = await deleteProject(id);
    if (!deleted) {
      return NextResponse.json({ error: "Project not found." }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Delete project failed:", err);
    return NextResponse.json(
      { error: "Unable to delete project." },
      { status: 500 },
    );
  }
}
