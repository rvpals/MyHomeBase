import { NextResponse } from "next/server";
import { routeModuleAccess } from "@/app/api/route-access";
import {
  VIDEO_LIBRARY_MODULE_SLUG,
  getVideoLibrarySettings,
  readVideoScreenshot,
} from "@/lib/video-library";
import { deps } from "@/lib/wiring";
import { videoLibraryImageResponse } from "../../../image-response";

// One screenshot's JPEG, read from the library folder (beside its video since 2026-12-12). The use-case checks
// the screenshot belongs to this video, so an id from another video is a 404.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; screenshotId: string }> },
) {
  const access = await routeModuleAccess(VIDEO_LIBRARY_MODULE_SLUG);
  if (access instanceof NextResponse) return access;

  const { id, screenshotId } = await params;
  const videoId = Number(id);
  const shotId = Number(screenshotId);
  if (!Number.isInteger(videoId) || videoId <= 0 || !Number.isInteger(shotId) || shotId <= 0) {
    return new NextResponse(null, { status: 400 });
  }

  const settings = getVideoLibrarySettings(deps.moduleRepo, deps.moduleSettingsRepo);
  const data = await readVideoScreenshot(
    deps.videoLibraryRepo,
    { store: deps.videoLibraryFileStore, libraryRoot: settings.libraryFolder, intakeRoot: settings.intakeFolder },
    videoId,
    shotId,
  );
  if (!data) return new NextResponse(null, { status: 404 });
  return videoLibraryImageResponse(data, "image/jpeg");
}
