# Migration 0196: Video Library albums and favourites

**Date:** 2026-12-05
**Type:** schema (new tables)

## What this does

Adds Picture Gallery's two collections to the Video Library.

| Table | Holds |
|---|---|
| `vid_albums` | A named album: `name` (unique ignoring case), `description` |
| `vid_album_videos` | A video's place in an album: `album_id`, `video_id`, `sort_order`; a video is in an album at most once |
| `vid_favorite_videos` | One row per starred video, keyed by `video_id`, with an optional `note` |

## Decisions (Min, 2026-12-05)

- **Shared by the household**, like Picture Gallery's albums (0087) and favourites (0073):
  no `user_id`.
- **Entries, not files.** Both point at `vid_videos.id`, so a multi-part video (0195) is in
  an album once and plays all its parts.
- **The bin keeps them.** Recycling a video leaves its album places and favourite in place;
  every read joins `vid_videos`, so they are hidden while it is binned and return on restore
  (which reuses the same id). Deleting for good removes them (`forgetVideoInCollections`).
- **The favourite note** is kept, as Picture Gallery has one.
- **"Play album"** is offered only when every video shares one play mode (all flat, or all VR
  with the same layout) — a decision in the library (`sharedPlayMode`), not a column.

## Rollback

`DROP TABLE vid_favorite_videos; DROP TABLE vid_album_videos; DROP TABLE vid_albums;` —
loses the albums and favourites only; no video or file is touched.
