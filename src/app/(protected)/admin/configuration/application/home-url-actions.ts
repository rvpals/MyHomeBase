"use server";

import { deps } from "@/lib/wiring";
import { getHomeUrl, setHomeUrl, type HomeUrlResult } from "@/lib/settings";
import { requireAdmin } from "../../../require-access";

// The application's HOME URL (migration 0230). Same shape as `http-timeout-actions.ts`:
// one key, written through `setValue`, with the rule in `@/lib/settings/home-url`.

/** The HOME URL in effect, or "" when none is set, for the control's initial state. */
export async function loadHomeUrlSettingAction(): Promise<string> {
  await requireAdmin();
  return getHomeUrl(deps.settingsRepo);
}

/** Stores the HOME URL (blank clears it) and returns it as stored, or why it was refused. */
export async function setHomeUrlSettingAction(raw: string): Promise<HomeUrlResult> {
  await requireAdmin();
  return setHomeUrl(deps.settingsRepo, raw);
}
