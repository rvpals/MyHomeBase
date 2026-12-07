import { NextResponse } from "next/server";
import { routeModuleAccess } from "@/app/api/route-access";
import { VIDEO_LIBRARY_MODULE_SLUG, getVideoComboGroupIcon } from "@/lib/video-library";
import { deps } from "@/lib/wiring";
import { videoLibraryImageResponse } from "../../../image-response";

// Serves a Video Library combo group's icon (migration 0198) — the only read of those
// bytes. Keyed by id, because a group's name is editable.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const access = await routeModuleAccess(VIDEO_LIBRARY_MODULE_SLUG);
  if (access instanceof NextResponse) return access;

  const { id } = await params;
  const groupId = Number(id);
  if (!Number.isInteger(groupId) || groupId <= 0) return new NextResponse(null, { status: 400 });

  const icon = getVideoComboGroupIcon(deps.videoLibraryRepo, groupId);
  if (!icon) return new NextResponse(null, { status: 404 });
  return videoLibraryImageResponse(icon.data, icon.mimeType);
}
