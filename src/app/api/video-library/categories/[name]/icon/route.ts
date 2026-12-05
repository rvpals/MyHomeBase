import { NextResponse } from "next/server";
import { routeModuleAccess } from "@/app/api/route-access";
import { VIDEO_LIBRARY_MODULE_SLUG, getCategoryIcon } from "@/lib/video-library";
import { deps } from "@/lib/wiring";
import { videoLibraryImageResponse } from "../../../image-response";

export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }) {
  const access = await routeModuleAccess(VIDEO_LIBRARY_MODULE_SLUG);
  if (access instanceof NextResponse) return access;

  const { name } = await params;
  if (name.trim() === "") return new NextResponse(null, { status: 400 });

  const icon = getCategoryIcon(deps.videoLibraryRepo, name);
  if (!icon) return new NextResponse(null, { status: 404 });
  return videoLibraryImageResponse(icon.data, icon.mimeType);
}
