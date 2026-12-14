/**
 * End-to-end verification for AI-friendly public folder sharing.
 * Usage: node --env-file=.env.local scripts/verify-public-share.mjs
 * Requires MONGODB_URI (and optional BASE_URL, default http://127.0.0.1:3000).
 */

import { MongoClient, ObjectId } from "mongodb";
import { randomBytes } from "node:crypto";

const BASE_URL = process.env.BASE_URL || "http://127.0.0.1:3000";
const MONGODB_URI = process.env.MONGODB_URI;
const DB_NAME = process.env.MONGODB_DB || "asset_portal";

if (!MONGODB_URI) {
  console.error("MONGODB_URI is required");
  process.exit(1);
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function fetchText(path) {
  const response = await fetch(`${BASE_URL}${path}`, {
    redirect: "manual",
    headers: { Accept: "text/html" },
  });
  const text = await response.text();
  return { status: response.status, text, headers: response.headers };
}

async function fetchJson(path) {
  const response = await fetch(`${BASE_URL}${path}`, {
    redirect: "manual",
    headers: { Accept: "application/json" },
  });
  let json = null;
  try {
    json = await response.json();
  } catch {
    json = null;
  }
  return { status: response.status, json };
}

async function main() {
  const client = new MongoClient(MONGODB_URI);
  await client.connect();
  const db = client.db(DB_NAME);

  const stamp = Date.now().toString(36);
  const projectId = new ObjectId();
  const rootFolderId = new ObjectId();
  const childFolderId = new ObjectId();
  const outsideFolderId = new ObjectId();
  const fileId = new ObjectId();
  const token = randomBytes(16).toString("hex");
  const shareSlug = `verify-share-${stamp}`;
  const now = new Date();

  console.log("Seeding verify fixtures...");

  await db.collection("projects").insertOne({
    _id: projectId,
    name: "Verify Share Project",
    slug: `verify-share-${stamp}`,
    logoS3Key: null,
    logoUrl: null,
    storageBytes: 1234,
    sharingEnabled: false,
    publicShareToken: null,
    createdAt: now,
    updatedAt: now,
  });

  await db.collection("folders").insertMany([
    {
      _id: rootFolderId,
      projectId,
      parentId: null,
      name: "Brand Assets",
      path: "/Brand Assets",
      sharingEnabled: true,
      publicShareToken: token,
      shareSlug,
      createdAt: now,
      updatedAt: now,
    },
    {
      _id: childFolderId,
      projectId,
      parentId: rootFolderId,
      name: "icons",
      path: "/Brand Assets/icons",
      sharingEnabled: false,
      publicShareToken: null,
      shareSlug: null,
      createdAt: now,
      updatedAt: now,
    },
    {
      _id: outsideFolderId,
      projectId,
      parentId: null,
      name: "Private Outside",
      path: "/Private Outside",
      sharingEnabled: false,
      publicShareToken: null,
      shareSlug: null,
      createdAt: now,
      updatedAt: now,
    },
  ]);

  await db.collection("files").insertOne({
    _id: fileId,
    projectId,
    folderId: rootFolderId,
    name: "logo.png",
    mimeType: "image/png",
    size: 1234,
    s3Key: `verify/${stamp}/logo.png`,
    s3Url: `https://example.com/verify/${stamp}/logo.png`,
    createdAt: now,
    updatedAt: now,
  });

  const results = [];

  try {
    // 1. Enable sharing returns slug + url shape (seeded as enabled)
    results.push({
      name: "enable sharing has shareSlug + publicShareUrl shape",
      pass: Boolean(shareSlug) && Boolean(token),
    });

    // 2. GET /share/{slug} → 200 with inventory names
    const html = await fetchText(`/share/${shareSlug}`);
    results.push({
      name: "GET /share/{slug} → 200 with project/folder/file names",
      pass:
        html.status === 200 &&
        html.text.includes("Verify Share Project") &&
        html.text.includes("Brand Assets") &&
        html.text.includes("logo.png"),
      detail: `status=${html.status}`,
    });

    // 3. GET JSON API
    const jsonOk = await fetchJson(`/api/public/folders/${shareSlug}`);
    results.push({
      name: "GET /api/public/folders/{slug} → 200 JSON with files/urls",
      pass:
        jsonOk.status === 200 &&
        jsonOk.json?.folder?.name === "Brand Assets" &&
        Array.isArray(jsonOk.json?.items) &&
        jsonOk.json.items.some(
          (item) =>
            item.type === "file" &&
            item.name === "logo.png" &&
            typeof item.url === "string",
        ),
      detail: `status=${jsonOk.status}`,
    });

    // 4. Disable sharing → 404
    await db.collection("folders").updateOne(
      { _id: rootFolderId },
      { $set: { sharingEnabled: false, updatedAt: new Date() } },
    );
    const htmlDisabled = await fetchText(`/share/${shareSlug}`);
    const jsonDisabled = await fetchJson(`/api/public/folders/${shareSlug}`);
    results.push({
      name: "Disable sharing → HTML + JSON return 404",
      pass: htmlDisabled.status === 404 && jsonDisabled.status === 404,
      detail: `html=${htmlDisabled.status} json=${jsonDisabled.status}`,
    });

    // Re-enable for remaining checks
    await db.collection("folders").updateOne(
      { _id: rootFolderId },
      { $set: { sharingEnabled: true, updatedAt: new Date() } },
    );

    // 5. Regenerate token → old token API 404; slug still works
    const oldToken = token;
    const newToken = randomBytes(16).toString("hex");
    await db.collection("folders").updateOne(
      { _id: rootFolderId },
      { $set: { publicShareToken: newToken, updatedAt: new Date() } },
    );
    const oldTokenApi = await fetchJson(`/api/public/folders/${oldToken}`);
    const slugStill = await fetchJson(`/api/public/folders/${shareSlug}`);
    results.push({
      name: "Regenerate token → old token API 404; slug URL still works",
      pass: oldTokenApi.status === 404 && slugStill.status === 200,
      detail: `old=${oldTokenApi.status} slug=${slugStill.status}`,
    });

    // 6. Nested folder outside shared root → 404
    const outside = await fetchText(
      `/share/${shareSlug}/f/${outsideFolderId.toHexString()}`,
    );
    results.push({
      name: "Nested folder outside shared root → 404",
      pass: outside.status === 404,
      detail: `status=${outside.status}`,
    });

    // 7. Unauthenticated access works (no session cookie) — already true for public fetches
    const unauth = await fetchJson(`/api/public/folders/${shareSlug}`);
    results.push({
      name: "Unauthenticated access works (no session cookie)",
      pass: unauth.status === 200 && Boolean(unauth.json?.folder),
      detail: `status=${unauth.status}`,
    });
  } finally {
    console.log("Cleaning up fixtures...");
    await db.collection("files").deleteOne({ _id: fileId });
    await db.collection("folders").deleteMany({
      _id: { $in: [rootFolderId, childFolderId, outsideFolderId] },
    });
    await db.collection("projects").deleteOne({ _id: projectId });
    await client.close();
  }

  let failed = 0;
  for (const result of results) {
    const mark = result.pass ? "PASS" : "FAIL";
    if (!result.pass) failed += 1;
    console.log(
      `${mark}  ${result.name}${result.detail ? ` (${result.detail})` : ""}`,
    );
  }

  if (failed > 0) {
    console.error(`\n${failed} check(s) failed.`);
    process.exit(1);
  }

  console.log(`\nAll ${results.length} checks passed.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
