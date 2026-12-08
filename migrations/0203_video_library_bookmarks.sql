-- Bookmarks: a moment in a video, with an optional note. Shared by the household
-- (Min, 2026-12-07), any number per video.
--
-- The part is held by its file id (vid_video_files.id), as in vid_watch_positions, so
-- reordering parts can't move a bookmark; removing a part deletes its bookmarks (the
-- library does it, as it deletes the part's file). No foreign keys, as in the rest of
-- this module: a permanent delete removes a video's bookmarks itself
-- (forgetVideoInCollections). A recycled video's bookmarks stay, hidden by the join on
-- the live videos, and come back on restore.
CREATE TABLE vid_bookmarks (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  video_id         INTEGER NOT NULL,                 -- -> vid_videos.id
  file_id          INTEGER NOT NULL,                 -- -> vid_video_files.id, the part
  position_seconds REAL    NOT NULL,                 -- within that part
  -- Blank, never NULL, so no reader handles two kinds of "no note".
  note             TEXT    NOT NULL DEFAULT '',
  created_by       INTEGER,                          -- -> sys_users.id; NULL from the CLI
  created_at       TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at       TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- A video's bookmarks in time order: the Edit tab, the Tree panel, a permanent delete.
CREATE INDEX idx_vid_bookmarks_video ON vid_bookmarks (video_id, file_id, position_seconds);

-- The bin keeps each part's id from now on, so a restore gives it back. Until now a
-- restore numbered the parts afresh, which would have lost every bookmark (and every
-- watch position, migration 0201) of a binned video, both of which name the part by id.
-- NULL for parts binned before this migration: those are numbered afresh, as before.
ALTER TABLE vid_recycled_video_files ADD COLUMN file_id INTEGER;
