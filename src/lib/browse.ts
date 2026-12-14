import { ObjectId } from "mongodb";
import { getDb } from "@/lib/db";
import { listFilesInFolder } from "@/lib/files";
import { getBreadcrumbs, getFolderById, listChildFolders } from "@/lib/folders";
import type { ProjectDoc } from "@/lib/types";

export async function browseProjectFolder(input: {
  projectId: string;
  folderId: string | null;
  origin?: string;
}) {
  if (!ObjectId.isValid(input.projectId)) {
    throw new Error("Invalid project");
  }

  const db = await getDb();
  const project = await db
    .collection<ProjectDoc>("projects")
    .findOne({ _id: new ObjectId(input.projectId) });
  if (!project) throw new Error("Project not found");

  let currentFolder = null;
  if (input.folderId) {
    currentFolder = await getFolderById(input.folderId, input.origin);
    if (!currentFolder || currentFolder.projectId !== input.projectId) {
      throw new Error("Folder not found");
    }
  }

  const [folders, files, breadcrumbs] = await Promise.all([
    listChildFolders(input.projectId, input.folderId, input.origin),
    listFilesInFolder(input.projectId, input.folderId),
    getBreadcrumbs(input.projectId, project.name, input.folderId),
  ]);

  return {
    project: {
      id: project._id.toHexString(),
      name: project.name,
      storageBytes: project.storageBytes,
    },
    folder: currentFolder,
    folders,
    files,
    breadcrumbs,
  };
}
