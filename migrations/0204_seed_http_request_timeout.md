# Migration 0204: seed http_request_timeout_seconds setting

**Date:** 2026-12-08
**Type:** data-only (no schema change — `sys_app_settings` already exists)

## What this does

Adds the `http_request_timeout_seconds` row to `sys_app_settings`, value `0`. It is edited
at **Administration → Configuration → Application → Outside services: request timeout**.

| Value | Effect |
|---|---|
| `0` (default) | No timeout — a call waits for as long as the other end takes, exactly as before 0204 |
| `1`–`120` | A call still running after that many seconds is abandoned and reported as a failure |

## What it governs

The six outside-service clients that had no timeout of their own: Google sign-in (token
and user info), Nominatim geocoding (search and reverse), LRCLIB lyrics, Songfacts,
Open-Meteo weather, and YouTube. The clients that already set their own timeout — Yahoo
quotes and news, ticker and vendor logos, word definitions, the Iconify icon fetch and
calendar feeds — keep their own values and ignore this row.

## Why it defaults to 0

Before this row existed those six had no timeout, and a request to a slow service simply
waited. Seeding `0` keeps that behaviour on deploy; nothing changes until an admin picks a
number.

## Reading it

`resolveHttpTimeoutSeconds` in `src/lib/settings/http-timeout.ts`. A missing row, a blank,
a fraction, a negative number or anything above 120 all read as `0` (no timeout), so a
garbled row can never start cutting off calls that used to work. The clients read it per
request, so a change takes effect on the next call without a restart.

"Reset to Default" restores `0` (`DEFAULT_APP_SETTINGS` in `src/lib/settings/defaults.ts`).
