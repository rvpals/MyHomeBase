# Migration 0190: seed allow_public_signup setting

**Date:** 2026-12-01
**Type:** data-only (no schema change — `sys_app_settings` already exists)

## What this does

Adds the `allow_public_signup` row to `sys_app_settings`, value `false`. It is edited at
**Administration → Configuration → Application → Public sign-up**.

| Value | Register form (`/login/register`) | Unknown Google account | Linked Google account |
|---|---|---|---|
| `false` (default) | Redirects to `/login`; the action refuses — including the hidden admin-secret path | Refused (`google_signup_closed`), no account made | Signs in |
| `true` | Open, as before 0190 | Auto-creates a zero-grant `user` account, as before 0190 | Signs in |

Accounts made by an admin (User Management) or the `create-user` CLI are never affected —
that is how a fresh install gets its first admin.

## Why it defaults to off

Before this, anyone on the internet could create an account, and a zero-grant account
still holds a session — enough to reach every endpoint that only checks "signed in"
(the 2026-12-01 security audit, finding C1). Defaulting off closes that on deploy; the
NAS's register form stops working the moment this migration runs. Switch it on in
Administration if a household member needs to sign themselves up.

## Reading it

`resolveAllowPublicSignup` in `src/lib/user/signup-settings.ts` **fails closed**: only
`true` (trimmed, any case) is on. A missing row, a blank, `1` or a typo all read as off.

`INSERT OR IGNORE` so re-running against a DB that already has the row is a no-op.
Mirrored in `src/lib/settings/defaults.ts` (`DEFAULT_APP_SETTINGS`) — keep both in sync.
Saving goes through `setValue` (an upsert), so the switch works even before this runs.
