import { NextResponse } from "next/server";
import { routeModuleAccess } from "@/app/api/route-access";
import { getPersonHeadshot } from "@/lib/journal";
import { deps } from "@/lib/wiring";
import { journalIconResponse } from "../../../icon-response";

// Serves a journal person's headshot (migration 0189). The only place the bytes
// are read, which keeps them out of every person list. Mirrors the category-icon
// route, and shares its response headers: a headshot is an uploaded raster held
// to the same allowlist (`@/lib/shared/image-upload`), so `nosniff` and the
// private, short max-age apply unchanged.
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  // Journal grant, not merely a session (audit C1).
  const access = await routeModuleAccess("journal");
  if (access instanceof NextResponse) return access;

  const { id } = await params;
  const personId = Number(id);
  if (!Number.isInteger(personId) || personId <= 0) return new NextResponse(null, { status: 400 });

  const headshot = getPersonHeadshot(deps.journalPersonRepo, personId);
  if (!headshot) return new NextResponse(null, { status: 404 });

  return journalIconResponse(headshot);
}
