# Migration 0200: application state (`sys_app_state`)

**Date:** 2026-12-07
**Type:** schema (one new table, one backfilled row)

## What this does

Adds a general key/value store for **facts the application records about itself**, as
opposed to settings somebody chooses.

| Table | Holds |
|---|---|
| `sys_app_state` | `state_key` (primary key, namespaced: `<area>.<thing>.<fact>`), `state_value` (text, non-empty), `created_at`, `updated_at` (set by trigger) |

Its first user is the Journal's calendar import: `journal.ics.last_event_date` is the
latest event date (YYYY-MM-DD) any import has written or refreshed. The import screen
pre-fills **From date** with that date minus 7 days.

The migration backfills that key from `MAX(entry_date)` of the `jrn_entries` rows with
`source = 'ics'`. No row is written when nothing has been imported from a calendar.

## Why a new table and not `sys_app_settings`

- `sys_app_settings` has **Reset to defaults** (Admin), which deletes every row and
  reinserts `DEFAULT_APP_SETTINGS`. A recorded fact is not a default and would be lost.
- `sys_module_settings` is rewritten wholesale by Journal → Preferences, which would
  drop any key that screen doesn't know about.

## Decisions (Min, 2026-12-07)

- Written **one key at a time** (an upsert); nothing deletes or rewrites the table wholesale.
- **No seeds of defaults, no reset, no edit screen.** A missing key means "never
  recorded". Readable in Admin → SQL Explorer.
- The calendar mark **only moves forward**: re-importing an older range leaves it alone.
- Only events that were **imported or refreshed** advance it; skipped rows don't.
- Overlap is a fixed **7 days**, not a preference.

## Rollback

`DROP TRIGGER app_state_set_updated_at; DROP TABLE sys_app_state;` Loses the recorded
calendar mark only; the import screen then starts with a blank From date as before.
