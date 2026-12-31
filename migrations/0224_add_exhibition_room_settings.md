# Migration 0224: Exhibition room settings and per-picture frames

**Date:** 2026-12-31
**Type:** schema (new columns on three existing tables)

## What this does

| Table | New columns |
|---|---|
| `pho_exhibition_rooms` | `floor` (`wood`/`carpet`), `carpet_pattern`, `carpet_color`, `size` (`auto`/`small`/`medium`/`large`/`huge`), `wall_mode` (`color`/`texture`), `wall_color` (`#rrggbb`, or `''` for the theme's), `wall_texture`, `furniture` (0/1), `plants` (0/1) |
| `pho_exhibitions` | The same nine columns: the defaults a new room copies |
| `pho_exhibition_pictures` | `frame_style`: a chosen frame, or `''` for the automatic mix |

Set in **Picture Gallery → Exhibitions**: **Room settings** for one room, **Settings**
on the exhibition for its defaults (with **Apply to every room**), and the **Frame**
choice on each picture.

## Decisions (Min, 2026-12-31)

- **Frames stay an automatic mix**, with an override per picture. There is no
  room-level frame setting.
- **Exhibition settings are defaults that new rooms copy**, plus an explicit
  **Apply to every room**. Rooms don't follow the exhibition live.
- **A room size is a minimum**: a room with more pictures than its size fits grows,
  and the editor says so. `auto` keeps the old sizing.
- **Carpet colour is a choice**, alongside the pattern.
- **Furniture** means benches in every room, plus a sideboard and armchairs with a
  side table in rooms 12 m and larger. The layout places it (`layout.ts`) and the
  visitor walks around it.
- **Defaults reproduce the old look**, so no existing exhibition changes.
- **Option values are validated in `schema.ts`**, not with CHECK constraints, because
  the lists are expected to grow.

## Rollback

SQLite 3.35+ can `ALTER TABLE … DROP COLUMN` each column added above. Dropping them
loses every room's settings, the exhibition defaults and chosen frames; rooms go back
to the old look. Nothing else is affected.
