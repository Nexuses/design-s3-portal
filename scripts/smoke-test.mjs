/**
 * Smoke tests for core public + auth-gated APIs.
 * Usage: node --env-file=.env.local scripts/smoke-test.mjs
 */
import { MongoClient, ObjectId } from "mongodb";
import { randomBytes } from "node:crypto";

const BASE_URL = process.env.BASE_URL || "http://127.0.0.1:3000";
const MONGODB_URI = process.env.MONGODB_URI;
const DB_NAME = process.env.MONGODB_DB || "asset_portal";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function main() {
  const results = [];

  // Public home
  {
    const res = await fetch(`${BASE_URL}/`);
    results.push({ name: "GET / → 200", pass: res.status === 200, detail: String(res.status) });
  }

  // Admin login page
  {
    const res = await fetch(`${BASE_URL}/admin`);
    results.push({ name: "GET /admin → 200", pass: res.status === 200, detail: String(res.status) });
  }

  // Protected API without auth
  {
    const res = await fetch(`${BASE_URL}/api/projects`);
    results.push({
      name: "GET /api/projects unauth → 401",
      pass: res.status === 401,
      detail: String(res.status),
    });
  }

  // Login + authenticated project list
  let cookie = "";
  if (ADMIN_EMAIL && ADMIN_PASSWORD) {
    const login = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
    });
    const setCookie = login.headers.getSetCookie?.() ?? [];
    cookie = setCookie.map((c) => c.split(";")[0]).join("; ");
    if (!cookie) {
      const raw = login.headers.get("set-cookie");
      if (raw) cookie = raw.split(",").map((c) => c.split(";")[0].trim()).join("; ");
    }
    results.push({
      name: "POST /api/auth/login → 200 + cookie",
      pass: login.status === 200 && Boolean(cookie),
      detail: `status=${login.status} cookie=${Boolean(cookie)}`,
    });

    const projects = await fetch(`${BASE_URL}/api/projects`, {
      headers: { Cookie: cookie },
    });
    const projectsJson = await projects.json();
    results.push({
      name: "GET /api/projects auth → 200",
      pass: projects.status === 200 && Array.isArray(projectsJson.projects),
      detail: String(projects.status),
    });

    const dash = await fetch(`${BASE_URL}/api/dashboard`, {
      headers: { Cookie: cookie },
    });
    results.push({
      name: "GET /api/dashboard auth → 200",
      pass: dash.status === 200,
      detail: String(dash.status),
    });
  } else {
    results.push({
      name: "Auth smoke (ADMIN_EMAIL/PASSWORD)",
      pass: false,
      detail: "missing env",
    });
  }

  // Public share fixture checks (requires Mongo)
  if (MONGODB_URI) {
    const client = new MongoClient(MONGODB_URI);
    await client.connect();
    const db = client.db(DB_NAME);
    const stamp = Date.now().toString(36);
    const projectId = new ObjectId();
    const folderId = new ObjectId();
    const fileId = new ObjectId();
    const token = randomBytes(16).toString("hex");
    const shareSlug = `smoke-share-${stamp}`;
    const now = new Date();

    try {
      await db.collection("projects").insertOne({
        _id: projectId,
        name: "Smoke Share",
        slug: shareSlug,
        logoS3Key: null,
        logoUrl: null,
        storageBytes: 100,
        sharingEnabled: false,
        publicShareToken: null,
        createdAt: now,
        updatedAt: now,
      });
      await db.collection("folders").insertOne({
        _id: folderId,
        projectId,
        parentId: null,
        name: "Assets",
        path: "/Assets",
        sharingEnabled: true,
        publicShareToken: token,
        shareSlug,
        createdAt: now,
        updatedAt: now,
      });
      await db.collection("files").insertOne({
        _id: fileId,
        projectId,
        folderId,
        name: "demo.html",
        mimeType: "text/html",
        size: 42,
        s3Key: `smoke/${stamp}/demo.html`,
        s3Url: `https://example.com/smoke/${stamp}/demo.html`,
        createdAt: now,
        updatedAt: now,
      });

      const html = await fetch(`${BASE_URL}/share/${shareSlug}`);
      const htmlText = await html.text();
      results.push({
        name: "GET /share/{slug} → 200 with inventory",
        pass:
          html.status === 200 &&
          htmlText.includes("Assets") &&
          htmlText.includes("demo.html"),
        detail: String(html.status),
      });

      const json = await fetch(`${BASE_URL}/api/public/folders/${shareSlug}`);
      const body = await json.json();
      results.push({
        name: "GET /api/public/folders/{slug} → 200",
        pass:
          json.status === 200 &&
          body?.folder?.name === "Assets" &&
          Array.isArray(body.items),
        detail: String(json.status),
      });

      const browse = await fetch(`${BASE_URL}/api/share/f/${shareSlug}/browse`);
      results.push({
        name: "GET /api/share/f/{slug}/browse → 200",
        pass: browse.status === 200,
        detail: String(browse.status),
      });

      await db.collection("folders").updateOne(
        { _id: folderId },
        { $set: { sharingEnabled: false } },
      );
      const disabled = await fetch(`${BASE_URL}/api/public/folders/${shareSlug}`);
      results.push({
        name: "Disabled share JSON → 404",
        pass: disabled.status === 404,
        detail: String(disabled.status),
      });
    } finally {
      await db.collection("files").deleteOne({ _id: fileId });
      await db.collection("folders").deleteOne({ _id: folderId });
      await db.collection("projects").deleteOne({ _id: projectId });
      await client.close();
    }
  }

  let failed = 0;
  for (const result of results) {
    const mark = result.pass ? "PASS" : "FAIL";
    if (!result.pass) failed += 1;
    console.log(`${mark}  ${result.name}${result.detail ? ` (${result.detail})` : ""}`);
  }
  if (failed) {
    console.error(`\n${failed} check(s) failed.`);
    process.exit(1);
  }
  console.log(`\nAll ${results.length} smoke checks passed.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
