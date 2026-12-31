# Migration 0222: Picture Browser favorite folders

**Date:** 2026-12-30
**Type:** schema (one new table)

## What this does

| Table | Holds |
|---|---|
| `pho_picture_browser_favorites` | `id`, `path` (relative to the photo archive, unique), `description` (blank when none), `created_by`, `created_at`. One row per favorite folder |

Folders are added from **Picture Gallery → Picture Browser** with the **☆ Favorite**
action. The **Favorite folders** card lists them, and clicking one opens that folder.

## Decisions (Min, 2026-12-30)

- **A list of its own**, kept apart from File Center's (`tol_file_center_favorites`,
  0210). The two screens browse different folders, so a path saved in one would mean
  something else in the other.
- **The same shape as 0210**, so one repository class (`SqliteFileCenterFavoriteRepository`,
  given the table name) reads both.
- **Shared by the household**: no `user_id`, like File Center's favorites and the
  Favorite photos.
- **Relative paths**, read against the photo archive. If the archive path changes, a
  saved path is read against the new one. A path that doesn't exist there fails to
  open and can be removed.

## Rollback

`DROP TABLE pho_picture_browser_favorites;`. This loses every Picture Browser favorite
and its description. Nothing else is affected.
