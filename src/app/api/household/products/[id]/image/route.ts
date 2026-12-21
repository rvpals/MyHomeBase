import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, getCurrentUser } from "@/lib/auth";
import { getProductImage } from "@/lib/household";
import { deps } from "@/lib/wiring";
import { imageResponse } from "@/app/api/image-response";

// Serves a home product's picture. The only place the bytes are read, which is what
// keeps them out of every product list. Mirrors the recipe picture route: the rows are
// household-wide, so a signed-in session is the question asked.
//
// `?slot=2` serves Product Image 2 (migration 0213); anything else, the first picture.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const sessionId = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const currentUser = getCurrentUser(sessionId, deps.sessionRepo, deps.userRepo);
  if (!currentUser) return new NextResponse(null, { status: 401 });

  const { id } = await params;
  const productId = Number(id);
  if (!Number.isInteger(productId) || productId <= 0) return new NextResponse(null, { status: 400 });

  const slot = new URL(request.url).searchParams.get("slot") === "2" ? 2 : 1;
  const image = getProductImage(deps.productRepo, productId, slot);
  if (!image) return new NextResponse(null, { status: 404 });

  // Private: it's behind a session. Short max-age so a replaced picture shows up
  // quickly; the views also add a ?v= cache-buster from updatedAt.
  return imageResponse(image.data, image.mimeType, { cache: "short" });
}
