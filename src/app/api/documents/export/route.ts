import { NextResponse } from "next/server";
import { routeModuleAccess } from "@/app/api/route-access";
import { buildDocumentsArchive, exportDocumentsSchema, MAX_EXPORT_DOCUMENTS } from "@/lib/documents";
import { deps } from "@/lib/wiring";
import { documentFiles } from "@/app/(protected)/modules/[slug]/documents-root";

// The Document Library list's bulk "Export all document files": every attachment of
// the ticked documents, one folder per document, as a single zip.
//
// A POST, not a GET: a selection of hundreds of ids does not belong in a URL or the
// server log. So the screen fetches this and saves the blob itself, the same trade the
// photo export makes (`/api/journal/photos/zip`).
//
// Errors are JSON `{ error }` so the screen can show the message; the success body is
// the archive, with skipped files named in `X-Missing-Files`.

export async function POST(request: Request) {
  const access = await routeModuleAccess("documents");
  if (access instanceof NextResponse) return access;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Expected a JSON body." }, { status: 400 });
  }

  const parsed = exportDocumentsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: `Select between 1 and ${MAX_EXPORT_DOCUMENTS} documents.` },
      { status: 400 },
    );
  }

  let archive;
  try {
    archive = await buildDocumentsArchive(deps.documentsRepo, documentFiles(), parsed.data);
  } catch (error) {
    // Too large for one download, or no folder configured: both are things the reader
    // can act on, so the message goes back in words.
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not build that download." },
      { status: 400 },
    );
  }

  if (!archive) {
    return NextResponse.json(
      { error: "None of those documents has a file that could be read." },
      { status: 404 },
    );
  }

  return new NextResponse(new Uint8Array(archive.data), {
    headers: {
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="${archive.fileName}"; filename*=UTF-8''${encodeURIComponent(archive.fileName)}`,
      "Content-Length": String(archive.data.length),
      "X-Content-Type-Options": "nosniff",
      ...(archive.missing.length > 0
        ? { "X-Missing-Files": encodeURIComponent(archive.missing.join(", ")) }
        : {}),
      "Cache-Control": "no-store",
    },
  });
}
