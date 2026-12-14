import { ObjectId, type WithId } from "mongodb";
import { randomBytes } from "node:crypto";
import { getDb } from "@/lib/db";
import { slugify } from "@/lib/format";
import { deleteS3Objects } from "@/lib/s3";
import type {
  BreadcrumbItem,
  FileDoc,
  FolderDoc,
  FolderDTO,
  ProjectDoc,
} from "@/lib/types";

function toFolderDTO(folder: WithId<FolderDoc>, origin?: string): FolderDTO {
  const shareSlug = folder.shareSlug ?? null;
  const publicShareUrl = shareSlug
    ? origin
      ? `${origin}/share/${shareSlug}`
      : `/share/${shareSlug}`
    : folder.publicShareToken
      ? origin
        ? `${origin}/share/f/${folder.publicShareToken}`
        : `/share/f/${folder.publicShareToken}`
      : null;

  const jsonKey = shareSlug || folder.publicShareToken;
  const jsonUrl = jsonKey
    ? origin
      ? `${origin}/api/public/folders/${jsonKey}`
      : `/api/public/folders/${jsonKey}`
    : null;

  return {
    id: folder._id.toHexString(),
    projectId: folder.projectId.toHexString(),
    parentId: folder.parentId ? folder.parentId.toHexString() : null,
    name: folder.name,
    path: folder.path,
    sharingEnabled: true,
    publicShareToken: folder.publicShareToken,
    shareSlug,
    publicShareUrl,
    jsonUrl,
    createdAt: folder.createdAt.toISOString(),
    updatedAt: folder.updatedAt.toISOString(),
  };
}

async function uniqueShareSlug(base: string, excludeId?: ObjectId) {
  const db = await getDb();
  let slug = slugify(base) || "shared-folder";
  let attempt = 0;

  while (true) {
    const candidate = attempt === 0 ? slug : `${slug}-${attempt}`;
    const existing = await db.collection<FolderDoc>("folders").findOne({
      shareSlug: candidate,
      ...(excludeId ? { _id: { $ne: excludeId } } : {}),
    });
    if (!existing) return candidate;
    attempt += 1;
  }
}

export async function getFolderById(id: string, origin?: string) {
  if (!ObjectId.isValid(id)) return null;
  const db = await getDb();
  const folder = await db
    .collection<FolderDoc>("folders")
    .findOne({ _id: new ObjectId(id) });
  return folder ? toFolderDTO(folder, origin) : null;
}

export async function listChildFolders(
  projectId: string,
  parentId: string | null,
  origin?: string,
) {
  if (!ObjectId.isValid(projectId)) return [];
  const db = await getDb();
  const query = {
    projectId: new ObjectId(projectId),
    parentId: parentId && ObjectId.isValid(parentId) ? new ObjectId(parentId) : null,
  };
  const folders = await db
    .collection<FolderDoc>("folders")
    .find(query)
    .sort({ name: 1 })
    .toArray();
  return folders.map((folder) => toFolderDTO(folder, origin));
}

export async function getBreadcrumbs(
  projectId: string,
  projectName: string,
  folderId: string | null,
): Promise<BreadcrumbItem[]> {
  const crumbs: BreadcrumbItem[] = [
    {
      id: null,
      name: projectName,
      href: `/admin/files/${projectId}`,
    },
  ];

  if (!folderId || !ObjectId.isValid(folderId)) return crumbs;

  const db = await getDb();
  const projectObjectId = new ObjectId(projectId);
  const rows = await db
    .collection<FolderDoc>("folders")
    .aggregate<FolderDoc & { ancestors: FolderDoc[] }>([
      {
        $match: {
          _id: new ObjectId(folderId),
          projectId: projectObjectId,
        },
      },
      {
        $graphLookup: {
          from: "folders",
          startWith: "$parentId",
          connectFromField: "parentId",
          connectToField: "_id",
          as: "ancestors",
          restrictSearchWithMatch: { projectId: projectObjectId },
        },
      },
    ])
    .toArray();

  const current = rows[0];
  if (!current) return crumbs;

  const byId = new Map(
    [...current.ancestors, current].map((folder) => [
      folder._id.toHexString(),
      folder,
    ]),
  );

  const chain: FolderDoc[] = [];
  let cursor: ObjectId | null = current._id;
  while (cursor) {
    const folder = byId.get(cursor.toHexString());
    if (!folder) break;
    chain.unshift(folder);
    cursor = folder.parentId;
  }

  for (const folder of chain) {
    crumbs.push({
      id: folder._id.toHexString(),
      name: folder.name,
      href: `/admin/files/${projectId}/f/${folder._id.toHexString()}`,
    });
  }

  return crumbs;
}

