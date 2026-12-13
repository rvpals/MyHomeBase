# Migration 0208: Video thumbnail as a file

**Date:** 2026-12-13
**Type:** schema (one column on two tables)

## What this does

| Table | Change |
|---|---|
| `vid_videos` | adds `thumbnail_relative_path TEXT` (NULL = no thumbnail file) |
| `vid_recycled_videos` | adds the same column, so a binned video keeps it through a restore |

A video's thumbnail moves out of the database and into the library folder, beside the
video: `Drama/ABP/ABP-073.jpg` next to `ABP-073.mp4` and its `ABP-073-01.jpg`
screenshots. A video with no Video ID uses its entry id: `Short Video/MISC/17.jpg`.

## Decisions (Min, 2026-12-13)

- **Beside the video, named after the Video ID**, like the screenshots (2026-12-12).
- **Still 640px.** The screens are tuned to it; a release folder's original picture
  stays where it was (Source A) or is deleted after filing (Source B), as before.
- **The file is not renamed** when the Video ID changes, like the video and screenshots.

## Old thumbnails

The `thumbnail_image` / `thumbnail_mime_type` BLOB columns are kept. A video whose
thumbnail is still a BLOB shows it from there. `video-library relocate-thumbnails
[--dry-run]` writes each live video's BLOB out as its `.jpg`, stores the path and clears
the BLOB. Binned videos keep theirs. Dropping the BLOB columns is a later migration.

## Rollback

Restore the pre-migration backup. Dropping the columns alone would lose the paths of
thumbnails already written out as files, whose BLOBs have been cleared.
