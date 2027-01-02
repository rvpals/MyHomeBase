# Migration 0229: share an exhibition by link

**Date:** 2027-01-01
**Type:** schema (new columns and an index on an existing table)

## What this does

| Table | New column | Meaning |
|---|---|---|
| `pho_exhibitions` | `share_mode` | `private` (default), `public` or `password` |
| `pho_exhibitions` | `share_token` | The random part of the link, or NULL until first shared. Unique. |
| `pho_exhibitions` | `share_password` | The share code for `password` mode, or `''` |

Chosen in **Picture Gallery → Exhibitions → Settings… → Exhibition Sharing Options**. The link
is the application's **HOME URL** (migration 0230) followed by `/share/exhibition/<token>`.

## Decisions (Min, 2027-01-01)

- **Three modes.** Private is today's behaviour. Public: anyone with the link walks the
  exhibition, no sign-in. Password: the same link, plus a password to enter.
- **The token is stored, not the whole URL.** The URL is built from the HOME URL setting, so
  changing the NAS's address fixes every link at once.
- **The app generates the password; the owner can type over it.**
- **The password is stored readable**, so the owner can see it again to pass it on. It is a
  share code for one exhibition, never an account password.
- **Going back to private keeps the token**, so sharing again restores the same link.
  **New link** replaces it, and the old link stops working.
- **Visitors see**: the walk-through, picture notes and full-size photos. **Not** file names,
  folder paths, photo details (EXIF can carry GPS) or downloads. Public image routes address
  pictures by their id in this exhibition, never by path, and serve nothing outside it.
- **Wrong passwords are throttled**: 10 tries a minute per link, in memory (reset on restart).

## Rollback

Drop the index, then `ALTER TABLE … DROP COLUMN` each of the three columns (SQLite 3.35+).
Every exhibition becomes private again and every shared link stops working.