export async function createFolder(input: {
  projectId: string;
  parentId: string | null;
  name: string;
  origin?: string;
}) {
  const trimmed = input.name.trim();
  if (!trimmed) throw new Error("Folder name is required");
  if (!ObjectId.isValid(input.projectId)) throw new Error("Invalid project");

  const db = await getDb();
  const projectObjectId = new ObjectId(input.projectId);
  const project = await db
    .collection<ProjectDoc>("projects")
    .findOne({ _id: projectObjectId });
  if (!project) throw new Error("Project not found");

  let parentObjectId: ObjectId | null = null;
  let parentPath = "";

  if (input.parentId) {
    if (!ObjectId.isValid(input.parentId)) throw new Error("Invalid parent folder");
    const parent = await db.collection<FolderDoc>("folders").findOne({
      _id: new ObjectId(input.parentId),
      projectId: projectObjectId,
    });
    if (!parent) throw new Error("Parent folder not found");
    parentObjectId = parent._id;
    parentPath = parent.path;
  }

  const existing = await db.collection<FolderDoc>("folders").findOne({
    projectId: projectObjectId,
    parentId: parentObjectId,
    name: trimmed,
  });
  if (existing) throw new Error("A folder with that name already exists here");

  const now = new Date();
  const path = `${parentPath}/${trimmed}`.replace(/\/+/g, "/");
  const publicShareToken = randomBytes(16).toString("hex");
  const shareSlug = await uniqueShareSlug(
    `${project.slug || "project"}-${trimmed}`,
  );

  const doc = {
    projectId: projectObjectId,
    parentId: parentObjectId,
    name: trimmed,
    path,
    sharingEnabled: true,
    publicShareToken,
    shareSlug,
    createdAt: now,
    updatedAt: now,
  };

  const result = await db.collection("folders").insertOne(doc);
  const created = await db
    .collection<FolderDoc>("folders")
    .findOne({ _id: result.insertedId });
  if (!created) throw new Error("Failed to create folder");
  return toFolderDTO(created, input.origin);
}

export async function renameFolder(
  id: string,
  name: string,
  origin?: string,
) {
  if (!ObjectId.isValid(id)) return null;
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Folder name is required");

  const db = await getDb();
  const folderId = new ObjectId(id);
  const folder = await db.collection<FolderDoc>("folders").findOne({ _id: folderId });
  if (!folder) return null;

  const sibling = await db.collection<FolderDoc>("folders").findOne({
    projectId: folder.projectId,
    parentId: folder.parentId,
    name: trimmed,
    _id: { $ne: folderId },
  });
  if (sibling) throw new Error("A folder with that name already exists here");

  const oldPath = folder.path;
  const parentPath = oldPath.slice(0, oldPath.lastIndexOf("/")) || "";
  const newPath = `${parentPath}/${trimmed}`.replace(/\/+/g, "/");
  const now = new Date();

  await db.collection<FolderDoc>("folders").updateOne(
    { _id: folderId },
    { $set: { name: trimmed, path: newPath, updatedAt: now } },
  );

  const descendants = await db
    .collection<FolderDoc>("folders")
    .find({
      projectId: folder.projectId,
      path: { $regex: `^${escapeRegex(oldPath)}/` },
    })
    .toArray();

  if (descendants.length > 0) {
    await db.collection<FolderDoc>("folders").bulkWrite(
      descendants.map((child) => ({
        updateOne: {
          filter: { _id: child._id },
          update: {
            $set: {
              path: child.path.replace(oldPath, newPath),
              updatedAt: now,
            },
          },
        },
      })),
    );
  }

  return getFolderById(id, origin);
}

