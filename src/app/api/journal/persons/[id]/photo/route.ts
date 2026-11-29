import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, getCurrentUser } from "@/lib/auth";
import { getPersonHeadshot } from "@/lib/journal";
import { deps } from "@/lib/wiring";
import { journalIconResponse } from "../../../icon-response";

// Serves a journal person's headshot (migration 0189). The only place the bytes
// are read, which keeps them out of every person list. Mirrors the category-icon
// route, and shares its response headers: a headshot is an uploaded raster held
// to the same allowlist (`@/lib/shared/image-upload`), so `nosniff` and the
// private, short max-age apply unchanged.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const sessionId = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const currentUser = getCurrentUser(sessionId, deps.sessionRepo, deps.userRepo);
  if (!currentUser) return new NextResponse(null, { status: 401 });

  const { id } = await params;
  const personId = Number(id);
  if (!Number.isInteger(personId) || personId <= 0) return new NextResponse(null, { status: 400 });

  const headshot = getPersonHeadshot(deps.journalPersonRepo, personId);
  if (!headshot) return new NextResponse(null, { status: 404 });

  return journalIconResponse(headshot);
}
