import { ObjectId, type WithId } from "mongodb";
import { getDb } from "@/lib/db";
import type {
  BreadcrumbItem,
  FileDoc,
  FileDTO,
  FolderDoc,
  FolderDTO,
  ProjectDoc,
} from "@/lib/types";

function toFolderDTO(folder: WithId<FolderDoc>, origin?: string): FolderDTO {
  const shareSlug = folder.shareSlug ?? null;
  const publicShareUrl =
    folder.sharingEnabled && shareSlug
      ? origin
        ? `${origin}/share/${shareSlug}`
        : `/share/${shareSlug}`
      : folder.sharingEnabled && folder.publicShareToken
        ? origin
          ? `${origin}/share/f/${folder.publicShareToken}`
          : `/share/f/${folder.publicShareToken}`
        : null;

  const jsonKey = shareSlug || folder.publicShareToken;
  const jsonUrl =
    folder.sharingEnabled && jsonKey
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
    sharingEnabled: folder.sharingEnabled,
    publicShareToken: folder.publicShareToken,
    shareSlug,
    publicShareUrl,
    jsonUrl,
    createdAt: folder.createdAt.toISOString(),
    updatedAt: folder.updatedAt.toISOString(),
  };
}

function toFileDTO(file: WithId<FileDoc>): FileDTO {
  const updatedAt = file.updatedAt ?? file.createdAt;
  return {
    id: file._id.toHexString(),
    projectId: file.projectId.toHexString(),
    folderId: file.folderId ? file.folderId.toHexString() : null,
    name: file.name,
    mimeType: file.mimeType,
    size: file.size,
    s3Url: file.s3Url,
    createdAt: file.createdAt.toISOString(),
    updatedAt: updatedAt.toISOString(),
  };
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function isUnderSharedRoot(shared: FolderDoc, candidate: FolderDoc) {
  if (!shared.projectId.equals(candidate.projectId)) return false;
  if (shared._id.equals(candidate._id)) return true;
  return (
    candidate.path === shared.path ||
    candidate.path.startsWith(`${shared.path}/`)
  );
}

function shareKey(folder: FolderDoc) {
  return folder.shareSlug || folder.publicShareToken || folder._id.toHexString();
}

export async function resolveSharedFolder(slugOrToken: string) {
  if (!slugOrToken?.trim()) return null;
  const db = await getDb();
  const folder = await db.collection<FolderDoc>("folders").findOne({
    sharingEnabled: true,
    $or: [
      { shareSlug: slugOrToken },
      { publicShareToken: slugOrToken },
    ],
  });
  return folder;
}

export async function assertSharedAccess(input: {
  slugOrToken: string;
  folderId?: string | null;
}) {
  const shared = await resolveSharedFolder(input.slugOrToken);
  if (!shared) {
    throw new Error("This share link is invalid or sharing has been disabled.");
  }

  if (!input.folderId || input.folderId === shared._id.toHexString()) {
    return { shared, current: shared };
  }

  if (!ObjectId.isValid(input.folderId)) {
    throw new Error("Folder not found.");
  }

  const db = await getDb();
  const current = await db.collection<FolderDoc>("folders").findOne({
    _id: new ObjectId(input.folderId),
    projectId: shared.projectId,
  });

  if (!current || !isUnderSharedRoot(shared, current)) {
    throw new Error("Folder not found or not included in this share.");
  }

  return { shared, current };
}

export async function browseSharedFolder(input: {
  slugOrToken: string;
  folderId?: string | null;
  origin?: string;
}) {
  const { shared, current } = await assertSharedAccess({
    slugOrToken: input.slugOrToken,
    folderId: input.folderId,
  });

  const db = await getDb();
  const currentId = current._id;
  const key = shareKey(shared);

  const project = await db
    .collection<ProjectDoc>("projects")
    .findOne({ _id: shared.projectId });

  const [childFolders, files] = await Promise.all([
    db
      .collection<FolderDoc>("folders")
      .find({
        projectId: shared.projectId,
        parentId: currentId,
      })
      .sort({ name: 1 })
      .toArray(),
    db
      .collection<FileDoc>("files")
      .find({
        projectId: shared.projectId,
        folderId: currentId,
      })
      .sort({ createdAt: -1 })
      .toArray(),
  ]);

  const breadcrumbs = await getPublicBreadcrumbs({
    key,
    shared,
    currentId: currentId.toHexString(),
  });

  const shareUrl = input.origin
    ? `${input.origin}/share/${key}`
    : `/share/${key}`;

  return {
    project: project
      ? { id: project._id.toHexString(), name: project.name, slug: project.slug }
      : null,
    root: toFolderDTO(shared, input.origin),
    folder: toFolderDTO(current, input.origin),
    folders: childFolders.map((folder) => toFolderDTO(folder, input.origin)),
    files: files.map((file) => toFileDTO(file)),
    breadcrumbs,
    shareUrl,
    jsonUrl: input.origin
      ? `${input.origin}/api/public/folders/${key}`
      : `/api/public/folders/${key}`,
    shareKey: key,
  };
}

async function getPublicBreadcrumbs(input: {
  key: string;
  shared: FolderDoc;
  currentId: string;
}): Promise<BreadcrumbItem[]> {
  const crumbs: BreadcrumbItem[] = [
    {
      id: input.shared._id.toHexString(),
      name: input.shared.name,
      href: `/share/${input.key}`,
    },
  ];

  if (input.currentId === input.shared._id.toHexString()) {
    return crumbs;
  }

  const db = await getDb();
  const chain: FolderDoc[] = [];
  let currentId: ObjectId | null = new ObjectId(input.currentId);

  while (currentId) {
    const folder: FolderDoc | null = await db
      .collection<FolderDoc>("folders")
      .findOne({ _id: currentId, projectId: input.shared.projectId });
    if (!folder) break;
    if (!isUnderSharedRoot(input.shared, folder)) break;
    chain.unshift(folder);
    if (folder._id.equals(input.shared._id)) break;
    currentId = folder.parentId;
  }

  for (const folder of chain) {
    if (folder._id.equals(input.shared._id)) continue;
    crumbs.push({
      id: folder._id.toHexString(),
      name: folder.name,
      href: `/share/${input.key}/f/${folder._id.toHexString()}`,
    });
  }

  return crumbs;
}

export async function listSharedSubtreeFiles(input: {
  slugOrToken: string;
  folderId?: string | null;
}) {
  const { shared, current } = await assertSharedAccess({
    slugOrToken: input.slugOrToken,
    folderId: input.folderId,
  });

  const db = await getDb();
  const descendantFolders = await db
    .collection<FolderDoc>("folders")
    .find({
      projectId: shared.projectId,
      path: { $regex: `^${escapeRegex(current.path)}(/|$)` },
    })
    .toArray();

  const folderIds = descendantFolders.map((folder) => folder._id);
  const files = await db
    .collection<FileDoc>("files")
    .find({
      projectId: shared.projectId,
      folderId: { $in: folderIds },
    })
    .toArray();

  return {
    shared,
    current,
    files,
    folderById: new Map(
      descendantFolders.map((folder) => [folder._id.toHexString(), folder]),
    ),
  };
}

export type PublicInventoryItem =
  | {
      type: "file";
      id: string;
      name: string;
      mimeType: string;
      size: number;
      url: string;
      downloadUrl: string;
    }
  | {
      type: "folder";
      id: string;
      name: string;
      path: string;
      children: PublicInventoryItem[];
    };

export async function buildPublicFolderInventory(input: {
  slugOrToken: string;
  origin?: string;
}) {
  const shared = await resolveSharedFolder(input.slugOrToken);
  if (!shared) {
    throw new Error("This share link is invalid or sharing has been disabled.");
  }

  const db = await getDb();
  const project = await db
    .collection<ProjectDoc>("projects")
    .findOne({ _id: shared.projectId });

  const folders = await db
    .collection<FolderDoc>("folders")
    .find({
      projectId: shared.projectId,
      path: { $regex: `^${escapeRegex(shared.path)}(/|$)` },
    })
    .sort({ path: 1 })
    .toArray();

  const folderIds = folders.map((folder) => folder._id);
  const files = await db
    .collection<FileDoc>("files")
    .find({
      projectId: shared.projectId,
      folderId: { $in: folderIds },
    })
    .sort({ name: 1 })
    .toArray();

  const childrenByParent = new Map<string, FolderDoc[]>();
  for (const folder of folders) {
    if (folder._id.equals(shared._id)) continue;
    const parentKey = folder.parentId?.toHexString() ?? "";
    const list = childrenByParent.get(parentKey) ?? [];
    list.push(folder);
    childrenByParent.set(parentKey, list);
  }

  const filesByFolder = new Map<string, FileDoc[]>();
  for (const file of files) {
    const key = file.folderId?.toHexString() ?? "";
    const list = filesByFolder.get(key) ?? [];
    list.push(file);
    filesByFolder.set(key, list);
  }

  function buildNode(
    folder: FolderDoc,
  ): Extract<PublicInventoryItem, { type: "folder" }> {
    const childFolders = childrenByParent.get(folder._id.toHexString()) ?? [];
    const childFiles = filesByFolder.get(folder._id.toHexString()) ?? [];
    const children: PublicInventoryItem[] = [
      ...childFolders.map((child) => buildNode(child)),
      ...childFiles.map((file) => ({
        type: "file" as const,
        id: file._id.toHexString(),
        name: file.name,
        mimeType: file.mimeType,
        size: file.size,
        url: file.s3Url,
        downloadUrl: file.s3Url,
      })),
    ];

    return {
      type: "folder",
      id: folder._id.toHexString(),
      name: folder.name,
      path: folder.path,
      children,
    };
  }

  const rootNode = buildNode(shared);
  const key = shareKey(shared);
  const shareUrl = input.origin
    ? `${input.origin}/share/${key}`
    : `/share/${key}`;
  const jsonUrl = input.origin
    ? `${input.origin}/api/public/folders/${key}`
    : `/api/public/folders/${key}`;

  return {
    project: project
      ? {
          id: project._id.toHexString(),
          name: project.name,
          slug: project.slug,
        }
      : null,
    folder: {
      id: shared._id.toHexString(),
      name: shared.name,
      path: shared.path,
      shareSlug: shared.shareSlug,
      shareUrl,
    },
    jsonUrl,
    generatedAt: new Date().toISOString(),
    items: rootNode.children,
  };
}
