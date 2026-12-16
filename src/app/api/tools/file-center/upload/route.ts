import { Readable } from "node:stream";
import type { ReadableStream as NodeWebReadableStream } from "node:stream/web";
import { NextResponse } from "next/server";
import { FILE_CENTER_MODULE_SLUG, FileCenterError, UploadTooLargeError, getFileCenterRoot, saveUpload } from "@/lib/file-center";
import { getMaxUploadBytes } from "@/lib/sqlite-browser";
import { deps } from "@/lib/wiring";
import { routeModuleAccess } from "../../../route-access";

// Receives one file for Tools → File Center: POST ?folder=<relative folder>, the raw
// bytes as the body, the name in an `x-upload-filename` header (URI-encoded).
//
// A route handler, not a server action, for the reason the SQLite browser's upload
// gives: an action's body is capped at 4 MB, and this one streams straight to disk with
// the Tools upload cap (`tools_max_upload_bytes`) enforced as the bytes arrive.

export async function POST(request: Request) {
  const access = await routeModuleAccess(FILE_CENTER_MODULE_SLUG);
  if (access instanceof NextResponse) return access;

  const rawName = request.headers.get("x-upload-filename");
  if (!rawName || !request.body) {
    return NextResponse.json({ ok: false, error: "No file was sent." }, { status: 400 });
  }
  let fileName: string;
  try {
    fileName = decodeURIComponent(rawName);
  } catch {
    return NextResponse.json({ ok: false, error: "That file name could not be read." }, { status: 400 });
  }

  try {
    const saved = await saveUpload(
      {
        root: getFileCenterRoot(deps.moduleRepo, deps.moduleSettingsRepo),
        folder: new URL(request.url).searchParams.get("folder") ?? "",
        fileName,
        source: Readable.fromWeb(request.body as NodeWebReadableStream<Uint8Array>),
        maxBytes: getMaxUploadBytes(deps.moduleRepo, deps.moduleSettingsRepo),
      },
      deps.fileCenterFiles,
    );
    return NextResponse.json({ ok: true, path: saved.path, renamed: saved.renamed });
  } catch (error) {
    if (error instanceof UploadTooLargeError) return NextResponse.json({ ok: false, error: error.message }, { status: 413 });
    if (error instanceof FileCenterError) return NextResponse.json({ ok: false, error: error.message }, { status: 400 });
    console.error("[file-center] upload failed", error);
    return NextResponse.json({ ok: false, error: `Could not upload ${fileName}.` }, { status: 500 });
  }
}
