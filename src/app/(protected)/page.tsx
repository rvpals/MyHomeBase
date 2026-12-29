// `/`: the home screen. Which one is a household-wide switch, Administration →
// Configuration → Application → Home screen layout (`home_screen_layout`,
// migration 0220):
//
//   - classic    → `classic-home.tsx`, the original screen, unchanged. The fallback,
//                  and the default: anything but `one-screen` reads as classic.
//   - one-screen → `one-screen-home.tsx`, Home drawn like a one-screen module.
//
// Only the switch is read here; each screen reads its own data, so the one not drawn
// costs nothing.

import { resolveHomeScreenLayout } from "@/lib/settings/home-screen-layout";
import { deps } from "@/lib/wiring";
import { ClassicHome } from "./classic-home";
import { OneScreenHome } from "./one-screen-home";

export default async function Home({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  if (resolveHomeScreenLayout(deps.settingsRepo.listSettings()) === "one-screen") {
    // `?home=1` means "I clicked Home": skip the startup redirect (see classic-home.tsx).
    return <OneScreenHome askedForHome={(await searchParams).home !== undefined} />;
  }
  return <ClassicHome searchParams={searchParams} />;
}
