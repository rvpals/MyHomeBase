import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  canEnterSharedExhibition,
  resolveSharedExhibition,
  shareCookieName,
  type Exhibition,
} from "@/lib/exhibitions";
import { deps } from "@/lib/wiring";

// The gate every shared-exhibition route (photo, thumb, texture) opens with: the route
// half of the share page's check, as `route-access.ts` is the route half of
// `require-access.ts`. No session is read; the link and, in password mode, the
// link's unlock cookie are the authorisation. Decisions live in
// `@/lib/exhibitions` (sharing.ts); this only reads the cookie and enforces the answer.
//
// Every refusal is a 404, not a 401/403, so a visitor can't tell a link that never
// existed from one turned off, or a locked one from a wrong picture id.

/** The exhibition this link opens for this browser, or the 404 to return. */
export async function routeSharedExhibition(token: string): Promise<Exhibition | NextResponse> {
  const exhibition = resolveSharedExhibition(deps.exhibitionRepo, token);
  if (exhibition === undefined) return notFound();
  const proof = (await cookies()).get(shareCookieName(token))?.value;
  if (!canEnterSharedExhibition(exhibition, proof)) return notFound();
  return exhibition;
}

export function notFound(): NextResponse {
  return new NextResponse(null, { status: 404 });
}
