# Migration 0230: seed the home_url setting

**Date:** 2027-01-01
**Type:** data-only (no schema change — `sys_app_settings` already exists)

## What this does

Adds the `home_url` row to `sys_app_settings`, value `''`. It is edited at
**Administration → Configuration → Application → HOME URL**.

The HOME URL is the address the Synology NAS answers on from outside, for example
`https://home.example.com` or `https://nas.example.com:5001/myhomebase`. Any link the app
hands out is this address with a path appended (`buildHomeUrl` in
`src/lib/settings/home-url.ts`). The first user is a shared exhibition (migration 0229):
`<HOME URL>/share/exhibition/<token>`.

## Rules

- `http://` or `https://` only, with a host. A path is allowed, for an app served under a
  sub-path; a query string or `#fragment` is not.
- Stored without a trailing slash, so appending a path never doubles one.
- Blank means "not set": the sharing screen says to set it rather than guessing an address.

## Rollback

`DELETE FROM sys_app_settings WHERE key = 'home_url';` — shared links are then shown
without an address until it is set again.
