-- Video Library: one video, several files ("parts").
--
-- Most VR releases ship as 3-4 .mp4 files, so the file moves off `vid_videos` into its
-- own table, one row per part. Every existing video becomes a one-part video: its file
-- is copied across as part 1, with the video's length as that part's length.
--
-- `vid_videos` and `vid_recycled_videos` are then rebuilt without the three file
-- columns (relative_path, original_file_name, file_size_bytes) — copy-rename-drop, not
-- ALTER TABLE DROP COLUMN, per coding-guide.md. `duration_seconds` STAYS on the video: it
-- is the length a reader sees and may edit, prefilled with the parts' total when filed
-- (Min's call, 2026-12-05 — a stored value derived from the parts, flagged and accepted).
--
-- The runner wraps this file in one transaction and backs the database up first.
-- No DB-level foreign keys, per project convention.

-- ---------------------------------------------------------------------------------
-- 1. The parts tables, filled from the columns about to go.
-- ---------------------------------------------------------------------------------

CREATE TABLE vid_video_files (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  video_id           INTEGER NOT NULL,            -- -> vid_videos.id

  -- 1, 2, 3… — the play order. Not unique-indexed: a reorder rewrites several rows, and
  -- a unique index would trip on the swap half-way through. The library keeps them 1..n.
  part_number        INTEGER NOT NULL DEFAULT 1,

  -- Relative to the library folder: `3DVR/3DVR-344-part2.mp4`.
  relative_path      TEXT    NOT NULL,
  -- The name the file had in the intake folder, verbatim.
  original_file_name TEXT    NOT NULL DEFAULT '',
  file_size_bytes    INTEGER NOT NULL DEFAULT 0,
  -- This part's length from its mp4 header; 0 = unknown.
  duration_seconds   INTEGER NOT NULL DEFAULT 0,

  created_at         TEXT    NOT NULL DEFAULT (datetime('now'))
);

INSERT INTO vid_video_files
  (video_id, part_number, relative_path, original_file_name, file_size_bytes, duration_seconds, created_at)
SELECT id, 1, relative_path, original_file_name, file_size_bytes, duration_seconds, created_at
  FROM vid_videos;

CREATE INDEX idx_vid_video_files_video ON vid_video_files (video_id, part_number, id);
-- Two rows can never claim one file.
CREATE UNIQUE INDEX idx_vid_video_files_relative_path ON vid_video_files (relative_path);

CREATE TABLE vid_recycled_video_files (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  recycled_video_id  INTEGER NOT NULL,            -- -> vid_recycled_videos.id
  part_number        INTEGER NOT NULL DEFAULT 1,
  relative_path      TEXT    NOT NULL,
  original_file_name TEXT    NOT NULL DEFAULT '',
  file_size_bytes    INTEGER NOT NULL DEFAULT 0,
  duration_seconds   INTEGER NOT NULL DEFAULT 0,
  created_at         TEXT    NOT NULL
);

INSERT INTO vid_recycled_video_files
  (recycled_video_id, part_number, relative_path, original_file_name, file_size_bytes, duration_seconds, created_at)
SELECT id, 1, relative_path, original_file_name, file_size_bytes, duration_seconds, created_at
  FROM vid_recycled_videos;

CREATE INDEX idx_vid_recycled_video_files_parent
  ON vid_recycled_video_files (recycled_video_id, part_number, id);

-- ---------------------------------------------------------------------------------
-- 2. vid_videos without its file columns.
-- ---------------------------------------------------------------------------------

CREATE TABLE vid_videos_new (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  video_code          TEXT    NOT NULL DEFAULT '',
  title               TEXT    NOT NULL,
  description         TEXT    NOT NULL DEFAULT '',
  duration_seconds    INTEGER NOT NULL DEFAULT 0,
  is_vr               INTEGER NOT NULL DEFAULT 0,
  language            TEXT    NOT NULL DEFAULT 'japanese',
  has_captions        INTEGER NOT NULL DEFAULT 0,
  thumbnail_image     BLOB,
  thumbnail_mime_type TEXT,
  created_by          INTEGER,                    -- -> sys_users.id
  created_at          TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at          TEXT    NOT NULL DEFAULT (datetime('now'))
);

INSERT INTO vid_videos_new
  (id, video_code, title, description, duration_seconds, is_vr, language, has_captions,
   thumbnail_image, thumbnail_mime_type, created_by, created_at, updated_at)
SELECT
   id, video_code, title, description, duration_seconds, is_vr, language, has_captions,
   thumbnail_image, thumbnail_mime_type, created_by, created_at, updated_at
FROM vid_videos;

ALTER TABLE vid_videos RENAME TO vid_videos_old;
ALTER TABLE vid_videos_new RENAME TO vid_videos;
DROP TABLE vid_videos_old;

CREATE INDEX idx_vid_videos_updated ON vid_videos (updated_at DESC, id DESC);
CREATE UNIQUE INDEX idx_vid_videos_code
  ON vid_videos (video_code COLLATE NOCASE) WHERE video_code <> '';

CREATE TRIGGER vid_videos_set_updated_at
AFTER UPDATE ON vid_videos
FOR EACH ROW
BEGIN
  UPDATE vid_videos SET updated_at = datetime('now') WHERE id = old.id;
END;

-- ---------------------------------------------------------------------------------
-- 3. vid_recycled_videos without its file columns.
-- ---------------------------------------------------------------------------------

CREATE TABLE vid_recycled_videos_new (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  video_id            INTEGER NOT NULL,           -- the id it had, and gets back
  video_code          TEXT    NOT NULL DEFAULT '',
  title               TEXT    NOT NULL DEFAULT '',
  description         TEXT    NOT NULL DEFAULT '',
  duration_seconds    INTEGER NOT NULL DEFAULT 0,
  is_vr               INTEGER NOT NULL DEFAULT 0,
  language            TEXT    NOT NULL DEFAULT 'japanese',
  has_captions        INTEGER NOT NULL DEFAULT 0,
  thumbnail_image     BLOB,
  thumbnail_mime_type TEXT,
  created_by          INTEGER,
  created_at          TEXT    NOT NULL,
  updated_at          TEXT    NOT NULL,
  deleted_at          TEXT    NOT NULL DEFAULT (datetime('now'))
);

INSERT INTO vid_recycled_videos_new
  (id, video_id, video_code, title, description, duration_seconds, is_vr, language, has_captions,
   thumbnail_image, thumbnail_mime_type, created_by, created_at, updated_at, deleted_at)
SELECT
   id, video_id, video_code, title, description, duration_seconds, is_vr, language, has_captions,
   thumbnail_image, thumbnail_mime_type, created_by, created_at, updated_at, deleted_at
FROM vid_recycled_videos;

ALTER TABLE vid_recycled_videos RENAME TO vid_recycled_videos_old;
ALTER TABLE vid_recycled_videos_new RENAME TO vid_recycled_videos;
DROP TABLE vid_recycled_videos_old;

CREATE INDEX idx_vid_recycled_videos_deleted ON vid_recycled_videos (deleted_at DESC, id DESC);
