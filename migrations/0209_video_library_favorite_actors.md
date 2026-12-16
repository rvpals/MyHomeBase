# Migration 0209: Video Library favourite performers

**Date:** 2026-12-15
**Type:** schema (one new table)

## What this does

| Table | Holds |
|---|---|
| `vid_favorite_actors` | `name` (primary key, NOCASE), `created_at`. One row per favourite performer |

It's toggled by the heart on **Meta Data → Performers** and on the **Performers** cover
flow.

## Decisions (Min, 2026-12-15)

- **Shared by the household**, the same way favourite videos (`vid_favorite_videos`) are.
- **Its own table, not a column on `vid_actors`.** Most performers have no profile row,
  and hearting one shouldn't create a profile, which would hide "no profile" and show
  Delete profile.
- **Delete profile keeps the heart.** If the performer leaves the list (no video names
  them any more), the row stays behind unseen, and the heart comes back if the name
  is used again.
- **Rename moves the heart.** In a merge, the merged performer is a favourite if either
  side was.
- **The card stays A–Z.** Favourites don't sort first.

## Rollback

`DROP TABLE vid_favorite_actors;`. This loses every heart. Nothing else is affected.
