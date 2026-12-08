import { NextResponse } from "next/server";
import { routeModuleAccess } from "@/app/api/route-access";
import { videoLibraryFiles } from "@/app/(protected)/modules/[slug]/video-library-root";
import { VIDEO_LIBRARY_MODULE_SLUG, isVideoUploadTooLargeError, uploadToIntake } from "@/lib/video-library";

// Video Library → Intake → "Upload a file": streams one video (any of VIDEO_CONTAINERS) into the intake folder.
//
// A route handler, not a server action — the pattern `api/tools/sqlite-browser/upload`
// set: a server action's body is capped at `serverActions.bodySizeLimit` (16 MB), far
// under the 500 MB this accepts, and buffers the whole body. This streams it to the
// share and `uploadToIntake` enforces the cap as the bytes arrive. Never `formData()`,
// which would spool the file into memory first. `src/proxy.ts` skips `/api`, so no
// proxy body limit sits in front of it either.
//
// The raw file is the body; its name rides in `x-upload-filename` (URI-encoded, so a
// non-ASCII name is a legal header) and its size in `x-upload-size`.

export async function POST(request: Request) {
  const access = await routeModuleAccess(VIDEO_LIBRARY_MODULE_SLUG);
  if (access instanceof NextResponse) return access;

  const rawName = request.headers.get("x-upload-filename");
  if (!rawName) return NextResponse.json({ ok: false, error: "No file name was sent." }, { status: 400 });
  if (!request.body) return NextResponse.json({ ok: false, error: "No file was uploaded." }, { status: 400 });

  let fileName: string;
  try {
    fileName = decodeURIComponent(rawName);
  } catch {
    return NextResponse.json({ ok: false, error: "That file name could not be read." }, { status: 400 });
  }
  const declared = Number(request.headers.get("x-upload-size"));

  try {
    const result = await uploadToIntake(videoLibraryFiles(), {
      fileName,
      stream: request.body,
      declaredBytes: Number.isFinite(declared) && declared >= 0 ? declared : undefined,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const status = isVideoUploadTooLargeError(error) ? 413 : 400;
    const message =
      error instanceof Error && "issues" in error
        ? ((error as { issues: { message: string }[] }).issues[0]?.message ?? "That file name is not allowed.")
        : error instanceof Error
          ? error.message
          : "Could not upload that file.";
    return NextResponse.json({ ok: false, error: message }, { status });
  }
}
