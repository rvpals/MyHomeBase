# Migration 0226: Exhibitions carpets and walls from the texture library

**Date:** 2026-12-31
**Type:** schema (new columns on two existing tables)

## What this does

| Table | New columns |
|---|---|
| `pho_exhibition_rooms` | `carpet_texture_id`, `wall_texture_id`: a `carpet` / `wall` picture in `sys_dashboard_textures`, or NULL |
| `pho_exhibitions` | The same two: the defaults a new room copies |

Chosen in **Picture Gallery → Exhibitions → Room settings** (and the exhibition's
**Settings**), from the same picture grid Video Library → Library View uses. Admins
upload the pictures under **Administration → Configuration → App Texture**.

## Decisions (Min, 2026-12-31)

- **A library picture replaces the drawn pattern**, and "None" (NULL) keeps it: a
  carpet picture applies when the floor is carpet, a wall picture when the walls are
  textured. The drawn patterns and colours from 0224 are kept for when it's cleared.
- **Shown exactly as uploaded**: a library wall picture is never tinted by the wall
  colour (unlike Video Library's).
- **Repeats every 1.5 m**, like Video Library's.
- **Checked when saved**: a picture must be of the right kind and still in the library.
  One deleted later reads as NULL (the drawn pattern), so a delete never leaves a room
  pointing at a missing image.
- **Pointers, not foreign keys**, per project convention (as 0117 and 0225).

## Rollback

`ALTER TABLE … DROP COLUMN` each of the four columns (SQLite 3.35+). Rooms go back to
their drawn carpets and wall finishes. Nothing else is affected.
