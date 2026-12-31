-- Picture Gallery → Exhibitions: a room's carpet and wall paper may be a picture from
-- the app's texture library (Admin → Configuration → App Texture, the `carpet` and
-- `wall` kinds from 0225), instead of a pattern the walk-through draws itself.
-- See 0226_add_exhibition_library_textures.md.
--
-- NULL = no library picture: the drawn carpet pattern or wall finish from 0224 is
-- used, as before this migration. A pointer, not a foreign key, per project
-- convention and as 0117 and 0225 do: an id left pointing at a deleted picture reads
-- as NULL.

ALTER TABLE pho_exhibition_rooms ADD COLUMN carpet_texture_id INTEGER;  -- -> sys_dashboard_textures.id
ALTER TABLE pho_exhibition_rooms ADD COLUMN wall_texture_id   INTEGER;  -- -> sys_dashboard_textures.id

-- The same two on the exhibition: the defaults a new room copies.
ALTER TABLE pho_exhibitions ADD COLUMN carpet_texture_id INTEGER;       -- -> sys_dashboard_textures.id
ALTER TABLE pho_exhibitions ADD COLUMN wall_texture_id   INTEGER;       -- -> sys_dashboard_textures.id
