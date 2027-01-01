-- Video Library → Library View: the drawn carpets and wall finishes Exhibitions has
-- (0224), for each of Library View's rooms. See 0227_add_library_room_dressing.md.
--
-- Every default reproduces the rooms as they were (a plain carpet in the theme's
-- colour, plaster walls), so no room changes until someone chooses. A texture-library
-- picture (0225's carpet_texture_id / wall_texture_id), when chosen, still replaces
-- what is drawn here.
--
-- Option values are checked in `src/lib/room-dressing/schema.ts`, not here, as 0224
-- does: the lists will grow, and a CHECK would need a table rebuild each time. Blank,
-- never NULL, per coding-guide.md.

-- The drawn carpet's pattern: plain, stripes, diamond, bordered, medallion, herringbone.
ALTER TABLE vid_library_rooms ADD COLUMN carpet_pattern TEXT NOT NULL DEFAULT 'plain';
-- The drawn carpet's colour: burgundy, navy, sage, charcoal, sand, or '' for the theme's.
ALTER TABLE vid_library_rooms ADD COLUMN carpet_color   TEXT NOT NULL DEFAULT '';
-- The drawn wall finish: plaster, damask, stripes, panelling, brick, concrete, linen.
ALTER TABLE vid_library_rooms ADD COLUMN wall_texture   TEXT NOT NULL DEFAULT 'plaster';
