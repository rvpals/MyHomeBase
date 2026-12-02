"use server";

import { deps } from "@/lib/wiring";
import {
  PUBLIC_SIGNUP_SETTING_KEY,
  publicSignupValue,
  resolveAllowPublicSignup,
} from "@/lib/user";
import { requireAdmin } from "../../../require-access";

// The `allow_public_signup` switch (migration 0190). Same shape as
// `photo-resize-actions.ts`: `setValue` rather than `updateAll`, so a single key is
// written without loosening the shared settings schema.

/** Reads the switch, for the control's initial state. */
export async function loadPublicSignupSettingAction(): Promise<boolean> {
  await requireAdmin();
  return resolveAllowPublicSignup(deps.settingsRepo.listSettings());
}

/** Opens or closes public signup. Returns the value as stored, read back. */
export async function setPublicSignupSettingAction(enabled: boolean): Promise<boolean> {
  await requireAdmin();

  // A server action's argument is whatever the POST carried, not what the type says.
  // Strict equality so only a real `true` opens signup.
  deps.settingsRepo.setValue(PUBLIC_SIGNUP_SETTING_KEY, publicSignupValue(enabled === true));

  return resolveAllowPublicSignup(deps.settingsRepo.listSettings());
}
