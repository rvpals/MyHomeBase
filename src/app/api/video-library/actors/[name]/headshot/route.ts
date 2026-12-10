import { NextResponse } from "next/server";
import { routeModuleAccess } from "@/app/api/route-access";
import { VIDEO_LIBRARY_MODULE_SLUG, getActorHeadshot } from "@/lib/video-library";
import { deps } from "@/lib/wiring";
import { videoLibraryImageResponse } from "../../../image-response";

// An actor's headshot (migration 0206) — the only place its bytes are read, which keeps
// them out of every actor list. Callers add `?v=<updatedAt>` to bust the short cache.
export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }) {
  const access = await routeModuleAccess(VIDEO_LIBRARY_MODULE_SLUG);
  if (access instanceof NextResponse) return access;

  const { name } = await params;
  if (name.trim() === "") return new NextResponse(null, { status: 400 });

  const headshot = getActorHeadshot(deps.videoLibraryRepo, name);
  if (!headshot) return new NextResponse(null, { status: 404 });
  return videoLibraryImageResponse(headshot.data, headshot.mimeType);
}
