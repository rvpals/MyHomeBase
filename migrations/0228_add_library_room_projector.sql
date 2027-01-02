-- Video Library → Library View: "A movie projector" for each room. See
-- 0228_add_library_room_projector.md.
--
-- Off by default, so no room changes until someone switches it on. 0/1, as
-- show_furniture and show_plants are.

ALTER TABLE vid_library_rooms ADD COLUMN show_projector INTEGER NOT NULL DEFAULT 0;
