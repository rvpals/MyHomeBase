# Migration 0217: seed show_security_alerts setting

**Date:** 2026-12-23
**Type:** data-only (no schema change — `sys_app_settings` already exists)

## What this does

Adds the `show_security_alerts` row to `sys_app_settings`, value `true`. It is edited at
**Administration → Configuration → Application → Security warnings**.

| Value | Home screen (admins) |
|---|---|
| `true` (default) | Shows `BadLoginAlert` (unreviewed failed sign-ins, 0045) and `SuspiciousVisitAlert` ("Suspicious visits to the site, please check.", 0102) whenever their counts are above zero — unchanged from before 0217 |
| `false` | Neither banner is drawn, and neither count is read |

It hides the banners only. Sign-in failures and site arrivals are still logged and scored,
and System Messages → Security still lists them for review.

## Reading it

`resolveShowSecurityAlerts` in `src/lib/settings/security-alerts.ts` **fails towards
showing**: only `false` (trimmed, any case) hides the banners. A missing row, a blank or a
typo all read as on — the opposite of `allow_public_signup` (0190), because here the safe
mistake is to warn.

`INSERT OR IGNORE` so re-running against a DB that already has the row is a no-op.
Mirrored in `src/lib/settings/defaults.ts` (`DEFAULT_APP_SETTINGS`) — keep both in sync.
Saving goes through `setValue` (an upsert), so the switch works even before this runs.
