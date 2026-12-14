import { ObjectId, type WithId } from "mongodb";
import { getDb } from "@/lib/db";
import {
  createPresignedPutUrl,
  deleteS3Object,
  getPublicS3Url,
} from "@/lib/s3";
import { validateUploadFile } from "@/lib/upload-rules";
import type { FileDoc, FileDTO, FolderDoc, ProjectDoc } from "@/lib/types";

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

function safeFileName(name: string) {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_");
}

export async function listFilesInFolder(
  projectId: string,
  folderId: string | null,
) {
  if (!ObjectId.isValid(projectId)) return [];
  const db = await getDb();
  const query = {
    projectId: new ObjectId(projectId),
    folderId:
      folderId && ObjectId.isValid(folderId) ? new ObjectId(folderId) : null,
  };
  const files = await db
    .collection<FileDoc>("files")
    .find(query)
    .sort({ createdAt: -1 })
    .toArray();
  return files.map((file) => toFileDTO(file));
}

export async function createPresignedUploads(input: {
  projectId: string;
  folderId: string | null;
  files: Array<{ name: string; type: string; size: number }>;
}) {
  if (!ObjectId.isValid(input.projectId)) {
    throw new Error("Invalid project");
  }

  const db = await getDb();
  const projectObjectId = new ObjectId(input.projectId);
  const project = await db
    .collection<ProjectDoc>("projects")
    .findOne({ _id: projectObjectId });
  if (!project) throw new Error("Project not found");

  let folderObjectId: ObjectId | null = null;
  if (input.folderId) {
    if (!ObjectId.isValid(input.folderId)) throw new Error("Invalid folder");
    const folder = await db.collection<FolderDoc>("folders").findOne({
      _id: new ObjectId(input.folderId),
      projectId: projectObjectId,
    });
    if (!folder) throw new Error("Folder not found");
    folderObjectId = folder._id;
  }

  const uploads = [];
  for (const file of input.files) {
    const error = validateUploadFile(file);
    if (error) throw new Error(error);

    const folderSegment = folderObjectId
      ? folderObjectId.toHexString()
      : "root";
    const key = `projects/${input.projectId}/folders/${folderSegment}/${Date.now()}-${safeFileName(file.name)}`;
    const contentType = file.type || "application/octet-stream";
    const uploadUrl = await createPresignedPutUrl({
      key,
      contentType,
    });

    uploads.push({
      name: file.name,
      type: contentType,
      size: file.size,
      s3Key: key,
      s3Url: getPublicS3Url(key),
      uploadUrl,
      folderId: folderObjectId ? folderObjectId.toHexString() : null,
      projectId: input.projectId,
    });
  }

  return uploads;
}

export async function completeUploads(input: {
  projectId: string;
  folderId: string | null;
  files: Array<{
    name: string;
    type: string;
    size: number;
    s3Key: string;
    s3Url: string;
  }>;
}) {
  if (!ObjectId.isValid(input.projectId)) {
    throw new Error("Invalid project");
  }
  if (input.files.length === 0) return [];

  const db = await getDb();
  const projectObjectId = new ObjectId(input.projectId);
  const project = await db
    .collection<ProjectDoc>("projects")
    .findOne({ _id: projectObjectId });
  if (!project) throw new Error("Project not found");

  let folderObjectId: ObjectId | null = null;
  if (input.folderId) {
    if (!ObjectId.isValid(input.folderId)) throw new Error("Invalid folder");
    const folder = await db.collection<FolderDoc>("folders").findOne({
      _id: new ObjectId(input.folderId),
      projectId: projectObjectId,
    });
    if (!folder) throw new Error("Folder not found");
    folderObjectId = folder._id;
  }

  const now = new Date();
  const docs = input.files.map((file) => {
    const error = validateUploadFile(file);
    if (error) throw new Error(error);
    if (!file.s3Key.startsWith(`projects/${input.projectId}/`)) {
      throw new Error("Invalid S3 key for this project");
    }
    return {
      projectId: projectObjectId,
      folderId: folderObjectId,
      name: file.name,
      mimeType: file.type || "application/octet-stream",
      size: file.size,
      s3Key: file.s3Key,
      s3Url: file.s3Url,
      createdAt: now,
      updatedAt: now,
    };
  });

  const result = await db.collection("files").insertMany(docs);
  const totalBytes = docs.reduce((sum, file) => sum + file.size, 0);
  await db.collection<ProjectDoc>("projects").updateOne(
    { _id: projectObjectId },
    {
      $inc: { storageBytes: totalBytes },
      $set: { updatedAt: now },
    },
  );

  const inserted = await db
    .collection<FileDoc>("files")
    .find({ _id: { $in: Object.values(result.insertedIds) } })
    .toArray();

  return inserted.map((file) => toFileDTO(file));
}

export async function renameFile(id: string, name: string) {
  if (!ObjectId.isValid(id)) return null;
  const trimmed = name.trim();
  if (!trimmed) throw new Error("File name is required");

  const db = await getDb();
  const fileId = new ObjectId(id);
  const existing = await db.collection<FileDoc>("files").findOne({ _id: fileId });
  if (!existing) return null;

  await db.collection<FileDoc>("files").updateOne(
    { _id: fileId },
    { $set: { name: trimmed, updatedAt: new Date() } },
  );

  const updated = await db.collection<FileDoc>("files").findOne({ _id: fileId });
  return updated ? toFileDTO(updated) : null;
}

export async function deleteFileById(id: string) {
  if (!ObjectId.isValid(id)) return false;
  const db = await getDb();
  const fileId = new ObjectId(id);
  const file = await db.collection<FileDoc>("files").findOne({ _id: fileId });
  if (!file) return false;

  try {
    await deleteS3Object(file.s3Key);
  } catch {
    // Continue removing metadata even if S3 object is already gone.
  }

  await db.collection<FileDoc>("files").deleteOne({ _id: fileId });
  await db.collection<ProjectDoc>("projects").updateOne(
    { _id: file.projectId },
    {
      $inc: { storageBytes: -file.size },
      $set: { updatedAt: new Date() },
    },
  );
  return true;
}
