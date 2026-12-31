# Migration 0223: Exhibitions (3D walk-through galleries)

**Date:** 2026-12-30
**Type:** schema (three new tables)

## What this does

| Table | Holds |
|---|---|
| `pho_exhibitions` | `id`, `name` (unique, case-insensitive), `description` (blank when none), `created_at`, `updated_at` |
| `pho_exhibition_rooms` | `id`, `exhibition_id`, `name` (unique within its exhibition), `sort_order`, `created_at`, `updated_at` |
| `pho_exhibition_pictures` | `id`, `room_id`, `relative_path` (unique within its room), `sort_order`, `note` (blank when none), `pin_wall` (`''` or `n`/`e`/`s`/`w`), `pin_slot`, `added_at` |

Exhibitions are built and walked in **Picture Gallery → Exhibitions**. Rooms are joined
in a line by doorways, in room order. Pictures are hung around the walls automatically,
in the room's order; a pinned picture keeps its wall and position, and the rest fill
in around it. The layout is computed in `src/lib/exhibitions/layout.ts`, not stored.

## Decisions (Min, 2026-12-30)

- **A concept of its own**, not a 3D view of Albums: an exhibition's rooms hold photos
  from anywhere in the archive, independent of how albums are organised.
- **Auto-layout with pin overrides.** Pinning onto a pinned position swaps the two.
- **The curation note belongs to the picture's place in a room**, not to the photo, so
  the same picture can carry a different story in another exhibition.
- **Shared by the household**: no `user_id`, like Albums and Favorite photos.
- **Paths only**, like Albums. Deleting an exhibition, a room or a picture never
  touches a file.
- **Limits** (enforced in the use-cases, not the schema): 20 rooms per exhibition and
  60 pictures per room, so the scene stays responsive on a phone.
- **No foreign keys**, per project convention; the repository deletes children
  explicitly in one transaction.

## Rollback

```sql
DROP TABLE pho_exhibition_pictures;
DROP TABLE pho_exhibition_rooms;
DROP TABLE pho_exhibitions;
```

This loses every exhibition, room, note and pin. No photo file and no other table is
affected.
