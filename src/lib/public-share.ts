import { ObjectId, type WithId } from "mongodb";
import { getDb } from "@/lib/db";
import type {
  BreadcrumbItem,
  FileDoc,
  FileDTO,
  FolderDoc,
  FolderDTO,
  ProjectDoc,
  PublicInventoryItem,
} from "@/lib/types";

export type { PublicInventoryItem };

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
    $or: [{ shareSlug: slugOrToken }, { publicShareToken: slugOrToken }],
  });
  return folder;
}

export async function assertSharedAccess(input: {
  slugOrToken: string;
  folderId?: string | null;
}) {
  const shared = await resolveSharedFolder(input.slugOrToken);
  if (!shared) {
    throw new Error("This share link is invalid.");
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

  const [project, childFolders, files, breadcrumbs] = await Promise.all([
    db.collection<ProjectDoc>("projects").findOne({ _id: shared.projectId }),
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
    getPublicBreadcrumbs({
      key,
      shared,
      currentId: currentId.toHexString(),
    }),
  ]);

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
  const rows = await db
    .collection<FolderDoc>("folders")
    .aggregate<FolderDoc & { ancestors: FolderDoc[] }>([
      {
        $match: {
          _id: new ObjectId(input.currentId),
          projectId: input.shared.projectId,
        },
      },
      {
        $graphLookup: {
          from: "folders",
          startWith: "$parentId",
          connectFromField: "parentId",
          connectToField: "_id",
          as: "ancestors",
          restrictSearchWithMatch: { projectId: input.shared.projectId },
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
    if (!folder || !isUnderSharedRoot(input.shared, folder)) break;
    chain.unshift(folder);
    if (folder._id.equals(input.shared._id)) break;
    cursor = folder.parentId;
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

export async function resolveSharedProject(token: string) {
  if (!token?.trim()) return null;
  const db = await getDb();
  return db.collection<ProjectDoc>("projects").findOne({
    publicShareToken: token,
  });
}

function projectRootDTO(
  project: WithId<ProjectDoc>,
  origin?: string,
): FolderDTO {
  const shareUrl = origin
    ? `${origin}/share/p/${project.publicShareToken}`
    : `/share/p/${project.publicShareToken}`;
  const jsonUrl = origin
    ? `${origin}/api/public/projects/${project.publicShareToken}`
    : `/api/public/projects/${project.publicShareToken}`;

  return {
    id: project._id.toHexString(),
    projectId: project._id.toHexString(),
    parentId: null,
    name: project.name,
    path: "/",
    sharingEnabled: true,
    publicShareToken: project.publicShareToken,
    shareSlug: null,
    publicShareUrl: shareUrl,
    jsonUrl,
    createdAt: project.createdAt.toISOString(),
    updatedAt: project.updatedAt.toISOString(),
  };
}

export async function assertSharedProjectAccess(input: {
  token: string;
  folderId?: string | null;
}) {
  const project = await resolveSharedProject(input.token);
  if (!project) {
    throw new Error("This share link is invalid.");
  }

  const root = projectRootDTO(project);
  if (
    !input.folderId ||
    input.folderId === project._id.toHexString()
  ) {
    return { project, current: null as FolderDoc | null, root };
  }

  if (!ObjectId.isValid(input.folderId)) {
    throw new Error("Folder not found.");
  }

  const db = await getDb();
  const current = await db.collection<FolderDoc>("folders").findOne({
    _id: new ObjectId(input.folderId),
    projectId: project._id,
  });
  if (!current) {
    throw new Error("Folder not found or not included in this share.");
  }

  return { project, current, root };
}

async function getProjectPublicBreadcrumbs(input: {
  token: string;
  project: ProjectDoc;
  currentId: string | null;
}): Promise<BreadcrumbItem[]> {
  const crumbs: BreadcrumbItem[] = [
    {
      id: input.project._id.toHexString(),
      name: input.project.name,
      href: `/share/p/${input.token}`,
    },
  ];

  if (!input.currentId || input.currentId === input.project._id.toHexString()) {
    return crumbs;
  }

  const db = await getDb();
  const rows = await db
    .collection<FolderDoc>("folders")
    .aggregate<FolderDoc & { ancestors: FolderDoc[] }>([
      {
        $match: {
          _id: new ObjectId(input.currentId),
          projectId: input.project._id,
        },
      },
      {
        $graphLookup: {
          from: "folders",
          startWith: "$parentId",
          connectFromField: "parentId",
          connectToField: "_id",
          as: "ancestors",
          restrictSearchWithMatch: { projectId: input.project._id },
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
      href: `/share/p/${input.token}/f/${folder._id.toHexString()}`,
    });
  }

  return crumbs;
}

export async function browseSharedProject(input: {
  token: string;
  folderId?: string | null;
  origin?: string;
}) {
  const { project, current } = await assertSharedProjectAccess({
    token: input.token,
    folderId: input.folderId,
  });

  const db = await getDb();
  const parentId = current?._id ?? null;
  const folderDto = current
    ? toFolderDTO(current, input.origin)
    : projectRootDTO(project, input.origin);

  const [childFolders, files, breadcrumbs] = await Promise.all([
    db
      .collection<FolderDoc>("folders")
      .find({
        projectId: project._id,
        parentId,
      })
      .sort({ name: 1 })
      .toArray(),
    db
      .collection<FileDoc>("files")
      .find({
        projectId: project._id,
        folderId: parentId,
      })
      .sort({ createdAt: -1 })
      .toArray(),
    getProjectPublicBreadcrumbs({
      token: input.token,
      project,
      currentId: current?._id.toHexString() ?? null,
    }),
  ]);

  const shareUrl = input.origin
    ? `${input.origin}/share/p/${input.token}`
    : `/share/p/${input.token}`;

  return {
    project: {
      id: project._id.toHexString(),
      name: project.name,
      slug: project.slug,
    },
    root: projectRootDTO(project, input.origin),
    folder: folderDto,
    folders: childFolders.map((folder) => toFolderDTO(folder, input.origin)),
    files: files.map((file) => toFileDTO(file)),
    breadcrumbs,
    shareUrl,
    jsonUrl: input.origin
      ? `${input.origin}/api/public/projects/${input.token}`
      : `/api/public/projects/${input.token}`,
    shareKey: input.token,
    shareKind: "project" as const,
  };
}

export async function listSharedProjectSubtreeFiles(input: {
  token: string;
  folderId?: string | null;
}) {
  const { project, current } = await assertSharedProjectAccess({
    token: input.token,
    folderId: input.folderId,
  });

  const db = await getDb();

  if (!current) {
    const [folders, files] = await Promise.all([
      db
        .collection<FolderDoc>("folders")
        .find({ projectId: project._id })
        .toArray(),
      db
        .collection<FileDoc>("files")
        .find({ projectId: project._id })
        .toArray(),
    ]);

    return {
      project,
      currentName: project.name,
      currentPath: "",
      files,
      folderById: new Map(
        folders.map((folder) => [folder._id.toHexString(), folder]),
      ),
    };
  }

  const descendantFolders = await db
    .collection<FolderDoc>("folders")
    .find({
      projectId: project._id,
      path: { $regex: `^${escapeRegex(current.path)}(/|$)` },
    })
    .toArray();

  const folderIds = descendantFolders.map((folder) => folder._id);
  const files = await db
    .collection<FileDoc>("files")
    .find({
      projectId: project._id,
      folderId: { $in: folderIds },
    })
    .toArray();

  return {
    project,
    currentName: current.name,
    currentPath: current.path,
    files,
    folderById: new Map(
      descendantFolders.map((folder) => [folder._id.toHexString(), folder]),
    ),
  };
}

export async function buildPublicProjectInventory(input: {
  token: string;
  origin?: string;
}) {
  const project = await resolveSharedProject(input.token);
  if (!project) {
    throw new Error("This share link is invalid.");
  }

  const db = await getDb();
  const [folders, files] = await Promise.all([
    db
      .collection<FolderDoc>("folders")
      .find({ projectId: project._id })
      .sort({ path: 1 })
      .toArray(),
    db
      .collection<FileDoc>("files")
      .find({ projectId: project._id })
      .sort({ name: 1 })
      .toArray(),
  ]);

  const childrenByParent = new Map<string, FolderDoc[]>();
  for (const folder of folders) {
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

  function fileItems(folderKey: string): PublicInventoryItem[] {
    return (filesByFolder.get(folderKey) ?? []).map((file) => ({
      type: "file" as const,
      id: file._id.toHexString(),
      name: file.name,
      mimeType: file.mimeType,
      size: file.size,
      url: file.s3Url,
      downloadUrl: file.s3Url,
    }));
  }

  function buildNode(
    folder: FolderDoc,
  ): Extract<PublicInventoryItem, { type: "folder" }> {
    const childFolders = childrenByParent.get(folder._id.toHexString()) ?? [];
    return {
      type: "folder",
      id: folder._id.toHexString(),
      name: folder.name,
      path: folder.path,
      children: [
        ...childFolders.map((child) => buildNode(child)),
        ...fileItems(folder._id.toHexString()),
      ],
    };
  }

  const rootFolders = childrenByParent.get("") ?? [];
  const items: PublicInventoryItem[] = [
    ...rootFolders.map((folder) => buildNode(folder)),
    ...fileItems(""),
  ];

  const shareUrl = input.origin
    ? `${input.origin}/share/p/${input.token}`
    : `/share/p/${input.token}`;
  const jsonUrl = input.origin
    ? `${input.origin}/api/public/projects/${input.token}`
    : `/api/public/projects/${input.token}`;

  return {
    project: {
      id: project._id.toHexString(),
      name: project.name,
      slug: project.slug,
    },
    folder: {
      id: project._id.toHexString(),
      name: project.name,
      path: "/",
      shareSlug: null,
      shareUrl,
    },
    jsonUrl,
    generatedAt: new Date().toISOString(),
    items,
  };
}

export async function buildPublicFolderInventory(input: {
  slugOrToken: string;
  origin?: string;
}) {
  const shared = await resolveSharedFolder(input.slugOrToken);
  if (!shared) {
    throw new Error("This share link is invalid.");
  }

  const db = await getDb();
  const [project, folders] = await Promise.all([
    db.collection<ProjectDoc>("projects").findOne({ _id: shared.projectId }),
    db
      .collection<FolderDoc>("folders")
      .find({
        projectId: shared.projectId,
        path: { $regex: `^${escapeRegex(shared.path)}(/|$)` },
      })
      .sort({ path: 1 })
      .toArray(),
  ]);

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
