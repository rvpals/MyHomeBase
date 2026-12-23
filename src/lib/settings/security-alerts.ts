// Whether the home screen shows the admin security banners -- the
// `show_security_alerts` application setting (migration 0217).
//
// One switch for both banners:
//
//   - `BadLoginAlert`        -- unreviewed failed sign-ins (migrations/0045), and
//   - `SuspiciousVisitAlert` -- unreviewed `suspicious` site arrivals (migrations/0102).
//
// It hides the banners only. Sign-ins and arrivals are still logged, scored and
// listed under System Messages -> Security; switching it back on brings both banners
// back with whatever is unreviewed at that moment.
//
// ## Fails open (towards showing)
//
// Only the exact value `false` (trimmed, any case) hides the banners. A missing row,
// a blank or a typo all read as ON. The opposite of `allow_public_signup`, and for
// the same reason: a misread must land on the safe side, and here the safe side is
// to warn rather than to stay quiet.

export const SECURITY_ALERTS_SETTING_KEY = "show_security_alerts";

/** On. A fresh install, and "Reset to Default", both show the banners. */
export const DEFAULT_SHOW_SECURITY_ALERTS = true;

export const SECURITY_ALERTS_DESCRIPTION =
  "Whether admins see the home-screen banners for unreviewed failed sign-ins and suspicious site visits. Off hides the banners only; the logs keep recording.";

/** Reads the switch from the settings rows. Anything but `false` is on. */
export function resolveShowSecurityAlerts(rows: { key: string; value: string }[]): boolean {
  const stored = rows.find((row) => row.key === SECURITY_ALERTS_SETTING_KEY);
  if (stored === undefined) return DEFAULT_SHOW_SECURITY_ALERTS;
  return stored.value.trim().toLowerCase() !== "false";
}

/** The stored spelling of the switch. */
export function securityAlertsValue(enabled: boolean): string {
  return enabled ? "true" : "false";
}
