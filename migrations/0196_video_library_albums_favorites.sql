-- Video Library: albums and an overall favourites list — Picture Gallery's albums
-- (0087) and favourites (0073), for videos.
--
-- SHARED BY THE HOUSEHOLD, like Picture Gallery's (Min, 2026-12-05): no user_id.
--
-- Both point at video ENTRIES (vid_videos.id), not files: a video in three parts is in
-- an album once and plays all three. A RECYCLED video keeps its rows here — every read
-- joins vid_videos, so it is hidden while binned and comes back on restore (a restore
-- reuses the same id). A permanent delete removes its rows.
--
-- No DB-level foreign keys, per project convention.

CREATE TABLE vid_albums (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  -- What the reader called it. Unique ignoring case — see the index.
  name        TEXT    NOT NULL,
  description TEXT    NOT NULL DEFAULT '',
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX idx_vid_albums_name ON vid_albums (name COLLATE NOCASE);

CREATE TRIGGER vid_albums_set_updated_at
AFTER UPDATE ON vid_albums
FOR EACH ROW
BEGIN
  UPDATE vid_albums SET updated_at = datetime('now') WHERE id = old.id;
END;

CREATE TABLE vid_album_videos (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  album_id   INTEGER NOT NULL,                    -- -> vid_albums.id
  video_id   INTEGER NOT NULL,                    -- -> vid_videos.id
  -- The album's own order — the point of an album as against a filter. Kept contiguous
  -- from 0 by the library after every write.
  sort_order INTEGER NOT NULL DEFAULT 0,
  added_at   TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- A video is in an album at most once.
CREATE UNIQUE INDEX idx_vid_album_videos_unique ON vid_album_videos (album_id, video_id);
CREATE INDEX idx_vid_album_videos_order ON vid_album_videos (album_id, sort_order);
-- "Which albums is this video in" — the Add to album dialog, and a permanent delete.
CREATE INDEX idx_vid_album_videos_video ON vid_album_videos (video_id);

-- One row per starred video. The video IS the favourite, so its id is the primary key
-- (no surrogate id), as sys_fav_photo keys on the path: starring is an INSERT/DELETE
-- against a known key, and "favourited twice" cannot happen.
CREATE TABLE vid_favorite_videos (
  video_id   INTEGER PRIMARY KEY,                 -- -> vid_videos.id
  -- Why it was kept. Blank, never NULL, so no reader handles two kinds of "no note".
  note       TEXT    NOT NULL DEFAULT '',
  created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- The list is newest first: the one just starred is the one being looked at.
CREATE INDEX idx_vid_favorite_videos_created ON vid_favorite_videos (created_at DESC);
