// Whether a stranger may create an account — the `allow_public_signup` application
// setting (migration 0190).
//
// It governs BOTH ways an account can appear without an admin making it:
//
//   - the public register form (`registerUser`), including the hidden admin-secret
//     path on that form, and
//   - Google sign-in for an email no account is linked to yet (`completeGoogleLogin`).
//
// An email already linked to an account still signs in with Google when this is off;
// the switch is about new accounts, not about who may sign in. Accounts made by an
// admin (User Management) or by the `create-user` CLI go through `createUser` and are
// never affected — that is how a fresh install gets its first admin.
//
// ## Fails closed
//
// Only the exact value `true` (trimmed, any case) turns signup on. A missing row, a
// blank, a typo or `1` all read as OFF. That is deliberately stricter than the
// system-log switches' `readBoolean`, which falls back to a default on garbage: a
// misread here opens the front door to the internet, so the only safe fallback is shut.

export const PUBLIC_SIGNUP_SETTING_KEY = "allow_public_signup";

/** Off. A fresh install, and "Reset to Default", both close public signup. */
export const DEFAULT_ALLOW_PUBLIC_SIGNUP = false;

/** Reads the switch from the settings rows. Anything but `true` is off. */
export function resolveAllowPublicSignup(rows: { key: string; value: string }[]): boolean {
  const stored = rows.find((row) => row.key === PUBLIC_SIGNUP_SETTING_KEY);
  if (stored === undefined) return DEFAULT_ALLOW_PUBLIC_SIGNUP;
  return stored.value.trim().toLowerCase() === "true";
}

/** The stored spelling of the switch. */
export function publicSignupValue(enabled: boolean): string {
  return enabled ? "true" : "false";
}

// ---------------------------------------------------------------------------
// The admin-recovery override: OVERRIDE_TO_ALLOW_SIGNUP_ADMIN_ONLY in `.env`.
// ---------------------------------------------------------------------------
//
// The break-glass for a NAS install whose admin password is lost. The recovery
// scripts (`create_user.bat`, `update_password.bat`) cannot run on the NAS, and with
// the switch above off the register form is closed — so without this, a lost admin
// password on the NAS has no way back in.
//
// It is an env var, not a setting, on purpose: only someone who can edit files on the
// NAS can turn it on, and it is never written to SQLite. Remove the line and restart,
// and signup is shut again — nothing is left open by accident.
//
// It opens ONLY the admin-secret path. A plain user signup and an unknown Google
// account stay refused, and the secret must still match `ADMIN_SIGNUP_SECRET` (so the
// override does nothing unless that is set too).

/**
 * How signup currently behaves.
 *
 * - `open` — the setting is on: anyone may register (and an unknown Google account
 *   gets an account). The admin-secret path works as it always did.
 * - `admin_only` — the setting is off but the `.env` override is on: only a signup
 *   carrying the correct admin secret is accepted.
 * - `closed` — neither: nobody may register.
 */
export type SignupMode = "open" | "admin_only" | "closed";

/** Reads the `.env` override. Only `true` (trimmed, any case) turns it on. */
export function parseAdminOnlySignupOverride(raw: string | undefined): boolean {
  return raw?.trim().toLowerCase() === "true";
}

/**
 * The effective mode, from the settings rows and the `.env` override.
 *
 * The setting wins when it is on, because `open` already admits an admin signup —
 * the override only matters when the setting has closed the door.
 */
export function resolveSignupMode(
  rows: { key: string; value: string }[],
  adminOnlyOverride: boolean,
): SignupMode {
  if (resolveAllowPublicSignup(rows)) return "open";
  return adminOnlyOverride ? "admin_only" : "closed";
}
