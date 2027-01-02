# Migration 0228: Library View's movie projector

**Date:** 2027-01-01
**Type:** schema (new column on an existing table)

## What this does

| Table | New column |
|---|---|
| `vid_library_rooms` | `show_projector` (INTEGER 0/1, default `0`) |

Switched in **Video Library → Library View → Library settings**, on each room's tab, as
**A movie projector**.

## Decisions (Min, 2027-01-01)

- **Per room, off by default.** A room with the projector on gets a projection screen
  on the reading corner's side wall, across the room from the couch, and a projector
  hanging from the ceiling. The floor lamp that would stand in front of the screen is
  left out.
- **Project from the book.** A video's page gets "▶ Project" (one per part) when the
  book was opened in a room with the projector on. Pressing it closes the book, walks
  the visitor to a seat about 6 m in front of the screen, dims the lights and plays the
  file on the screen with sound. Stop, or the last part ending, brings the lights up.
- **VR videos are not projected**: a 180°/360° file shows as two warped halves on a flat
  screen. They keep "Play in VR".
- **No resume, no saved position**: a projection starts at the part's beginning and
  records nothing. Play keeps doing both.
- **Not in the headset's own book** (Go to VR).

## Rollback

`ALTER TABLE vid_library_rooms DROP COLUMN show_projector` (SQLite 3.35+). Every room
loses its projector; nothing else is affected.
