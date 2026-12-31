-- Picture Gallery → Exhibitions: how each room is dressed, the exhibition's defaults
-- for new rooms, and a frame chosen per picture. See 0224_add_exhibition_room_settings.md.
--
-- Every default reproduces the look rooms had before this migration (wood floor, the
-- theme's wall colour, sized to fit, no furniture, the automatic frame mix), so
-- existing exhibitions look exactly as they did.
--
-- Option values are checked in `src/lib/exhibitions/schema.ts`, not here: the lists
-- will grow (more carpets, more wallpapers) and a CHECK would need a table rebuild
-- each time. Blank, never NULL, per coding-guide.md.

ALTER TABLE pho_exhibition_rooms ADD COLUMN floor          TEXT    NOT NULL DEFAULT 'wood';
ALTER TABLE pho_exhibition_rooms ADD COLUMN carpet_pattern TEXT    NOT NULL DEFAULT 'plain';
ALTER TABLE pho_exhibition_rooms ADD COLUMN carpet_color   TEXT    NOT NULL DEFAULT 'burgundy';
ALTER TABLE pho_exhibition_rooms ADD COLUMN size           TEXT    NOT NULL DEFAULT 'auto';
ALTER TABLE pho_exhibition_rooms ADD COLUMN wall_mode      TEXT    NOT NULL DEFAULT 'color';
-- '#rrggbb', or '' for the theme's own wall colour.
ALTER TABLE pho_exhibition_rooms ADD COLUMN wall_color     TEXT    NOT NULL DEFAULT '';
ALTER TABLE pho_exhibition_rooms ADD COLUMN wall_texture   TEXT    NOT NULL DEFAULT 'plaster';
ALTER TABLE pho_exhibition_rooms ADD COLUMN furniture      INTEGER NOT NULL DEFAULT 0;
ALTER TABLE pho_exhibition_rooms ADD COLUMN plants         INTEGER NOT NULL DEFAULT 0;

-- The same nine columns on the exhibition: the settings a NEW room copies.
-- Changing them never touches existing rooms ("Apply to every room" does that).
ALTER TABLE pho_exhibitions ADD COLUMN floor          TEXT    NOT NULL DEFAULT 'wood';
ALTER TABLE pho_exhibitions ADD COLUMN carpet_pattern TEXT    NOT NULL DEFAULT 'plain';
ALTER TABLE pho_exhibitions ADD COLUMN carpet_color   TEXT    NOT NULL DEFAULT 'burgundy';
ALTER TABLE pho_exhibitions ADD COLUMN size           TEXT    NOT NULL DEFAULT 'auto';
ALTER TABLE pho_exhibitions ADD COLUMN wall_mode      TEXT    NOT NULL DEFAULT 'color';
ALTER TABLE pho_exhibitions ADD COLUMN wall_color     TEXT    NOT NULL DEFAULT '';
ALTER TABLE pho_exhibitions ADD COLUMN wall_texture   TEXT    NOT NULL DEFAULT 'plaster';
ALTER TABLE pho_exhibitions ADD COLUMN furniture      INTEGER NOT NULL DEFAULT 0;
ALTER TABLE pho_exhibitions ADD COLUMN plants         INTEGER NOT NULL DEFAULT 0;

-- A frame chosen for one picture, or '' for the automatic mix (picked from its path).
ALTER TABLE pho_exhibition_pictures ADD COLUMN frame_style TEXT NOT NULL DEFAULT '';