/** Ensure a folder has a public share slug/token (for older rows). */
export async function ensureFolderShare(id: string, origin?: string) {
  if (!ObjectId.isValid(id)) return null;
  const db = await getDb();
  const folderId = new ObjectId(id);
  const folder = await db.collection<FolderDoc>("folders").findOne({ _id: folderId });
  if (!folder) return null;

  if (folder.publicShareToken && folder.shareSlug) {
    if (!folder.sharingEnabled) {
      await db.collection<FolderDoc>("folders").updateOne(
        { _id: folderId },
        { $set: { sharingEnabled: true, updatedAt: new Date() } },
      );
    }
    return getFolderById(id, origin);
  }

  const project = await db
    .collection<ProjectDoc>("projects")
    .findOne({ _id: folder.projectId });

  const publicShareToken =
    folder.publicShareToken ?? randomBytes(16).toString("hex");
  const shareSlug =
    folder.shareSlug ??
    (await uniqueShareSlug(
      `${project?.slug || "project"}-${folder.name}`,
      folderId,
    ));

  await db.collection<FolderDoc>("folders").updateOne(
    { _id: folderId },
    {
      $set: {
        sharingEnabled: true,
        publicShareToken,
        shareSlug,
        updatedAt: new Date(),
      },
    },
  );

  return getFolderById(id, origin);
}

export async function regenerateFolderShareLink(id: string, origin?: string) {
  if (!ObjectId.isValid(id)) return null;
  const db = await getDb();
  const folderId = new ObjectId(id);
  const folder = await db.collection<FolderDoc>("folders").findOne({ _id: folderId });
  if (!folder) return null;

  const project = await db
    .collection<ProjectDoc>("projects")
    .findOne({ _id: folder.projectId });

  const publicShareToken = randomBytes(16).toString("hex");
  const shareSlug =
    folder.shareSlug ??
    (await uniqueShareSlug(`${project?.slug || "project"}-${folder.name}`, folderId));

  await db.collection<FolderDoc>("folders").updateOne(
    { _id: folderId },
    {
      $set: {
        sharingEnabled: true,
        publicShareToken,
        shareSlug,
        updatedAt: new Date(),
      },
    },
  );

  return getFolderById(id, origin);
}

export async function deleteFolderCascade(id: string) {
  if (!ObjectId.isValid(id)) return false;
  const db = await getDb();
  const folderId = new ObjectId(id);
  const folder = await db.collection<FolderDoc>("folders").findOne({ _id: folderId });
  if (!folder) return false;

  const descendants = await db
    .collection<FolderDoc>("folders")
    .find({
      projectId: folder.projectId,
      path: { $regex: `^${escapeRegex(folder.path)}(/|$)` },
    })
    .toArray();

  const folderIds = descendants.map((item) => item._id);
  const files = await db
    .collection<FileDoc>("files")
    .find({ folderId: { $in: folderIds } })
    .toArray();

  const keys = files.map((file) => file.s3Key);
  await deleteS3Objects(keys);

  const removedBytes = files.reduce((sum, file) => sum + file.size, 0);
  if (files.length > 0) {
    await db.collection<FileDoc>("files").deleteMany({
      folderId: { $in: folderIds },
    });
  }

  await db.collection<FolderDoc>("folders").deleteMany({
    _id: { $in: folderIds },
  });

  if (removedBytes > 0) {
    await db.collection<ProjectDoc>("projects").updateOne(
      { _id: folder.projectId },
      {
        $inc: { storageBytes: -removedBytes },
        $set: { updatedAt: new Date() },
      },
    );
  }

  return true;
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
