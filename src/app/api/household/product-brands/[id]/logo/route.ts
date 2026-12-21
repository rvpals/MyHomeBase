import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, getCurrentUser } from "@/lib/auth";
import { getProductBrandLogo } from "@/lib/household";
import { deps } from "@/lib/wiring";
import { imageResponse } from "@/app/api/image-response";

// Serves a Home Products brand's logo (migration 0212). The only reader of the bytes.
// Keyed by the brand row's id, not its name, as coding-guide.md's "Per-row images" asks
// of a table with a separate id. Brands are household-wide, so a signed-in session is the
// question asked, as for the product picture route beside it.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const sessionId = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const currentUser = getCurrentUser(sessionId, deps.sessionRepo, deps.userRepo);
  if (!currentUser) return new NextResponse(null, { status: 401 });

  const { id } = await params;
  const brandId = Number(id);
  if (!Number.isInteger(brandId) || brandId <= 0) return new NextResponse(null, { status: 400 });

  const image = getProductBrandLogo(deps.productRepo, brandId);
  if (!image) return new NextResponse(null, { status: 404 });

  // Short max-age; the views add ?v=<updatedAt> so a replaced logo shows at once.
  return imageResponse(image.data, image.mimeType, { cache: "short" });
}
