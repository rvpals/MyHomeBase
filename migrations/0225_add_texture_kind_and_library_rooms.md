# Migration 0225: texture kinds, and Library View's room settings

**Date:** 2026-12-31
**Type:** schema (one new column, one new table)

## What this does

| Change | Holds |
|---|---|
| `sys_dashboard_textures.kind` | `background` (default; every existing picture), `wall` or `carpet` |
| `vid_library_rooms` | One row per Library View room (`room_kind`: `performers`, `categories`, `codes`): `size` (`small`/`medium`/`large`/`huge`), `floor` (`wood`/`carpet`), `carpet_texture_id`, `wall_color` (`#rrggbb`, `''` = theme), `wall_texture_id`, `show_furniture`, `show_plants`, `updated_at` |

Pictures are uploaded and typed under **Admin → Configuration → App Texture**. Rooms are
dressed from the **Library settings** card on **Video Library → Library View**.

## Decisions (Min, 2026-12-31)

- **One texture library for the whole app.** Wall and carpet pictures live in the same
  library as the page backgrounds, told apart by `kind`, rather than in a Video Library
  table of their own. Uploading stays admin-only.
- **Every background picker lists backgrounds only**, so a wall or carpet picture never
  shows behind a page. A picture showing on the dashboard can't change kind until it's
  cleared there.
- **The 20-picture cap counts each kind separately.**
- **Room settings are household-wide** and changeable by anyone granted Video Library.
- **A room with no row is the room as it was before** (medium, wood, theme colour,
  plaster, furniture and plants), so this migration changes nothing on screen.
- **A bigger room is wider and taller; it still grows deeper with the cards it holds.**
- A texture id left pointing at a deleted picture reads as none (plain carpet, plaster).

## Rollback

`DROP TABLE vid_library_rooms;` loses every room's settings. The `kind` column carries a
CHECK, so SQLite won't `DROP COLUMN` it: leave it (older code never reads it, and every
wall and carpet picture then shows as a background), or rebuild the table without it.
