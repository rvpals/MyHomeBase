import type { NextResponse } from "next/server";
import { imageResponse } from "../image-response";

/**
 * The response for a Video Library picture — thumbnail, screenshot or taxonomy icon —
 * shared by its routes so their headers can't drift apart.
 *
 * Every picture here is an uploaded raster re-encoded server-side (or, for icons, one of
 * the types `@/lib/shared/image-upload` allows), so there is no SVG to sandbox. Callers
 * add a `?v=` cache-buster, which is what lets five minutes of caching coexist with a
 * replaced picture.
 */
export function videoLibraryImageResponse(data: Buffer, mimeType: string): NextResponse {
  return imageResponse(data, mimeType, { cache: "short" });
}
