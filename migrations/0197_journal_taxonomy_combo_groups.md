# Migration 0197: groups for My Journal's taxonomy combos

**Date:** 2026-12-06
**Type:** schema (new table + new column)

## What this does

Lets the *Prefill Tags & Category Combo* combos be gathered into named groups with an
icon (e.g. **Medical**). The entry editors' combo picker then opens on the groups: pick a
group, then one of its combos.

| Change | Holds |
|---|---|
| `jrn_taxonomy_combo_groups` (new) | `name` (unique ignoring case), `description`, optional icon (`icon_image` + `icon_image_mime_type`) |
| `jrn_taxonomy_combos.group_id` (new column) | The combo's group, or NULL for Ungrouped |

## Decisions (Min, 2026-12-06)

- **Optional.** A combo need not have a group; existing combos start Ungrouped and keep
  working. With no groups at all, the picker skips the group step.
- **One group per combo** — a column, not a link table.
- **Deleting a group moves its combos to Ungrouped**; the confirm says how many.
- **Search in the picker spans every group**, so typing skips the drill-down.
- **Groups sort by name** — no manual order column.
- The icon is an uploaded image (128 KB cap), the same shape as prefill-template icons
  (0176) — user data, not an icon slot.
- The metadata backup carries groups (with icons) and each combo's group by name.

## Rollback

`DROP TABLE jrn_taxonomy_combo_groups;` and rebuild `jrn_taxonomy_combos` without
`group_id` (or leave the column — nothing reads it once the code is reverted). Loses the
groups only; no combo or entry is touched.
