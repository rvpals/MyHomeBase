-- Where each reader stopped in each video, so Play can offer to resume.
--
-- One row per reader per video. The part is held by its file id (vid_video_files.id),
-- not by its place, so reordering parts in Edit can't point a saved spot at the wrong
-- part; a removed part simply leaves a spot that no screen shows. No foreign keys, as
-- in the rest of this module: a permanent delete removes the rows itself
-- (forgetVideoInCollections), and recycling keeps them for a restore.
CREATE TABLE vid_watch_positions (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id          INTEGER NOT NULL,                 -- -> sys_users.id
  video_id         INTEGER NOT NULL,                 -- -> vid_videos.id
  file_id          INTEGER NOT NULL,                 -- -> vid_video_files.id, the part
  position_seconds REAL    NOT NULL,                 -- within that part
  -- The part's length as the player measured it; 0 when it never said.
  duration_seconds REAL    NOT NULL DEFAULT 0,
  created_at       TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at       TEXT    NOT NULL DEFAULT (datetime('now')),
  UNIQUE (user_id, video_id)
);
