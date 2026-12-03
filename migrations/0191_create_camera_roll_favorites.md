# Migration 0191: create tol_camera_roll_favorites

**Date:** 2026-12-02
**Type:** schema (new table)

## What this does

Adds `tol_camera_roll_favorites`, the saved folders for **Tools → Camera Roll Sorter**.
One shared list, offered in both the source and the target pickers.

| Column | Meaning |
|---|---|
| `id` | Row id. |
| `path` | Absolute folder path, unique. |
| `created_by` | `sys_users.id` of whoever saved it — attribution only. |
| `created_at` | When it was saved. |

## Decisions

- **Shared, not per user**, like the TODO Lists (0123): everyone with Tools access sees
  and can remove every favorite.
- **Confined to the root.** `addFavorite` refuses a folder outside the admin's
  `tools_camera_roll_root` module setting (Administration → Configuration → Application).
  That setting is a `sys_module_settings` row and needs no migration.
- Run state and the run log are **not** stored — they live in memory for the length of a
  run (`src/lib/camera-roll/run-registry.ts`).

## Rollback

`DROP TABLE tol_camera_roll_favorites;` — loses only the saved folders.
