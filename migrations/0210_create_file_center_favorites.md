# Migration 0210: File Center favorite folders

**Date:** 2026-12-18
**Type:** schema (one new table)

## What this does

| Table | Holds |
|---|---|
| `tol_file_center_favorites` | `id`, `path` (relative to the File Center root, unique), `description` (blank when none), `created_by`, `created_at`. One row per favorite folder |

Folders are added from **Tools → File Center** with the **☆ Favorite** bulk action. The
**Favorite folders** card lists them, and clicking one opens that folder.

## Decisions (Min, 2026-12-18)

- **Shared by the household**, like the Camera Roll Sorter's favorites (0191). There is
  no `user_id`.
- **One description per folder**, typed in the add dialog. It's optional.
- **Saving a folder again** replaces its description, unless the new one is blank, in
  which case the old one stays.
- **Removing asks first.**
- **Relative paths**, the same form the screen uses everywhere. If an admin changes
  the root, a saved path is read against the new root. A path that doesn't exist
  there fails to open and can be removed.

## Rollback

`DROP TABLE tol_file_center_favorites;`. This loses every favorite and its description.
Nothing else is affected.
