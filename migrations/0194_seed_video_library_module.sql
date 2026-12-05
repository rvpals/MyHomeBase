-- Registers the Video Library module. Mirrored in DEFAULT_MODULES
-- (src/lib/modules/defaults.ts), which admin "Reset to Default" restores from.
INSERT INTO sys_modules (slug, short_name, long_name, description, sequence, is_visible, icon)
VALUES (
  'video-library',
  'Video Library',
  'My Video Library',
  'Catalogue the videos on the NAS: file new ones from the intake folder, then browse and play.',
  15,
  1,
  'video'
);
