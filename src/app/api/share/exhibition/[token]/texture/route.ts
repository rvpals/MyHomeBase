import { NextResponse } from "next/server";
import { getDashboardTextureImage } from "@/lib/dashboard-texture";
import { isSharedTexture } from "@/lib/exhibitions";
import { deps } from "@/lib/wiring";
import { imageResponse } from "@/app/api/image-response";
import { notFound, routeSharedExhibition } from "../share-access";

// A texture library picture (a carpet or wall paper) that dresses a room of a shared
// exhibition (migrations/0229). The signed-in route, `/api/dashboard/texture`, needs a
// session; this one serves only pictures a room of THIS exhibition uses, so a link
// can't be used to page through the whole library.
export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const exhibition = await routeSharedExhibition((await params).token);
  if (exhibition instanceof NextResponse) return exhibition;

  const rawId = new URL(request.url).searchParams.get("id");
  if (rawId === null || !/^\d+$/.test(rawId)) return new NextResponse(null, { status: 400 });
  if (!isSharedTexture(deps.exhibitionRepo, exhibition, rawId)) return notFound();

  const image = getDashboardTextureImage(deps.dashboardTextureRepo, Number(rawId));
  if (!image) return notFound();

  // Short, like the signed-in route: a replaced picture shows up quickly (the URL also
  // carries a ?v= cache-buster).
  return imageResponse(image.data, image.mimeType, { cache: "short" });
}
