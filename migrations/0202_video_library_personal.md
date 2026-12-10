# Migration 0202: Video Library personal rating and note

**Date:** 2026-12-07
**Type:** schema (four new columns on two existing tables)

## What this does

| Table | New columns |
|---|---|
| `vid_videos` | `personal_rating` (INTEGER, 0–5, 0 = not rated), `personal_note` (TEXT, `''` = none) |
| `vid_recycled_videos` | the same two, so a binned video keeps them through a restore |

They're edited on the Edit video screen's **Personal** tab and the Video Tree's
picked-video panel. The rating shows as read-only stars on Home cards and list rows.

## Decisions (Min, 2026-12-07)

- **One shared value per video for the household**, not per reader, despite the name.
- **Saved on their own**, separately from the Details form's Save:
  - a star saves on click, and clicking the current star clears the rating;
  - the note saves when its box loses focus.
- ~~Not on the File a video form, since the video doesn't exist until it's filed.~~
  **Reversed 2026-12-10 (Min):** the File a video form takes both, saved in the same
  `INSERT` as the video when File video is pressed (not on their own), and a prefill
  template can start them. No schema change: the columns are these, and templates keep
  their fields in `fields_json`.
- Changing them doesn't move `updated_at`, which the thumbnail URL uses to bust the cache.

## Rollback

SQLite 3.35+ can `ALTER TABLE … DROP COLUMN` each of the four. That loses every rating and
note and nothing else.
