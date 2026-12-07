# Migration 0199: taxonomy combos for the Document Library

**Date:** 2026-12-06
**Type:** schema (two new tables)

## What this does

Brings the *Prefill Category/Tags Combo* (Journal 0177/0197, Video Library 0198) to the
Document Library. A combo is a named set of categories and tags; picking one in the
document editor **replaces** the document's two lists. Combos can be gathered into
optional groups with an icon, and the picker opens on the groups.

| Table | Holds |
|---|---|
| `doc_taxonomy_combo_groups` | `name` (unique ignoring case), `description`, optional icon (`icon_image` + `icon_image_mime_type`) |
| `doc_taxonomy_combos` | `name` (unique ignoring case), `description`, `categories_json`, `tags_json` (JSON name arrays), `group_id` (NULL = Ungrouped) |

## Decisions (Min, 2026-12-06)

- **Own tables**, not shared with the Journal's or the Video Library's. The rules and the
  UI are shared (`@/lib/shared/taxonomy-combos`, `TaxonomyComboManager`,
  `TaxonomyComboPicker`).
- **Deleting a category or tag strips it from every combo** in the same transaction.
- **Not in the bulk-edit dialog** — the single-document editor only, as in the other two.
- Offered on File a document **and** Edit. Applies at once, without asking, even over a
  non-empty selection.
- Deleting a group moves its combos to Ungrouped. Groups and combos sort by name.
- The group icon is an uploaded image (128 KB cap), not an icon slot.

## Rollback

`DROP TABLE doc_taxonomy_combos; DROP TABLE doc_taxonomy_combo_groups;` Loses the combos
and groups only; no document, category or tag is touched.
