# Migration 0201: Video Library watch positions (`vid_watch_positions`)

**Date:** 2026-12-07
**Type:** schema (one new table)

## What this does

Records where each reader stopped in each video, so pressing **Play** can ask
"Resume where you left off?".

| Table | Holds |
|---|---|
| `vid_watch_positions` | `user_id`, `video_id`, `file_id` (the part), `position_seconds` (within that part), `duration_seconds` (the part's measured length, 0 if unknown), `created_at`, `updated_at`. `UNIQUE (user_id, video_id)`. |

The player reports its position every 15 s, on a pause and on leaving.
`src/lib/video-library/watch-positions.ts` decides what to keep.

## Decisions (Min, 2026-12-07)

- **Per reader**, unlike favourites (household-wide).
- **The part is stored by file id**, so reordering parts can't resume the wrong one. A
  removed part hides the saved spot.
- **Thresholds are fixed defaults, not settings:**
  - nothing is saved in the first 10 s of the first part;
  - the last 30 s (or 95%) of the last part counts as finished, and clears the spot.
- **Album playback (back to back) doesn't resume.**
- **A module switch, "Resume video when playing again"**: the `sys_module_settings` row
  `resume_playback` (`on`/`off`, no row means on), admin-only on Configuration →
  Playback. Off, no spot is saved or offered, and the rows here are kept for when it is
  turned on again. The switch needs no schema of its own.
- Recycling keeps the rows, so a restore brings them back. A permanent delete removes
  every reader's rows for that video (`forgetVideoInCollections`).
  - **Correction (2026-12-07, migration 0203):** a restore used to give the parts new
    file ids, which would have orphaned these rows. Since 0203 the bin keeps each part's
    id (`vid_recycled_video_files.file_id`), so this now holds for videos binned from 0203
    on.

## Rollback

`DROP TABLE vid_watch_positions;` This loses everyone's saved positions and nothing else.
