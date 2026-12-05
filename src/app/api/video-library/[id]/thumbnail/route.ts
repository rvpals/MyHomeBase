import { NextResponse } from "next/server";
import { routeModuleAccess } from "@/app/api/route-access";
import { VIDEO_LIBRARY_MODULE_SLUG, getVideoThumbnail } from "@/lib/video-library";
import { deps } from "@/lib/wiring";
import { videoLibraryImageResponse } from "../../image-response";

// One video's thumbnail: the only read of `vid_videos.thumbnail_image`, so the bytes
// never ride along in a list. Authorised on the module grant, like every other read.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const access = await routeModuleAccess(VIDEO_LIBRARY_MODULE_SLUG);
  if (access instanceof NextResponse) return access;

  const videoId = Number((await params).id);
  if (!Number.isInteger(videoId) || videoId <= 0) return new NextResponse(null, { status: 400 });

  const thumbnail = getVideoThumbnail(deps.videoLibraryRepo, videoId);
  if (!thumbnail) return new NextResponse(null, { status: 404 });
  return videoLibraryImageResponse(thumbnail.data, thumbnail.mimeType);
}
