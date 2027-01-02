import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { listDashboardTextures } from "@/lib/dashboard-texture";
import {
  canEnterSharedExhibition,
  getSharedExhibitionPlan,
  resolveSharedExhibition,
  shareCookieName,
} from "@/lib/exhibitions";
import { getWalkthroughQuality } from "@/lib/walkthrough-quality";
import { deps } from "@/lib/wiring";
import { SharedExhibitionView } from "./view";
import { SharePasswordGate } from "./password-gate";

// A shared exhibition (migrations/0229): the app's first page reachable WITHOUT signing
// in. It lives outside `(protected)` on purpose, so none of the app's chrome (menus,
// floating layer, profile) is drawn, and no session is read.
//
// Thin adapter: the link, the password cookie and what a visitor may see are all
// decided in `@/lib/exhibitions` (sharing.ts). A private, unknown or malformed link is
// the same 404, so a visitor can't tell a link that never existed from one turned off.
//
// Narrow behaviour: the walk-through is the same component as in Picture Gallery
// (drag to look, tap to walk on a phone); the header wraps.

export const dynamic = "force-dynamic";

// Kept out of search engines: a link is for the people it was sent to.
export const metadata: Metadata = {
  title: "Exhibition",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/** The module whose walk-through quality setting applies, as in Picture Gallery. */
const QUALITY_MODULE_SLUG = "picture-gallery";

export default async function SharedExhibitionPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const exhibition = resolveSharedExhibition(deps.exhibitionRepo, token);
  if (exhibition === undefined) notFound();

  const proof = (await cookies()).get(shareCookieName(token))?.value;
  if (!canEnterSharedExhibition(exhibition, proof)) return <SharePasswordGate token={token} />;

  const libraryPictures = [
    ...listDashboardTextures(deps.dashboardTextureRepo, "carpet"),
    ...listDashboardTextures(deps.dashboardTextureRepo, "wall"),
  ];
  const plan = getSharedExhibitionPlan(deps.exhibitionRepo, exhibition, libraryPictures);
  if (plan === undefined) notFound();
  const quality = getWalkthroughQuality(deps.moduleRepo, deps.moduleSettingsRepo, QUALITY_MODULE_SLUG);

  return <SharedExhibitionView token={token} plan={plan} quality={quality} />;
}
