import { ZipArchive } from "archiver";
import { PassThrough, Readable } from "node:stream";
import { listSharedProjectSubtreeFiles } from "@/lib/public-share";
import { getS3ObjectStream } from "@/lib/s3";

type RouteContext = {
  params: Promise<{ token: string }>;
};

function zipEntryName(
  currentPath: string,
  currentName: string,
  folderPath: string | null,
  fileName: string,
) {
  // Project root download: currentPath is ""
  if (!currentPath) {
    if (!folderPath) return `${currentName}/${fileName}`;
    const relative = folderPath.replace(/^\//, "");
    return `${currentName}/${relative}/${fileName}`.replace(/\\/g, "/");
  }

  if (!folderPath || folderPath === currentPath) {
    return `${currentName}/${fileName}`;
  }

  const relativeFolder = folderPath.startsWith(`${currentPath}/`)
    ? folderPath.slice(currentPath.length + 1)
    : folderPath.replace(/^\//, "");
  return `${currentName}/${relativeFolder}/${fileName}`.replace(/\\/g, "/");
}

export async function GET(request: Request, context: RouteContext) {
  const { token } = await context.params;
  const url = new URL(request.url);
  const folderId = url.searchParams.get("folderId");

  try {
    const { currentName, currentPath, files, folderById } =
      await listSharedProjectSubtreeFiles({
        token,
        folderId,
      });

    if (files.length === 0) {
      return Response.json(
        { error: "This folder has no downloadable files." },
        { status: 404 },
      );
    }

    const passThrough = new PassThrough();
    const archive = new ZipArchive({ zlib: { level: 9 } });
    archive.on("error", (error) => {
      passThrough.destroy(error);
    });
    archive.pipe(passThrough);

    void (async () => {
      try {
        for (const file of files) {
          const stream = await getS3ObjectStream(file.s3Key);
          if (!stream) continue;

          const folder = file.folderId
            ? folderById.get(file.folderId.toHexString())
            : null;

          archive.append(stream, {
            name: zipEntryName(
              currentPath,
              currentName,
              folder?.path ?? null,
              file.name,
            ),
          });
        }
        await archive.finalize();
      } catch (error) {
        archive.abort();
        passThrough.destroy(
          error instanceof Error ? error : new Error("Zip failed"),
        );
      }
    })();

    const filename = `${currentName.replace(/[^\w.-]+/g, "_") || "project"}.zip`;
    const webStream = Readable.toWeb(passThrough) as unknown as ReadableStream;

    return new Response(webStream, {
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Unable to download project.";
    const status = message.toLowerCase().includes("invalid") ? 404 : 400;
    return Response.json({ error: message }, { status });
  }
}
