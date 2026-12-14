import { ObjectId, type WithId } from "mongodb";
import { randomBytes } from "node:crypto";
import { getDb } from "@/lib/db";
import { slugify } from "@/lib/format";
import { deleteS3Object, deleteS3Prefix, uploadToS3 } from "@/lib/s3";
import type { FileDoc, FileDTO, ProjectDoc, ProjectDTO } from "@/lib/types";

function toProjectDTO(
  project: WithId<ProjectDoc>,
  origin?: string,
): ProjectDTO {
  const publicShareUrl = project.publicShareToken
    ? origin
      ? `${origin}/share/p/${project.publicShareToken}`
      : `/share/p/${project.publicShareToken}`
    : null;

  return {
    id: project._id.toHexString(),
    name: project.name,
    slug: project.slug,
    logoUrl: project.logoUrl,
    storageBytes: project.storageBytes,
    sharingEnabled: true,
    publicShareToken: project.publicShareToken,
    publicShareUrl,
    createdAt: project.createdAt.toISOString(),
    updatedAt: project.updatedAt.toISOString(),
  };
}

function toFileDTO(file: WithId<FileDoc>, projectName?: string): FileDTO {
  const updatedAt = file.updatedAt ?? file.createdAt;
  return {
    id: file._id.toHexString(),
    projectId: file.projectId.toHexString(),
    folderId: file.folderId ? file.folderId.toHexString() : null,
    projectName,
    name: file.name,
    mimeType: file.mimeType,
    size: file.size,
    s3Url: file.s3Url,
    createdAt: file.createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
  };
}

async function uniqueSlug(base: string) {
  const db = await getDb();
  let slug = slugify(base) || "project";
  let attempt = 0;

  while (true) {
    const candidate = attempt === 0 ? slug : `${slug}-${attempt}`;
    const existing = await db.collection("projects").findOne({ slug: candidate });
    if (!existing) return candidate;
    attempt += 1;
  }
}

export async function listProjects(origin?: string) {
  const db = await getDb();
  const projects = await db
    .collection<ProjectDoc>("projects")
    .find({})
    .sort({ updatedAt: -1 })
    .toArray();
  return projects.map((project) => toProjectDTO(project, origin));
}

export async function getProjectById(id: string, origin?: string) {
  if (!ObjectId.isValid(id)) return null;
  const db = await getDb();
  const project = await db
    .collection<ProjectDoc>("projects")
    .findOne({ _id: new ObjectId(id) });
  return project ? toProjectDTO(project, origin) : null;
}

export async function createProject(name: string, origin?: string) {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Project name is required");

  const db = await getDb();
  const now = new Date();
  const doc: Omit<ProjectDoc, "_id"> = {
    name: trimmed,
    slug: await uniqueSlug(trimmed),
    logoS3Key: null,
    logoUrl: null,
    storageBytes: 0,
    sharingEnabled: true,
    publicShareToken: randomBytes(16).toString("hex"),
    createdAt: now,
    updatedAt: now,
  };

  const result = await db.collection("projects").insertOne(doc);
  const created = await db
    .collection<ProjectDoc>("projects")
    .findOne({ _id: result.insertedId });
  if (!created) throw new Error("Failed to create project");
  return toProjectDTO(created, origin);
}

export async function renameProject(id: string, name: string, origin?: string) {
  if (!ObjectId.isValid(id)) return null;
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Project name is required");

  const db = await getDb();
  const projectId = new ObjectId(id);
  const existing = await db.collection<ProjectDoc>("projects").findOne({ _id: projectId });
  if (!existing) return null;

  await db.collection<ProjectDoc>("projects").updateOne(
    { _id: projectId },
    {
      $set: {
        name: trimmed,
        slug: await uniqueSlug(trimmed),
        updatedAt: new Date(),
      },
    },
  );

  return getProjectById(id, origin);
}

