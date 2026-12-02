import { NextResponse } from "next/server";
import { routeModuleAccess } from "@/app/api/route-access";
import { photoRelativePathSchema } from "@/lib/journal-photos";
import { photoStore } from "@/app/(protected)/modules/[slug]/journal-photo-root";

// Serves one photo's bytes from the archive to the journal entry's picture card.
//
// The path is a QUERY PARAMETER rather than a catch-all route segment, because these
// folder names are full of spaces and characters a URL path handles badly
// (`2019-06-09 Von Thun Farm Strawberry Festival Washington`). A query value survives
// `encodeURIComponent` intact; a path segment would need every consumer to agree on how
// `#` and `+` were escaped.
//
// The traversal guard runs twice on purpose: `photoRelativePathSchema` rejects an
// unsafe value here with a clean 400, and `NodePhotoFileStore` refuses it again before
// touching the filesystem. Belt and braces on the one route that turns a request
// parameter into a file read.
export async function GET(request: Request) {
  // Journal or Picture Gallery: the archive serves both, so either grant gets the bytes (audit C1).
  const access = await routeModuleAccess("journal", "picture-gallery");
  if (access instanceof NextResponse) return access;

  const rawPath = new URL(request.url).searchParams.get("path");
  const parsed = photoRelativePathSchema.safeParse(rawPath ?? "");
  if (!parsed.success) return new NextResponse(null, { status: 400 });

  const photo = await photoStore().readPhoto(parsed.data);
  // Covers an unset root, a folder that has moved, and a file that is gone — all of
  // which are "no such photo" to the viewer.
  if (photo === undefined) return new NextResponse(null, { status: 404 });

  return new NextResponse(new Uint8Array(photo.data), {
    headers: {
      "Content-Type": photo.mimeType,
      // Private: these bytes sit behind a session. Long max-age because a photo's
      // content never changes — a replaced file gets a different name in practice.
      "Cache-Control": "private, max-age=3600",
    },
  });
}
