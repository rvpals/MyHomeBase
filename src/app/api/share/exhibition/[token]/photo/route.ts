import { NextResponse } from "next/server";
import { sharedPicturePath } from "@/lib/exhibitions";
import { deps } from "@/lib/wiring";
import { imageResponse } from "@/app/api/image-response";
import { photoStore } from "@/app/(protected)/modules/[slug]/journal-photo-root";
import { notFound, routeSharedExhibition } from "../share-access";

// One full-size photo of a shared exhibition (migrations/0229), for the visitor's photo
// viewer. Addressed by PICTURE ID (`?id=`), never by path: `sharedPicturePath` returns a
// path only when that picture hangs in THIS exhibition, so a link can never be turned
// into a read of the wider archive. The store's traversal guard still runs on the path.
export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const exhibition = await routeSharedExhibition((await params).token);
  if (exhibition instanceof NextResponse) return exhibition;

  const relativePath = sharedPicturePath(deps.exhibitionRepo, exhibition, new URL(request.url).searchParams.get("id"));
  if (relativePath === undefined) return notFound();

  const photo = await photoStore().readPhoto(relativePath);
  if (photo === undefined) return notFound();

  // Private: it may sit behind a password cookie, so no shared cache may keep it.
  return imageResponse(photo.data, photo.mimeType, { cache: "hour" });
}
