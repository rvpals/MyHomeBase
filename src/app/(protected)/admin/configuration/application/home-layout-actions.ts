"use server";

import { revalidatePath } from "next/cache";
import { deps } from "@/lib/wiring";
import {
  HOME_SCREEN_LAYOUT_SETTING_KEY,
  homeScreenLayoutValue,
  resolveHomeScreenLayout,
  type HomeScreenLayout,
} from "@/lib/settings/home-screen-layout";
import { requireAdmin } from "../../../require-access";

// The `home_screen_layout` switch (migration 0220). Same shape as
// `security-alerts-actions.ts`: `setValue` writes the single key.

/** Reads the switch, for the control's initial state. */
export async function loadHomeLayoutSettingAction(): Promise<HomeScreenLayout> {
  await requireAdmin();
  return resolveHomeScreenLayout(deps.settingsRepo.listSettings());
}

/** Picks which home screen everyone sees. Returns the stored layout, read back. */
export async function setHomeLayoutSettingAction(layout: HomeScreenLayout): Promise<HomeScreenLayout> {
  await requireAdmin();

  // The argument is whatever the POST carried; anything but `one-screen` stores
  // classic, matching the resolver's fail-towards-classic rule.
  deps.settingsRepo.setValue(HOME_SCREEN_LAYOUT_SETTING_KEY, homeScreenLayoutValue(layout));

  // `/` and the new layout's system tabs (`/systems/<id>`) all read the switch.
  revalidatePath("/");
  revalidatePath("/systems/[id]", "page");

  return resolveHomeScreenLayout(deps.settingsRepo.listSettings());
}
