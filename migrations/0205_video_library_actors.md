# Migration 0205: Video Library actors

**Date:** 2026-12-08
**Type:** schema (two new tables) + a one-off data backfill

## What this does

| Table | Holds |
|---|---|
| `vid_video_actors` | `(video_id, actor_name, sort_order)`: a video's actors, in the order typed |
| `vid_recycled_video_actors` | the same for a binned video, so a restore gives them back |

`actor_name` is `COLLATE NOCASE`, so a video can't list "Aoi Sora" and "aoi sora" both.

It also **backfills** both tables from the descriptions: a video filed from a metadata
folder has an `Actor = A, B, C` line (written by `describeVideoNfo`). Each comma-separated
name becomes an actor, in order. The description isn't changed.

The backfill skips:
- a name ending in `…`, which the 5,000-character description cap cut short;
- a name over 100 characters, which is the schema's cap.

## Decisions (Min, 2026-12-08)

- **A free list, not a managed one.** There's no `vid_actors` master table and no Actors
  screen. The editor's autocomplete offers the distinct names already in use.
- **The `.nfo` intake does both.** It still writes the `Actor = …` line into the
  description, and now also fills the Actors field.
- **Backfill the videos already filed** from their `Actor = …` line.

## Rollback

`DROP TABLE vid_video_actors; DROP TABLE vid_recycled_video_actors;`. This loses every actor
and nothing else. The descriptions still carry the `.nfo` names.
