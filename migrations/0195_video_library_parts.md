# Migration 0195: Video Library parts

**Date:** 2026-12-05
**Type:** schema (new tables; `vid_videos` and `vid_recycled_videos` rebuilt)

## What this does

Lets one video entry hold several files. Most VR releases are split into 3–4 .mp4 files,
and they belong to one entry, played in order.

| Change | Detail |
|---|---|
| New `vid_video_files` | One row per part: `video_id`, `part_number` (play order), `relative_path` (unique), `original_file_name`, `file_size_bytes`, `duration_seconds` |
| New `vid_recycled_video_files` | The bin's mirror, keyed by `recycled_video_id` |
| `vid_videos` rebuilt | Without `relative_path`, `original_file_name`, `file_size_bytes` |
| `vid_recycled_videos` rebuilt | The same three columns removed |

**Existing data:** every video becomes a one-part video. Its file is copied across as part
1, with the video's length as the part's length. Binned videos the same. Nothing on disk
moves.

## Decisions (Min, 2026-12-05)

- **`duration_seconds` stays on the video**, stored and editable, prefilled with the sum
  of the parts when filed. That is a value derived from other rows, which the database
  guide says to flag — flagged with the plan and accepted, because a reader sometimes
  knows the real running time better than the headers (an intro repeated across parts).
- **Total size is not stored** — `SUM(file_size_bytes)` in the list query.
- **File names:** one part keeps `PREFIX/CODE.mp4`; several are `PREFIX/CODE-part1.mp4`,
  `-part2`… — `-part` so a part can't be mistaken for the `-2` a name clash gets.
- **`part_number` is not unique-indexed:** reordering rewrites several rows, and a unique
  index would trip on the swap half-way through. The library keeps them 1..n.
- **Copy-rename-drop**, not `ALTER TABLE DROP COLUMN`, per `coding-guide.md`. The runner
  wraps the file in one transaction and backs the database up first.

## Rollback

Restore the backup the migration runner took (`myhomebase.db.bak-<stamp>`). A hand
rollback would re-add the three columns and fill them from part 1 of each video, losing
any second and later parts.
