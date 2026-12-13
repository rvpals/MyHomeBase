import { NextResponse } from "next/server";
import { routeModuleAccess } from "@/app/api/route-access";
import { VIDEO_LIBRARY_MODULE_SLUG, getVideoLibrarySettings, getVideoThumbnail } from "@/lib/video-library";
import { deps } from "@/lib/wiring";
import { videoLibraryImageResponse } from "../../image-response";

// One video's thumbnail: its `<ID>.jpg` beside the video (migration 0208), or the old
// `vid_videos.thumbnail_image` BLOB for one not yet written out. The only read of either,
// so the bytes never ride along in a list. Authorised on the module grant, like every
// other read.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const access = await routeModuleAccess(VIDEO_LIBRARY_MODULE_SLUG);
  if (access instanceof NextResponse) return access;

  const videoId = Number((await params).id);
  if (!Number.isInteger(videoId) || videoId <= 0) return new NextResponse(null, { status: 400 });

  const settings = getVideoLibrarySettings(deps.moduleRepo, deps.moduleSettingsRepo);
  const thumbnail = await getVideoThumbnail(
    deps.videoLibraryRepo,
    { store: deps.videoLibraryFileStore, libraryRoot: settings.libraryFolder, intakeRoot: settings.intakeFolder },
    videoId,
  );
  if (!thumbnail) return new NextResponse(null, { status: 404 });
  return videoLibraryImageResponse(thumbnail.data, thumbnail.mimeType);
}
