# Migration 0189: journal persons

**Date:** 2026-11-28
**Type:** new tables

## What this does

Creates two tables for tracking the people a journal entry is about.

### `jrn_persons`

| Column | Type | Notes |
|---|---|---|
| `id` | `INTEGER PRIMARY KEY AUTOINCREMENT` | |
| `first_name` | `TEXT NOT NULL DEFAULT ''` | |
| `last_name` | `TEXT NOT NULL DEFAULT ''` | |
| `display_name` | `TEXT NOT NULL` | unique, `NOCASE`; filled with "First Last" by the use-case when left blank |
| `date_of_birth` | `TEXT NOT NULL DEFAULT ''` | `YYYY-MM-DD`, `''` = not known |
| `description` | `TEXT NOT NULL DEFAULT ''` | |
| `headshot_image` | `BLOB` | nullable |
| `headshot_mime_type` | `TEXT` | nullable, set together with the image |
| `created_at` / `updated_at` | `TEXT NOT NULL` | `updated_at` maintained by a trigger |

Plus `idx_jrn_persons_display_name` (unique, `NOCASE`) and
`jrn_persons_set_updated_at`.

### `jrn_entry_persons`

| Column | Type | Notes |
|---|---|---|
| `id` | `INTEGER PRIMARY KEY AUTOINCREMENT` | |
| `entry_id` | `INTEGER NOT NULL` | → `jrn_entries.id` |
| `person_id` | `INTEGER NOT NULL` | → `jrn_persons.id` |
| `created_at` | `TEXT NOT NULL` | |

Plus `idx_jrn_entry_persons_unique` on `(entry_id, person_id)` and
`idx_jrn_entry_persons_person_id`.

## Why

Tags have been standing in for people, but a tag is a bare word. A person has a
name, a birthday, a note and a face, and is often tagged under several spellings.
Persons are managed on Journal → Configuration → Meta Data → **Person**, which
also has a *Map existing tag → person* tool that links every entry carrying a tag
to a person in one go. Entries pick their people in the editor's Misc tab, and the
viewer lists them under Misc Info.

## Why the links are not part of the entry aggregate

Categories, tags and locations are rewritten on every entry save and move into the
recycle bin with the entry. Person links are written by their own use-case and
stay put while an entry sits in the bin — the same arrangement clip links use
(migration 0155). `jrn_entries` is `AUTOINCREMENT`, so a binned entry's id is never
reused, and restore puts the entry back at that id. The rare fresh-id fallback
re-points the links; *Delete forever* and *Empty bin* remove them. Every count and
list joins `jrn_entries`, so a binned entry's links are invisible meanwhile.

## Why the display name is unique

It is what the pickers list and what a metadata backup matches on. Two people both
shown as "Min" could not be told apart in either place.

## Headshots

Bytes in a BLOB with their mime type, served by `/api/journal/persons/[id]/photo`,
the same as `sys_users.avatar` and recipe pictures. Not a base64 data URL in a
column — migration 0079 dropped `jrn_entry_images` for exactly that. The browser
downsizes the picture before upload.

## No foreign keys

Per project convention. Deleting a person deletes its links in the same
transaction; deleting an entry outright (or clearing the journal) deletes its links.

## Rolling back

```sql
DROP INDEX idx_jrn_entry_persons_person_id;
DROP INDEX idx_jrn_entry_persons_unique;
DROP TABLE jrn_entry_persons;
DROP TRIGGER jrn_persons_set_updated_at;
DROP INDEX idx_jrn_persons_display_name;
DROP TABLE jrn_persons;
```

Only the persons and their links are lost; no entry changes.
