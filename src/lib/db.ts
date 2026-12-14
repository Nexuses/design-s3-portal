import { MongoClient, type Db } from "mongodb";

declare global {
  // eslint-disable-next-line no-var
  var _mongoClientPromise: Promise<MongoClient> | undefined;
  // eslint-disable-next-line no-var
  var _mongoIndexesPromise: Promise<void> | undefined;
}

export async function getDb(): Promise<Db> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI is not set");
  }

  if (!global._mongoClientPromise) {
    global._mongoClientPromise = new MongoClient(uri, {
      maxPoolSize: 20,
      minPoolSize: 1,
      maxIdleTimeMS: 60_000,
      serverSelectionTimeoutMS: 8_000,
      connectTimeoutMS: 8_000,
    }).connect();
  }

  const client = await global._mongoClientPromise;
  const db = client.db("asset_portal");

  if (!global._mongoIndexesPromise) {
    global._mongoIndexesPromise = ensureIndexes(db).catch((err) => {
      console.error("Mongo index ensure failed:", err);
      global._mongoIndexesPromise = undefined;
    });
  }

  return db;
}

async function ensureIndexes(db: Db) {
  await Promise.all([
    db.collection("projects").createIndexes([
      { key: { slug: 1 }, unique: true, name: "projects_slug_unique" },
      { key: { publicShareToken: 1 }, sparse: true, name: "projects_share_token" },
      { key: { updatedAt: -1 }, name: "projects_updatedAt" },
    ]),
    db.collection("folders").createIndexes([
      { key: { shareSlug: 1 }, unique: true, sparse: true, name: "folders_shareSlug_unique" },
      { key: { publicShareToken: 1 }, sparse: true, name: "folders_share_token" },
      { key: { projectId: 1, parentId: 1, name: 1 }, name: "folders_parent_name" },
      { key: { projectId: 1, path: 1 }, name: "folders_project_path" },
    ]),
    db.collection("files").createIndexes([
      { key: { projectId: 1, folderId: 1, createdAt: -1 }, name: "files_folder_created" },
      { key: { createdAt: -1 }, name: "files_createdAt" },
    ]),
  ]);
}
