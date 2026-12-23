"use server";

import { revalidatePath } from "next/cache";
import { deps } from "@/lib/wiring";
import {
  SECURITY_ALERTS_SETTING_KEY,
  resolveShowSecurityAlerts,
  securityAlertsValue,
} from "@/lib/settings/security-alerts";
import { requireAdmin } from "../../../require-access";

// The `show_security_alerts` switch (migration 0217). Same shape as
// `signup-actions.ts`: `setValue` rather than `updateAll`, so a single key is written
// without loosening the shared settings schema.

/** Reads the switch, for the control's initial state. */
export async function loadSecurityAlertsSettingAction(): Promise<boolean> {
  await requireAdmin();
  return resolveShowSecurityAlerts(deps.settingsRepo.listSettings());
}

/** Shows or hides the home-screen security banners. Returns the stored value, read back. */
export async function setSecurityAlertsSettingAction(enabled: boolean): Promise<boolean> {
  await requireAdmin();

  // A server action's argument is whatever the POST carried. Only a real `false`
  // hides the banners, matching the resolver's fail-towards-showing rule.
  deps.settingsRepo.setValue(SECURITY_ALERTS_SETTING_KEY, securityAlertsValue(enabled !== false));

  // The banners render on the home screen; drop its cached payload so the change
  // shows on the next visit rather than after a client-cache expiry.
  revalidatePath("/");

  return resolveShowSecurityAlerts(deps.settingsRepo.listSettings());
}
