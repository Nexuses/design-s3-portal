import { NextResponse } from "next/server";
import {
  deleteProject,
  ensureProjectShare,
  getProjectById,
  renameProject,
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
    return NextResponse.json({ project });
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
      ensureShare?: boolean;
    };
    const origin = requestOrigin(request);

    let project = null;
    if (typeof body.name === "string") {
      project = await renameProject(id, body.name, origin);
    }
    if (body.ensureShare === true) {
      project = await ensureProjectShare(id, origin);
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
