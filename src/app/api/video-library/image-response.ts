import { NextResponse } from "next/server";

/**
 * The response for a Video Library picture — thumbnail, screenshot or taxonomy icon —
 * shared by its routes so their headers can't drift apart. Mirrors
 * `api/documents/icon-response.ts`.
 *
 * Every picture here is an uploaded raster re-encoded server-side (or, for icons, one of
 * the types `@/lib/shared/image-upload` allows), so there is no SVG to sandbox. `nosniff`
 * still stops a mislabelled file being re-read as something else. Callers add a `?v=`
 * cache-buster, which is what lets five minutes of caching coexist with a replaced picture.
 */
export function videoLibraryImageResponse(data: Buffer, mimeType: string): NextResponse {
  return new NextResponse(new Uint8Array(data), {
    headers: {
      "Content-Type": mimeType,
      "Cache-Control": "private, max-age=300",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
