/**
 * Create completed-work Linear issues under the Design S3 Portal project.
 * Usage:
 *   set LINEAR_API_KEY=lin_api_...
 *   node scripts/create-linear-issues.mjs
 *
 * Or: node --env-file=.env.local scripts/create-linear-issues.mjs
 */
const API = "https://api.linear.app/graphql";
const PROJECT_URL_SLUG = "design-s3-portal-0ba20d1c1772";

const ISSUES = [
  {
    title: "Scaffold Next.js portal and brand foundation",
    description: `## Summary
Bootstrapped the Next.js App Router app and applied Nexuses branding.

## Done
- Next.js project scaffold
- Logo + theme CSS variables
- Root layout, fonts, favicon
- Base admin shell structure`,
  },
  {
    title: "Admin authentication and protected routes",
    description: `## Summary
Env-based admin login with session cookies and route protection.

## Done
- Login form and session JWT cookie
- \`/api/auth/login\` and logout
- Proxy/middleware guarding \`/admin/*\`
- Home and \`/login\` show admin login; \`/admin\` redirects to login`,
  },
  {
    title: "MongoDB + S3 data layer",
    description: `## Summary
Wired MongoDB metadata storage and AWS S3 helpers for asset files.

## Done
- Mongo client/db helpers
- Projects, folders, files document models
- S3 upload/delete/stream helpers
- Env wiring for AWS and Mongo`,
  },
  {
    title: "Projects CRUD, logos, and dashboard",
    description: `## Summary
Project management UI and dashboard stats for the asset portal.

## Done
- Create / rename / delete projects
- Project logo upload
- Dashboard totals, recent uploads, project cards
- Projects list and project workspace`,
  },
  {
    title: "Nested folders and Drive-style file manager",
    description: `## Summary
Nested folder browsing with list/gallery file management.

## Done
- Nested folder create/rename/delete
- Presigned S3 uploads of any file type
- List + gallery views, search, sort, filters
- Preview, copy link, download, delete via row menu
- File Management sidebar entry`,
  },
  {
    title: "Raise upload limit to 150MB (any file type)",
    description: `## Summary
Opened uploads to all file types including HTML and raised size cap.

## Done
- Removed MIME/extension whitelist
- Max upload size set to **150 MB**
- Upload zone copy updated`,
  },
  {
    title: "Public folder sharing with slug URLs",
    description: `## Summary
Human-readable public share links for explicitly shared folders.

## Done
- \`shareSlug\` on folders
- Enable / disable / copy / regenerate sharing from folder menu
- Primary URL: \`/share/{slug}\`
- Legacy \`/share/f/{token}\` redirects when slug exists
- Nested browse restricted to shared root`,
  },
  {
    title: "AI-friendly HTML inventory + public JSON feed",
    description: `## Summary
Made shared folders readable for AI tools and scripts.

## Done
- Server-rendered semantic inventory on share pages
- Public JSON API: \`GET /api/public/folders/{slugOrToken}\`
- Visible JSON feed link on share UI
- Folder zip download for shared trees`,
  },
  {
    title: "Mobile-responsive admin and public share UI",
    description: `## Summary
Optimized layouts for phones while keeping desktop layouts intact.

## Done
- Collapsible admin sidebar drawer
- Stacked table rows on small screens
- Responsive paddings, share header, projects list
- Viewport / safe-area handling`,
  },
  {
    title: "Polish share page UX and inventory presentation",
    description: `## Summary
Redesigned the public share experience to feel like a modern product page.

## Done
- Interactive browser first, inventory as polished card below
- Thumbnails, chips, download actions in inventory
- Sticky share header and card-based browser chrome`,
  },
  {
    title: "Production hardening, build fixes, and GitHub deploy",
    description: `## Summary
Stabilized production build and shipped to GitHub/Vercel.

## Done
- Fixed archiver ZipArchive import
- Fixed Cache Components / prerender issues on share + login routes
- \`npm run build\` green
- Smoke + share verification scripts
- Repo: https://github.com/Nexuses/design-s3-portal`,
  },
];

async function gql(apiKey, query, variables) {
  const response = await fetch(API, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: apiKey,
    },
    body: JSON.stringify({ query, variables }),
  });
  const json = await response.json();
  if (json.errors?.length) {
    throw new Error(json.errors.map((e) => e.message).join("; "));
  }
  return json.data;
}

async function main() {
  const apiKey = process.env.LINEAR_API_KEY;
  if (!apiKey) {
    console.error(
      "Missing LINEAR_API_KEY. Add it to .env.local then re-run:\n  node --env-file=.env.local scripts/create-linear-issues.mjs",
    );
    process.exit(1);
  }

  const projectData = await gql(
    apiKey,
    `query {
      projects(filter: { name: { containsIgnoreCase: "Design S3" } }, first: 20) {
        nodes { id name url slugId }
      }
      teams(first: 20) { nodes { id name key } }
    }`,
  );

  let project =
    projectData.projects.nodes.find((p) =>
      (p.url || "").includes(PROJECT_URL_SLUG),
    ) ||
    projectData.projects.nodes.find((p) =>
      p.name.toLowerCase().includes("design s3"),
    ) ||
    projectData.projects.nodes[0];

  if (!project) {
    throw new Error("Could not find Design S3 Portal project in Linear.");
  }

  const team =
    projectData.teams.nodes.find((t) => t.key === "NEX" || t.name === "Nexuses") ||
    projectData.teams.nodes[0];
  if (!team) throw new Error("No Linear team found for this API key.");

  // Prefer Done/Completed state if available
  const statesData = await gql(
    apiKey,
    `query($teamId: String!) {
      team(id: $teamId) {
        states { nodes { id name type } }
      }
    }`,
    { teamId: team.id },
  );
  const states = statesData.team.states.nodes;
  const doneState =
    states.find((s) => s.type === "completed") ||
    states.find((s) => /done|complete/i.test(s.name));

  console.log(`Project: ${project.name} (${project.id})`);
  console.log(`Team: ${team.name} (${team.key})`);
  console.log(`State: ${doneState?.name || "default"}\n`);

  const created = [];
  for (const issue of ISSUES) {
    const data = await gql(
      apiKey,
      `mutation($input: IssueCreateInput!) {
        issueCreate(input: $input) {
          success
          issue { id identifier title url }
        }
      }`,
      {
        input: {
          teamId: team.id,
          projectId: project.id,
          title: issue.title,
          description: issue.description,
          ...(doneState ? { stateId: doneState.id } : {}),
        },
      },
    );
    if (!data.issueCreate.success) {
      throw new Error(`Failed to create: ${issue.title}`);
    }
    const item = data.issueCreate.issue;
    created.push(item);
    console.log(`Created ${item.identifier}: ${item.title}`);
    console.log(`  ${item.url}`);
  }

  console.log(`\nCreated ${created.length} issues in ${project.name}.`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
