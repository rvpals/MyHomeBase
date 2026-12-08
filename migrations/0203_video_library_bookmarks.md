# Migration 0203: Video Library bookmarks (`vid_bookmarks`)

**Date:** 2026-12-07
**Type:** schema (one new table and its index)

## What this does

| Table | Holds |
|---|---|
| `vid_bookmarks` | `id`, `video_id`, `file_id` (the part), `position_seconds` (within that part), `note` (`''` = none), `created_by`, `created_at`, `updated_at` |

A bookmark marks a moment in a video. Where it's made:
- the player's 🔖 button, which asks for a note;
- a headset's A / X button, which saves no note;
- the CLI.

Where it's listed:
- the Edit screen's **Bookmarks** tab;
- the Video Tree's picked-video panel;
- the new **Bookmarks** section, as All, by category or by tag.

Opening a bookmark plays from its moment and shows the note for 5 s, while the module
setting `show_bookmark_note` (in `sys_module_settings`, no schema) is on. The Home
screen's search also matches bookmark notes.

## Decisions (Min, 2026-12-07)

- **Shared by the household**, any number per video. Each records who made it.
- **The part is stored by file id.** Removing a part deletes its bookmarks.
- Recycling keeps the rows, hidden, and a restore brings them back. A permanent delete
  removes them.
- In a headset, A / X adds a bookmark with no note (typing there isn't practical); the
  note can be added later. An opened bookmark's note is drawn into the scene.
- The new switch **Show note on bookmark when playing bookmarked video** is on by default
  and admin-only, like *Resume video when playing again*.

## Rollback

`DROP TABLE vid_bookmarks;` This loses every bookmark and nothing else.
