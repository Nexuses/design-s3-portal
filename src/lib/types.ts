import type { ObjectId } from "mongodb";

export type ProjectDoc = {
  _id: ObjectId;
  name: string;
  slug: string;
  logoS3Key: string | null;
  logoUrl: string | null;
  storageBytes: number;
  sharingEnabled: boolean;
  publicShareToken: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type FolderDoc = {
  _id: ObjectId;
  projectId: ObjectId;
  parentId: ObjectId | null;
  name: string;
  path: string;
  sharingEnabled: boolean;
  publicShareToken: string | null;
  shareSlug: string | null;
  createdAt: Date;
  updatedAt: Date;
};

export type FileDoc = {
  _id: ObjectId;
  projectId: ObjectId;
  folderId: ObjectId | null;
  name: string;
  mimeType: string;
  size: number;
  s3Key: string;
  s3Url: string;
  createdAt: Date;
  updatedAt?: Date;
};

export type ProjectDTO = {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  storageBytes: number;
  sharingEnabled: boolean;
  publicShareToken: string | null;
  publicShareUrl: string | null;
  createdAt: string;
  updatedAt: string;
};

export type FolderDTO = {
  id: string;
  projectId: string;
  parentId: string | null;
  name: string;
  path: string;
  sharingEnabled: boolean;
  publicShareToken: string | null;
  shareSlug: string | null;
  publicShareUrl: string | null;
  jsonUrl: string | null;
  createdAt: string;
  updatedAt: string;
};

export type FileDTO = {
  id: string;
  projectId: string;
  folderId: string | null;
  projectName?: string;
  name: string;
  mimeType: string;
  size: number;
  s3Url: string;
  createdAt: string;
  updatedAt: string;
};

export type BreadcrumbItem = {
  id: string | null;
  name: string;
  href: string;
};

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
