import { NextResponse } from "next/server";
import { imageResponse } from "@/app/api/image-response";
import { routeModuleAccess } from "@/app/api/route-access";
import { pictureBrowserRoot } from "@/app/(protected)/modules/[slug]/gallery-browse-root";
import {
  photoRelativePathSchema,
  photoThumbnailSizeSchema,
  readPhotoThumbnail,
  resolvePhotoThumbnailSettings,
} from "@/lib/journal-photos";
import { listSettings } from "@/lib/settings";
import { deps } from "@/lib/wiring";

// Picture Gallery → Picture Browser's hover thumbnail: GET ?path=a/b.jpg[&size=card].
//
// A copy of `/api/journal/photos/thumb` pointed at the browser's starting folder
// instead of the Journal archive. It has to be separate now that the starting folder can
// be anywhere on the NAS: a path relative to it means nothing to the archive's route.
// The same path schema, traversal guard, size switch and renderer -- only the root and
// the gate differ. Gated on Picture Gallery alone, since the Journal never browses here.
//
// Reads only: the photo store has no write method.
export async function GET(request: Request) {
  const access = await routeModuleAccess("picture-gallery");
  if (access instanceof NextResponse) return access;

  const root = pictureBrowserRoot();
  if (root === "") return new NextResponse(null, { status: 404 });

  const params = new URL(request.url).searchParams;
  const parsed = photoRelativePathSchema.safeParse(params.get("path") ?? "");
  if (!parsed.success) return new NextResponse(null, { status: 400 });
  const size = photoThumbnailSizeSchema.optional().safeParse(params.get("size") ?? undefined);
  if (!size.success) return new NextResponse(null, { status: 400 });

  const { resizeOriginals } = resolvePhotoThumbnailSettings(listSettings(deps.settingsRepo));

  const thumbnail = await readPhotoThumbnail(
    {
      store: deps.photoFileStoreFor(root),
      renderer: deps.photoThumbnailRenderer,
      limit: deps.photoThumbnailLimit,
      resizeOriginals,
    },
    { relativePath: parsed.data, size: size.data },
  );
  if (thumbnail === undefined) return new NextResponse(null, { status: 404 });

  return imageResponse(thumbnail.data, thumbnail.mimeType, { cache: "hour" });
}
