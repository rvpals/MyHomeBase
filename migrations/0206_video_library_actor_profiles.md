# Migration 0206: Video Library actor profiles

**Date:** 2026-12-09
**Type:** schema (one new table)

## What this does

| Table | Holds |
|---|---|
| `vid_actors` | `name` (primary key, NOCASE), `description`, `headshot_image` (BLOB) + `headshot_mime_type`, timestamps |

It's edited on **Meta Data → Categories & Tags → Actors**. The video↔actor pairing is
still `vid_video_actors` (0205). This table only holds what's said about an actor.

## Decisions (Min, 2026-12-09)

- **A profile is optional.** The Actors card lists every name on a video plus every
  profile.
- **An actor can be added from the card** before any video names them.
- **Delete removes only the profile** (description and headshot). It doesn't take the
  name off any video, so the actor stays listed while a video names them.
- **Rename renames everywhere.** It changes the profile and every video's pairing. If the
  new name already exists, the two merge: the target keeps its own description and
  headshot, and only gets the old actor's where its own is blank.
- **Headshots are shrunk on the server** to 400px on the longest edge, as JPEG, with the
  same 10 MB upload cap as a thumbnail.
- **Clicking an actor** opens a dialog with their profile and works, linking to the Home
  list filtered to them.

## Rollback

`DROP TABLE vid_actors;`. This loses every description and headshot. Actor names on
videos aren't affected.