/** Ensure a project has a public share token (for older rows). */
export async function ensureProjectShare(id: string, origin?: string) {
  if (!ObjectId.isValid(id)) return null;
  const db = await getDb();
  const projectId = new ObjectId(id);
  const existing = await db
    .collection<ProjectDoc>("projects")
    .findOne({ _id: projectId });
  if (!existing) return null;

  if (existing.publicShareToken && existing.sharingEnabled) {
    return toProjectDTO(existing, origin);
  }

  const publicShareToken =
    existing.publicShareToken ?? randomBytes(16).toString("hex");

  await db.collection<ProjectDoc>("projects").updateOne(
    { _id: projectId },
    {
      $set: {
        sharingEnabled: true,
        publicShareToken,
        updatedAt: new Date(),
      },
    },
  );

  return getProjectById(id, origin);
}

export async function uploadProjectLogo(
  id: string,
  file: { buffer: Buffer; contentType: string; filename: string },
  origin?: string,
) {
  if (!ObjectId.isValid(id)) return null;
  const db = await getDb();
  const projectId = new ObjectId(id);
  const existing = await db.collection<ProjectDoc>("projects").findOne({ _id: projectId });
  if (!existing) return null;

  const safeName = file.filename.replace(/[^a-zA-Z0-9._-]/g, "_");
  const key = `projects/${id}/logo/${Date.now()}-${safeName}`;
  const logoUrl = await uploadToS3({
    key,
    body: file.buffer,
    contentType: file.contentType,
  });

  if (existing.logoS3Key) {
    try {
      await deleteS3Object(existing.logoS3Key);
    } catch {
      // Best-effort cleanup of previous logo.
    }
  }

  await db.collection<ProjectDoc>("projects").updateOne(
    { _id: projectId },
    {
      $set: {
        logoS3Key: key,
        logoUrl,
        updatedAt: new Date(),
      },
    },
  );

  return getProjectById(id, origin);
}

export async function deleteProject(id: string) {
  if (!ObjectId.isValid(id)) return false;
  const db = await getDb();
  const projectId = new ObjectId(id);
  const existing = await db.collection<ProjectDoc>("projects").findOne({ _id: projectId });
  if (!existing) return false;

  await deleteS3Prefix(`projects/${id}/`);
  await db.collection<FileDoc>("files").deleteMany({ projectId });
  await db.collection<ProjectDoc>("projects").deleteOne({ _id: projectId });
  return true;
}

export async function getDashboardData(origin?: string) {
  const db = await getDb();
  const [projects, totalFiles, storageAgg, recentFiles] = await Promise.all([
    db
      .collection<ProjectDoc>("projects")
      .find({})
      .sort({ updatedAt: -1 })
      .toArray(),
    db.collection<FileDoc>("files").countDocuments(),
    db
      .collection<ProjectDoc>("projects")
      .aggregate<{ total: number }>([
        { $group: { _id: null, total: { $sum: "$storageBytes" } } },
      ])
      .toArray(),
    db
      .collection<FileDoc>("files")
      .find({})
      .sort({ createdAt: -1 })
      .limit(8)
      .toArray(),
  ]);

  const projectNameById = new Map(
    projects.map((project) => [project._id.toHexString(), project.name]),
  );

  return {
    totals: {
      projects: projects.length,
      files: totalFiles,
      storageBytes: storageAgg[0]?.total ?? 0,
    },
    projects: projects.map((project) => toProjectDTO(project, origin)),
    recentUploads: recentFiles.map((file) =>
      toFileDTO(file, projectNameById.get(file.projectId.toHexString())),
    ),
  };
}

export async function getProjectFiles(projectId: string) {
  if (!ObjectId.isValid(projectId)) return [];
  const db = await getDb();
  const files = await db
    .collection<FileDoc>("files")
    .find({ projectId: new ObjectId(projectId) })
    .sort({ createdAt: -1 })
    .limit(50)
    .toArray();
  return files.map((file) => toFileDTO(file));
}
