"use server";

import { deps } from "@/lib/wiring";
import {
  HTTP_TIMEOUT_SETTING_KEY,
  httpTimeoutValue,
  isValidHttpTimeoutSeconds,
  resolveHttpTimeoutSeconds,
} from "@/lib/settings/http-timeout";
import { requireAdmin } from "../../../require-access";

// The outside-service request timeout (migration 0204). Same shape as
// `signup-actions.ts`: `setValue` rather than `updateAll`, so one key is written
// without loosening the shared settings schema.

/** Reads the stored seconds (0 = no timeout), for the control's initial state. */
export async function loadHttpTimeoutSettingAction(): Promise<number> {
  await requireAdmin();
  return resolveHttpTimeoutSeconds(deps.settingsRepo.listSettings());
}

/**
 * Stores the timeout in whole seconds, 0 to 120. Returns the value as stored, read back,
 * so the box shows what is really in effect.
 */
export async function setHttpTimeoutSettingAction(
  seconds: number,
): Promise<{ ok: true; seconds: number } | { ok: false; error: string }> {
  await requireAdmin();

  // A server action's argument is whatever the POST carried, not what the type says.
  if (typeof seconds !== "number" || !isValidHttpTimeoutSeconds(seconds)) {
    return { ok: false, error: "Enter a whole number of seconds from 0 to 120." };
  }

  deps.settingsRepo.setValue(HTTP_TIMEOUT_SETTING_KEY, httpTimeoutValue(seconds));
  return { ok: true, seconds: resolveHttpTimeoutSeconds(deps.settingsRepo.listSettings()) };
}
