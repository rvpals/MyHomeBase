# Migration 0220: seed home_screen_layout setting

**Date:** 2026-12-28
**Type:** data-only (no schema change — `sys_app_settings` already exists)

## What this does

Adds the `home_screen_layout` row to `sys_app_settings`, value `classic`. It is edited at
**Administration → Configuration → Application → Home screen layout**, and it is one
switch for the whole household.

| Value | What `/` draws |
|---|---|
| `classic` (default) | The original home screen, unchanged: navigation tree, widget grid, Dashboard Widgets, each reader's own card layout |
| `one-screen` | Home drawn like a one-screen module: greeting hero, systems menu, a pinned *Today* tab, system tabs. Mockup: `docs/mockups/home-one-screen.html` |

The classic screen is kept as the fallback. Switching back loses nothing: the new layout
reads the same settings and writes none of the classic screen's.

## Reading it

`resolveHomeScreenLayout` in `src/lib/settings/home-screen-layout.ts` **fails towards
classic**: only `one-screen` (trimmed, any case) picks the new layout. A missing row, a
blank or a typo all read as classic, the known-good page.

`INSERT OR IGNORE` so re-running against a DB that already has the row is a no-op.
Mirrored in `src/lib/settings/defaults.ts` (`DEFAULT_APP_SETTINGS`) — keep both in sync.
Saving goes through `setValue` (an upsert), so the switch works even before this runs.
