# Migration 0227: Library View's drawn carpets and wall finishes

**Date:** 2026-12-31
**Type:** schema (new columns on an existing table)

## What this does

| Table | New columns |
|---|---|
| `vid_library_rooms` | `carpet_pattern` (default `'plain'`), `carpet_color` (default `''`, the theme's colour), `wall_texture` (default `'plaster'`) |

Chosen in **Video Library → Library View → Library settings**, with the same fields
Picture Gallery → Exhibitions → Room settings uses (`RoomDressingFields`). The option
lists are the shared room dressing's, `src/lib/room-dressing`.

## Decisions (Min, 2026-12-31)

- **Library View gets Exhibitions' drawn carpets and walls**: six carpet patterns in
  five named colours, and seven wall finishes.
- **A theme colour for carpets, in both modules**: `''` is the theme's own carpet colour
  (a muted version of its accent), which is what every Library View carpet was before
  this migration. Exhibitions accepts `''` too, in its existing `carpet_color` columns
  (TEXT, unchecked), so it needs no migration of its own.
- **A texture-library picture still replaces what is drawn**, as before: a carpet
  picture replaces the pattern, a wall picture the finish.
- **The wall colour tints the finish and a wall picture**, as Library View's always has.
  Exhibitions keeps showing wall pictures exactly as uploaded.
- **Defaults reproduce every room as it was**, so existing rooms look the same.

## Rollback

`ALTER TABLE vid_library_rooms DROP COLUMN` each of the three columns (SQLite 3.35+).
Rooms go back to a plain theme-coloured carpet and plaster walls. Nothing else is
affected.
