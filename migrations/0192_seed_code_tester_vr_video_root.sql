-- Administration -> Code Tester -> VR Video's folder: the one place on the server it may
-- browse and stream .mp4 files from (read-only; nothing outside it is reachable).
--
-- An app setting rather than a module setting: the Code Tester belongs to
-- Administration, which is no module, so there is no module row to hang it off --
-- the same reasoning as the system log's switches in 0168.
--
-- It replaces the MYHOMEBASE_VR_VIDEO_ROOT environment variable the card first shipped
-- with, deliberately with no fallback to it: an env var can only be corrected by editing
-- the server's .env and restarting, and the photo archive moved off one for that reason.
--
-- BLANK = OFF. A fresh install must not guess a folder: with none set the card says so
-- and points here. Edited at Administration -> Configuration -> Application, whose Save
-- refuses a folder the server can't open.
--
-- Strictly this seed is optional -- `setValue` upserts -- but it carries the description,
-- the only record inside the database of what the key means. Mirrored in
-- src/lib/settings/defaults.ts (DEFAULT_APP_SETTINGS); keep both in sync.

INSERT INTO sys_app_settings (key, value, description) VALUES
  ('code_tester_vr_video_root', '',
   'The folder Administration → Code Tester → VR Video may browse and stream .mp4 files from (read-only; nothing outside it is reachable). Blank switches the card off.')
ON CONFLICT(key) DO NOTHING;
