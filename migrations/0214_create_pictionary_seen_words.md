# Migration 0214: remember which Pictionary words have been dealt

**Date:** 2026-12-20
**Type:** one new table (`gam_pictionary_seen`)

## What this does

A Pictionary session already never repeats a word within itself, but that memory died
with the session — the next game could deal last night's words straight back. This
table remembers every word the household has been shown, so a new game draws from the
words nobody has seen yet.

When every playable word in a tier has been seen, that tier's rows are cleared and a
new cycle starts (`recordDealtWord` in `src/lib/games/games.ts`). Games → Configuration
shows "x of y used" per tier and can reset a tier, or all of them, by hand.

## Decisions

- **One list for the household**, not per user. The game is pass-and-play on a shared
  device; who is signed in says nothing about who was at the table.
- **A swapped word counts as seen.** Everyone at the table saw it on screen, and not
  counting it would let "New word" keep bringing back the words just rejected.
- **Recorded as each word is dealt**, not at the end of a session, so an abandoned game
  still counts.
- **Keyed on the word text**, not a word id: built-in words are code, not rows. A row for
  a custom word that is later deleted is harmless — the counts only count words still in
  the pool, and the cycle check does the same.
- **No `user_id` column.** Nothing reads it, and a household-wide list has no owner.
