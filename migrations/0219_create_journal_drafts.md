# Migration 0219: My Journal drafts kept on the server

**Date:** 2026-12-28
**Type:** schema (new table)

## What this does

Keeps the New Entry form's unsaved draft on the server, one per user, so it follows
the writer across devices. Entering a Journal screen while a draft exists now asks
whether to continue writing it.

| Change | Holds |
|---|---|
| `jrn_drafts` (new) | `user_id` (primary key), `draft_json` (the `JournalDraft`), `saved_at` |

## Decisions (Min, 2026-12-28)

- **One draft per user**, latest write wins across tabs and devices.
- **Plain text** on the server, even for an entry about to be saved encrypted.
- **New Entry only** — Edit, Clone and the merge dialog keep no draft.
- **The prompt shows on every Journal screen while a draft exists** (not New Entry,
  which fills itself in as before). "No" asks "Do you want to remove this draft?":
  Yes removes it, No opens it.
- The browser copy (localStorage) stays as the safety net for a closed tab; the newer
  of the two wins.

## Rollback

`DROP TABLE jrn_drafts;` Loses drafts kept on the server only; each browser's own copy
and every saved entry are untouched.
