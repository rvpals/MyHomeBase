import { NextResponse } from "next/server";
import { routeModuleAccess } from "@/app/api/route-access";
import { trackIdSchema } from "@/lib/music";
import { deps } from "@/lib/wiring";

// Serves an album's cover art. The ONLY reader of the `mus_albums.cover_image` bytes
// -- every other query on that table uses an explicit column list exposing just
// `has_cover_image`, because the browse screens read albums in pages and would
// otherwise ship a hundred kilobytes per row. Same rule as the module carousel image
// (coding-guide.md, per-row images).
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  // Music Library grant, not merely a session (audit C1).
  const access = await routeModuleAccess("music-library");
  if (access instanceof NextResponse) return access;

  const parsedId = trackIdSchema.safeParse((await context.params).id);
  if (!parsedId.success) return new NextResponse(null, { status: 400 });

  const cover = deps.musicRepo.getAlbumCover(parsedId.data);
  if (cover === undefined) return new NextResponse(null, { status: 404 });

  return new NextResponse(new Uint8Array(cover.data), {
    headers: {
      "Content-Type": cover.mimeType,
      "Cache-Control": "private, max-age=3600",
    },
  });
}
