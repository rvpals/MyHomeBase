# Migration 0215: Video Library intake tag rules

**Date:** 2026-12-22
**Type:** schema (two new tables)

## What this does

| Table | Holds |
|---|---|
| `vid_intake_tag_rules` | `id`, `input_tag` (unique, NOCASE), `skip` (0/1, "Do not add"), timestamps (with an `updated_at` trigger) |
| `vid_intake_tag_rule_targets` | `id`, `rule_id`, `tag_name`, `sort_order`: the tags a rule maps its input tag to |

It backs the **Intake Tag parsing** tab on **Video Library → Manage → Meta Data**. Each
rule rewrites one tag that intake parses from a metadata folder's `.nfo` genres:
`AAA` → `BBB`, or `AAA` → `BBB` + `CCC`, or, with **Do not add**, `AAA` is dropped.
Rules are created, edited and deleted on that tab, or from the CLI (`video-library
tag-rules`, `tag-rule-save`, `tag-rule-delete`).

## Decisions (Min, 2026-12-22)

- **Rules run when the form opens.** The Tags field shows the rewritten tags, so they
  can still be changed before saving.
- **Intake-parsed tags only.** Tags typed on the form, or added by a prefill template
  or a combo, aren't rewritten.
- **The description's `Genre = …` line keeps the raw genres**, as a record of what the
  file said.
- **Targets are free text**, not tag ids: a target that isn't a tag yet is created
  when the video is saved.
- **Shared by the household.** There's no owner column.

## Rollback

`DROP TABLE vid_intake_tag_rule_targets; DROP TABLE vid_intake_tag_rules;`. This loses
every rule. Videos aren't affected.
