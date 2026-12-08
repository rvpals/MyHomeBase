"use server";

import { revalidatePath } from "next/cache";
import {
  CONTROL_CENTER_SETTING_KEY,
  HOME_WIDGETS_SETTING_KEY,
  controlCenterConfigToValue,
  homeWidgetsToValue,
  type ControlCenterConfig,
  type HomeWidgetsInput,
} from "@/lib/home-dashboard";
import { updateSettings } from "@/lib/settings";
import { deps } from "@/lib/wiring";
// The `/admin` layout redirects a non-admin, which covers the screen but not these
// endpoints: a server action is reachable by anyone who can post to it. Each export
// opens with the shared guard.
import { requireAdmin } from "../../../require-access";

export interface SaveHomeWidgetsResult {
  ok: boolean;
  error?: string;
}

/**
 * Persists the home screen layout as the `home_widgets` app setting.
 *
 * Validation — every card exactly once, no duplicates, no unknown ids — belongs to the
 * lib's `homeWidgetsToValue`, not to this adapter. It throws on a bad payload and the
 * catch turns that into a message the form can show.
 *
 * The setting row is seeded by migrations/0067 and must exist: `updateSettings` goes
 * through a plain `UPDATE ... WHERE key = ?`, so against a database missing the row this
 * would report success and write nothing.
 */
export async function saveHomeWidgetsAction(
  widgets: HomeWidgetsInput,
): Promise<SaveHomeWidgetsResult> {
  try {
    await requireAdmin();
    updateSettings(deps.settingsRepo, [
      { key: HOME_WIDGETS_SETTING_KEY, value: homeWidgetsToValue(widgets) },
    ]);
    // "layout" because the home screen this changes is a different route from this form.
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Failed to save the widget layout.",
    };
  }
}

/**
 * Persists the MyHomeBase Control Center's per-system settings as the
 * `control_center_config` app setting.
 *
 * Validation and encoding are `controlCenterConfigToValue`'s (it throws on a bad
 * payload); this adapter only authorises, writes and refreshes.
 */
export async function saveControlCenterConfigAction(
  config: ControlCenterConfig,
): Promise<SaveHomeWidgetsResult> {
  try {
    await requireAdmin();
    updateSettings(deps.settingsRepo, [
      { key: CONTROL_CENTER_SETTING_KEY, value: controlCenterConfigToValue(config) },
    ]);
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error ? error.message : "Failed to save the Control Center settings.",
    };
  }
}
