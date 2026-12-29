# Migration 0221: Change history checklist

**Date:** 2026-12-29
**Type:** schema (new table)

## What this does

Lets Administration → About → Change history tick each logged change off once it has
been seen working after a deploy.

| Change | Holds |
|---|---|
| `sys_change_checks` (new) | `item_key` (primary key), `checked_by`, `checked_at` |

## Decisions (Min, 2026-12-29)

- **A plain tick**, no "works / problem" verdict and no note.
- **One shared list**, not per user.
- **Each release has "Mark all checked"**, to clear the backlog of old releases.
- The ticks live in the database, not in `CHANGE_HISTORY.md`, which every release
  overwrites. An item is keyed by a fingerprint of its release heading and its own first
  line, so **rewording a shipped item drops its tick**. Old entries are rarely edited.

## Rollback

`DROP TABLE sys_change_checks;` Loses the ticks only; the log itself is a file.
