import { NextResponse } from "next/server";
import { sharedPicturePath } from "@/lib/exhibitions";
import { photoThumbnailSizeSchema, readPhotoThumbnail, resolvePhotoThumbnailSettings } from "@/lib/journal-photos";
import { listSettings } from "@/lib/settings";
import { deps } from "@/lib/wiring";
import { imageResponse } from "@/app/api/image-response";
import { photoStore } from "@/app/(protected)/modules/[slug]/journal-photo-root";
import { notFound, routeSharedExhibition } from "../share-access";

// One thumbnail of a shared exhibition's picture (migrations/0229): the card size the
// walk-through hangs on its walls (`size=card`) or the viewer strip's. Addressed by
// picture id and scoped to the exhibition exactly as `../photo/route.ts` is; the
// thumbnail itself is made by the same `readPhotoThumbnail` the signed-in route uses.
export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const exhibition = await routeSharedExhibition((await params).token);
  if (exhibition instanceof NextResponse) return exhibition;

  const searchParams = new URL(request.url).searchParams;
  const relativePath = sharedPicturePath(deps.exhibitionRepo, exhibition, searchParams.get("id"));
  if (relativePath === undefined) return notFound();
  const size = photoThumbnailSizeSchema.optional().safeParse(searchParams.get("size") ?? undefined);
  if (!size.success) return new NextResponse(null, { status: 400 });

  const { resizeOriginals } = resolvePhotoThumbnailSettings(listSettings(deps.settingsRepo));
  const thumbnail = await readPhotoThumbnail(
    {
      store: photoStore(),
      renderer: deps.photoThumbnailRenderer,
      limit: deps.photoThumbnailLimit,
      resizeOriginals,
    },
    { relativePath, size: size.data },
  );
  if (thumbnail === undefined) return notFound();

  return imageResponse(thumbnail.data, thumbnail.mimeType, { cache: "hour" });
}
