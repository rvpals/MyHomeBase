import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, getCurrentUser } from "@/lib/auth";
import { getOverrideImage } from "@/lib/icons";
import { DEFAULT_ICON_SET_ID, getSetting } from "@/lib/settings";
import { deps } from "@/lib/wiring";
import { imageResponse } from "@/app/api/image-response";

// Serves the raster bytes of a slot icon override. This is the only place those bytes
// are read — `listForSet` deliberately leaves the BLOB behind, so overriding an icon
// doesn't add image reads to every page render.
//
// SVG overrides never come through here: they are stored as sanitized markup and inlined
// by `SlotIcon`, which is what lets them tint to the theme accent.
export async function GET(_request: Request, { params }: { params: Promise<{ slot: string }> }) {
  const sessionId = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const currentUser = getCurrentUser(sessionId, deps.sessionRepo, deps.userRepo);
  if (!currentUser) return new NextResponse(null, { status: 401 });

  const { slot } = await params;
  if (slot.trim() === "") return new NextResponse(null, { status: 400 });

  // The set isn't in the URL: an override only ever renders under the set it was uploaded
  // for, so the request means "whatever applies right now". Taking it from the setting
  // rather than the caller also stops the URL being used to enumerate other sets' art.
  const setId = getSetting(deps.settingsRepo, "icon_set")?.value ?? DEFAULT_ICON_SET_ID;

  const icon = getOverrideImage(deps.iconOverridesRepo, slot, setId);
  if (!icon) return new NextResponse(null, { status: 404 });

  // Callers append a ?v= built from `updated_at`, so a replaced icon arrives on a new URL.
  return imageResponse(icon.data, icon.mimeType, { cache: "short" });
}
