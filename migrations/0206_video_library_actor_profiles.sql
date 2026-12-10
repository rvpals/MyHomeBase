-- An actor's profile (Min, 2026-12-09): a description and a headshot, edited on Meta
-- Data's Actors card. The video <-> actor pairing stays in `vid_video_actors` (0205);
-- this table only adds what is said ABOUT an actor.
--
-- A profile is optional. The Actors card lists every name on a video plus every
-- profile, so an actor can be added before any video names them, and one whose videos
-- all drop them keeps their photo. Deleting a profile does NOT take the name off any
-- video (Min's call): the actor is still listed while a video names them.
--
-- The headshot is a shrunk JPEG in the row, served by
-- /api/video-library/actors/[name]/headshot; list queries never read the BLOB.
-- No DB-level foreign keys, per project convention.

CREATE TABLE vid_actors (
  name               TEXT NOT NULL PRIMARY KEY COLLATE NOCASE,
  description        TEXT NOT NULL DEFAULT '',
  headshot_image     BLOB,                      -- NULL with its type for "no photo"
  headshot_mime_type TEXT,
  created_at         TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at         TEXT NOT NULL DEFAULT (datetime('now'))
);
