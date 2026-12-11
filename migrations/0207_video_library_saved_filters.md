# Migration 0207: Video Library saved filters

**Date:** 2026-12-10
**Type:** schema (one new table)

## What this does

| Table | Holds |
|---|---|
| `vid_saved_filters` | `id`, `name` (unique, NOCASE), `category_name`, `description`, `filter_json`, timestamps (with an `updated_at` trigger) |

It backs the saved-filter dropdown on **Video Library → Library Entries**, the new
screen modelled on Journal → Entries. A filter is created, edited and deleted from
that screen's Filtering card, or from the CLI (`video-library filters`,
`filter-save`, `filter-delete`).

## Decisions (Min, 2026-12-10)

- **Saved filters, as in Journal.** The columns are Journal's (`jrn_saved_filters`,
  migrations 0043 and 0152): a free-text category to group by and a description.
- **`filter_json` is the condition tree**, the same allowed JSON exception as 0043. It
  isn't queried by SQL: the library matches videos in memory (see
  `src/lib/video-library/entry-filter.ts`).
- **Shared by the household.** There's no owner column.

## Rollback

`DROP TABLE vid_saved_filters;`. This loses every saved filter. Videos aren't affected.
