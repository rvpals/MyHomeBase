import type { NextResponse } from "next/server";
import type { JournalTaxonomyIcon } from "@/lib/journal";
import { imageResponse } from "../image-response";

/**
 * The response for a journal category/tag icon, shared by the two icon routes so
 * their headers can't drift apart.
 *
 * A taxonomy icon is either an uploaded raster (PNG/JPEG/WebP/GIF, enforced by
 * `@/lib/shared/image-upload`) or an SVG this app generated itself
 * (`@/lib/journal/generated-icons`). The SVG case gets extra headers: an SVG is a
 * document, not just pixels, so served from our own origin it would otherwise be
 * a script-execution context. `sandbox` with no allow-list drops scripting,
 * plugins, and same-origin privileges, which makes the file inert even in a
 * top-level tab; `nosniff` stops a mislabelled raster being re-read as one.
 *
 * These are defence in depth, not the primary control — the primary control is
 * that only our own generator can put an SVG in that column.
 *
 * Short cache, since a replaced icon should show up quickly; callers also add a `?v=`
 * cache-buster from updatedAt.
 */
export function journalIconResponse(icon: JournalTaxonomyIcon): NextResponse {
  return imageResponse(icon.data, icon.mimeType, { cache: "short", svg: "sandbox" });
}
