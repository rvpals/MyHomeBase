import type { NextResponse } from "next/server";
import type { DecodedImage } from "@/lib/shared/image-upload";
import { imageResponse } from "../image-response";

/**
 * The response for a Document Library category/tag icon, shared by the two icon routes
 * so their headers can't drift apart.
 *
 * Unlike the Journal's, every icon here is an uploaded raster — PNG, JPEG, WebP or GIF,
 * enforced by `@/lib/shared/image-upload`. This module has no icon generator, so there
 * is no SVG case to sandbox. Short cache, so a replaced icon shows up quickly; callers
 * also add a ?v= cache-buster from updatedAt.
 */
export function documentIconResponse(icon: DecodedImage): NextResponse {
  return imageResponse(icon.data, icon.mimeType, { cache: "short" });
}
