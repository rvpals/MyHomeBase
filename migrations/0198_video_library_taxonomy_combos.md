# Migration 0198: taxonomy combos for the Video Library

**Date:** 2026-12-06
**Type:** schema (two new tables)

## What this does

Brings My Journal's *Prefill Category/Tags Combo* (0177, 0197) to the Video Library.
A combo is a named set of categories and tags; picking one in the video editor
**replaces** the video's two lists. Combos can be gathered into optional groups with an
icon, and the picker opens on the groups.

| Table | Holds |
|---|---|
| `vid_taxonomy_combo_groups` | `name` (unique ignoring case), `description`, optional icon (`icon_image` + `icon_image_mime_type`) |
| `vid_taxonomy_combos` | `name` (unique ignoring case), `description`, `categories_json`, `tags_json` (JSON name arrays), `group_id` (NULL = Ungrouped) |

## Decisions (Min, 2026-12-06)

- **Own tables**, not shared with the Journal's. The rules and the UI are shared
  (`@/lib/shared/taxonomy-combos`, `TaxonomyComboManager`, `TaxonomyComboPicker`).
- **Deleting a category or tag strips it from every combo** in the same transaction —
  saving a video re-creates any name it carries, so a stale combo would bring a deleted
  name back. (The Journal does not do this.)
- **No metadata backup** — the Video Library has none.
- Offered on File a video **and** Edit. Applies at once, without asking, even over a
  non-empty selection.
- Deleting a group moves its combos to Ungrouped. Groups and combos sort by name.
- The group icon is an uploaded image (128 KB cap), not an icon slot.

## Rollback

`DROP TABLE vid_taxonomy_combos; DROP TABLE vid_taxonomy_combo_groups;` Loses the combos
and groups only; no video, category or tag is touched.
