import { NextResponse } from "next/server";
import { createProject, listProjects } from "@/lib/projects";
import { requestOrigin, requireAdmin } from "@/lib/require-auth";

export async function GET(request: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const projects = await listProjects(requestOrigin(request));
    return NextResponse.json({ projects });
  } catch (err) {
    console.error("List projects failed:", err);
    return NextResponse.json(
      { error: "Unable to load projects." },
      { status: 500 },
    );
  }
}

export async function POST(request: Request) {
  const { error } = await requireAdmin();
  if (error) return error;

  try {
    const body = (await request.json()) as { name?: string };
    const project = await createProject(body.name ?? "", requestOrigin(request));
    return NextResponse.json({ project }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Unable to create project.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
