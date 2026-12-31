-- Two changes, both for Video Library → Library View's room settings (Min, 2026-12-31).
--
-- 1. The texture library (0113) becomes the app's one place to upload a texture, of
--    any kind. Each picture gets a `kind`: `background` (what every picture was until
--    now, drawn behind a screen), `wall` (papers a 3D room's walls) or `carpet` (covers
--    a 3D room's floor). Every picker that draws behind a page lists backgrounds only,
--    so a wall or carpet picture never turns up there. The 20-picture cap (enforced in
--    the lib, not here) now counts each kind separately.
--
-- 2. `vid_library_rooms`: how each of Library View's three rooms is dressed. One row
--    per room, keyed by the room's kind; a room with no row uses the defaults, which
--    are the room as it was before this migration (medium, wooden floor, theme wall
--    colour, plain plaster, furniture and plants on). Household-wide, and changeable
--    by anyone granted Video Library: it only changes how a room looks.
--
-- No DB-level foreign keys, per project convention: a texture id left pointing at a
-- deleted picture reads as "none" (plain carpet, plain plaster), as 0117's module
-- texture pointer does.

ALTER TABLE sys_dashboard_textures
  ADD COLUMN kind TEXT NOT NULL DEFAULT 'background'
  CHECK (kind IN ('background', 'wall', 'carpet'));

CREATE TABLE vid_library_rooms (
  -- Which room: the `LibraryRoomKind` in src/lib/video-library/library-view.ts.
  room_kind          TEXT    PRIMARY KEY
                             CHECK (room_kind IN ('performers', 'categories', 'codes')),

  -- How wide and tall the room is. The depth still grows with the cards it holds.
  size               TEXT    NOT NULL DEFAULT 'medium'
                             CHECK (size IN ('small', 'medium', 'large', 'huge')),

  -- What the floor is made of.
  floor              TEXT    NOT NULL DEFAULT 'wood'
                             CHECK (floor IN ('wood', 'carpet')),

  -- The carpet's pattern, a `carpet` picture in the texture library, or NULL for a
  -- plain carpet. Kept while the floor is wood, so switching back restores it.
  carpet_texture_id  INTEGER,                         -- -> sys_dashboard_textures.id

  -- The wall colour as #rrggbb, or '' for the theme's colour.
  wall_color         TEXT    NOT NULL DEFAULT '',

  -- The walls' paper, a `wall` picture in the texture library, or NULL for plaster.
  wall_texture_id    INTEGER,                         -- -> sys_dashboard_textures.id

  show_furniture     INTEGER NOT NULL DEFAULT 1 CHECK (show_furniture IN (0, 1)),
  show_plants        INTEGER NOT NULL DEFAULT 1 CHECK (show_plants IN (0, 1)),

  updated_at         TEXT    NOT NULL DEFAULT (datetime('now'))
);
