import { PassThrough, Readable } from "node:stream";
import { NextResponse } from "next/server";
import { FileCenterError, contentDisposition, planDownload, writeDownloadZip } from "@/lib/file-center";
import { deps } from "@/lib/wiring";
import { configuredPhotoRoot } from "@/app/(protected)/modules/[slug]/journal-photo-root";
import { routeModuleAccess } from "../../../route-access";

// Sends files from Picture Gallery → Picture Browser: GET ?path=a&path=b[&inline=1].
//
// A clone of File Center's download route (`/api/tools/file-center/download`), gated on
// Picture Gallery and pointed at the photo archive. One file streams as it is; several
// items, or a folder, stream as a zip built while it downloads. `inline=1` lets the
// browser show a photo or video in a tab -- only for the types `inlineContentType`
// allows, never HTML or SVG, which would run on this app's origin.
//
// Reads only: `planDownload` confines and stats, `openRead` streams. Nothing here writes
// to the archive.

export async function GET(request: Request) {
  const access = await routeModuleAccess("picture-gallery");
  if (access instanceof NextResponse) return access;

  const params = new URL(request.url).searchParams;
  const store = deps.fileCenterFiles;
  let plan;
  try {
    plan = await planDownload(configuredPhotoRoot(), params.getAll("path"), store);
  } catch (error) {
    const message = error instanceof FileCenterError ? error.message : "Could not prepare that download.";
    if (!(error instanceof FileCenterError)) console.error("[picture-browser] download plan failed", error);
    return NextResponse.json({ ok: false, error: message }, { status: error instanceof FileCenterError ? 400 : 500 });
  }

  const common = { "X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store" };

  if (plan.kind === "file") {
    const inline = params.get("inline") === "1" && plan.inlineType !== undefined;
    return new Response(Readable.toWeb(store.openRead(plan.absolutePath)) as ReadableStream, {
      headers: {
        ...common,
        "Content-Type": inline ? plan.inlineType! : "application/octet-stream",
        "Content-Length": String(plan.size),
        "Content-Disposition": contentDisposition(inline ? "inline" : "attachment", plan.fileName),
      },
    });
  }

  const output = new PassThrough();
  // Not awaited: the response starts streaming while the zip is still being written.
  // A failure part-way can only cut the download short — the headers are already sent.
  void writeDownloadZip(plan, output, store, request.signal).catch((error: unknown) => {
    if (!request.signal.aborted) console.error("[picture-browser] zip download failed", error);
    output.destroy(error instanceof Error ? error : new Error(String(error)));
  });
  return new Response(Readable.toWeb(output) as ReadableStream, {
    headers: {
      ...common,
      "Content-Type": "application/zip",
      "Content-Disposition": contentDisposition("attachment", plan.archiveName),
    },
  });
}
