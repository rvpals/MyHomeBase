-- Video Library: catalogued .mp4 files on the NAS, with categories, tags, a thumbnail,
-- up to three screenshots, a recycle bin and prefill templates.
--
-- Modelled on the Document Library (0159, 0163, 0169). The difference: a video is not
-- uploaded. It is dropped into the configured intake folder on the NAS, and filing it
-- MOVES the file into the library folder. The row is the index to that file -- the
-- bytes never enter the database.
--
-- Prefix `vid_`. Plural table names, matching every other module.
-- No DB-level foreign keys, per project convention.

CREATE TABLE vid_videos (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,

  -- The commercial id (`3DVR-344`), upper-cased by the schema. Blank for a home video.
  -- Unique among live videos when not blank -- see the partial index below.
  video_code          TEXT    NOT NULL DEFAULT '',

  title               TEXT    NOT NULL,
  description         TEXT    NOT NULL DEFAULT '',

  -- Read from the mp4 header at filing time; editable. 0 = unknown.
  duration_seconds    INTEGER NOT NULL DEFAULT 0,

  -- 0/1. Just VR or flat -- the player works out a VR file's layout from its name.
  is_vr               INTEGER NOT NULL DEFAULT 0,

  -- The name the file had in the intake folder, verbatim.
  original_file_name  TEXT    NOT NULL,

  -- Where the file sits RELATIVE to the library folder, forward slashes:
  -- `3DVR/3DVR-344.mp4`. Relative so re-pointing the setting at a copy keeps working.
  -- Fixed at filing; an edited code does not move the file.
  relative_path       TEXT    NOT NULL,

  file_size_bytes     INTEGER NOT NULL DEFAULT 0,

  -- `japanese` | `chinese` | `english`, validated by the zod schema.
  language            TEXT    NOT NULL DEFAULT 'japanese',

  -- 0/1: whether captions are available.
  has_captions        INTEGER NOT NULL DEFAULT 0,

  -- The thumbnail: a JPEG shrunk to 640px (tens of KB), kept with the row.
  -- READS OF THE LIST MUST NAME THEIR COLUMNS and omit these bytes -- VIDEO_COLUMNS
  -- in the repository exists for exactly this. A route serves the picture.
  thumbnail_image     BLOB,
  thumbnail_mime_type TEXT,

  -- Who filed it, or NULL once that account is gone. Attribution only.
  created_by          INTEGER,                    -- -> sys_users.id

  created_at          TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at          TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_vid_videos_updated ON vid_videos (updated_at DESC, id DESC);

-- One live video per code, case-insensitively. Blank codes are excluded: any number of
-- home videos may have none.
CREATE UNIQUE INDEX idx_vid_videos_code
  ON vid_videos (video_code COLLATE NOCASE) WHERE video_code <> '';

-- Two rows can never claim one file.
CREATE UNIQUE INDEX idx_vid_videos_relative_path ON vid_videos (relative_path);

CREATE TRIGGER vid_videos_set_updated_at
AFTER UPDATE ON vid_videos
FOR EACH ROW
BEGIN
  UPDATE vid_videos SET updated_at = datetime('now') WHERE id = old.id;
END;

CREATE TABLE vid_video_screenshots (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  video_id      INTEGER NOT NULL,                 -- -> vid_videos.id

  -- Relative to the library folder: `images/vid_17/screenshot-2.jpg`. The JPEG is
  -- shrunk to 1280px before it is written.
  relative_path TEXT    NOT NULL,

  width         INTEGER NOT NULL DEFAULT 0,
  height        INTEGER NOT NULL DEFAULT 0,
  byte_size     INTEGER NOT NULL DEFAULT 0,

  -- The slot, 1-3. At most three per video, enforced in the library.
  sort_order    INTEGER NOT NULL DEFAULT 0,

  created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_vid_video_screenshots_video ON vid_video_screenshots (video_id, sort_order, id);

CREATE TABLE vid_categories (
  name                 TEXT PRIMARY KEY,
  description          TEXT NOT NULL DEFAULT '',
  -- A small icon, served by a route. Reads of the list name their columns and omit it.
  icon_image           BLOB,
  icon_image_mime_type TEXT,
  created_at           TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at           TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX idx_vid_categories_name ON vid_categories (name COLLATE NOCASE);

CREATE TRIGGER vid_categories_set_updated_at
AFTER UPDATE ON vid_categories
FOR EACH ROW
BEGIN
  UPDATE vid_categories SET updated_at = datetime('now') WHERE name = old.name;
END;

CREATE TABLE vid_tags (
  name                 TEXT PRIMARY KEY,
  description          TEXT NOT NULL DEFAULT '',
  icon_image           BLOB,
  icon_image_mime_type TEXT,
  created_at           TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at           TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX idx_vid_tags_name ON vid_tags (name COLLATE NOCASE);

CREATE TRIGGER vid_tags_set_updated_at
AFTER UPDATE ON vid_tags
FOR EACH ROW
BEGIN
  UPDATE vid_tags SET updated_at = datetime('now') WHERE name = old.name;
END;

CREATE TABLE vid_video_categories (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  video_id      INTEGER NOT NULL,                 -- -> vid_videos.id
  category_name TEXT    NOT NULL,                 -- -> vid_categories.name
  created_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX idx_vid_video_categories_unique ON vid_video_categories (video_id, category_name);
CREATE INDEX idx_vid_video_categories_video ON vid_video_categories (video_id);
CREATE INDEX idx_vid_video_categories_name ON vid_video_categories (category_name);

CREATE TABLE vid_video_tags (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  video_id   INTEGER NOT NULL,                    -- -> vid_videos.id
  tag_name   TEXT    NOT NULL,                    -- -> vid_tags.name
  created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX idx_vid_video_tags_unique ON vid_video_tags (video_id, tag_name);
CREATE INDEX idx_vid_video_tags_video ON vid_video_tags (video_id);
CREATE INDEX idx_vid_video_tags_name ON vid_video_tags (tag_name);

-- ---------------------------------------------------------------------------------
-- The recycle bin. A recycled video's FILE STAYS WHERE IT IS: a restore needs nothing
-- moved. Only a purge with "also delete the files" removes the .mp4 and screenshots.
-- ---------------------------------------------------------------------------------

CREATE TABLE vid_recycled_videos (
  id                  INTEGER PRIMARY KEY AUTOINCREMENT,
  video_id            INTEGER NOT NULL,           -- the id it had, and gets back

  video_code          TEXT    NOT NULL DEFAULT '',
  title               TEXT    NOT NULL DEFAULT '',
  description         TEXT    NOT NULL DEFAULT '',
  duration_seconds    INTEGER NOT NULL DEFAULT 0,
  is_vr               INTEGER NOT NULL DEFAULT 0,
  original_file_name  TEXT    NOT NULL DEFAULT '',
  relative_path       TEXT    NOT NULL,
  file_size_bytes     INTEGER NOT NULL DEFAULT 0,
  language            TEXT    NOT NULL DEFAULT 'japanese',
  has_captions        INTEGER NOT NULL DEFAULT 0,
  thumbnail_image     BLOB,
  thumbnail_mime_type TEXT,
  created_by          INTEGER,
  created_at          TEXT    NOT NULL,
  updated_at          TEXT    NOT NULL,

  deleted_at          TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_vid_recycled_videos_deleted ON vid_recycled_videos (deleted_at DESC, id DESC);

CREATE TABLE vid_recycled_video_screenshots (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  recycled_video_id  INTEGER NOT NULL,            -- -> vid_recycled_videos.id
  relative_path      TEXT    NOT NULL,
  width              INTEGER NOT NULL DEFAULT 0,
  height             INTEGER NOT NULL DEFAULT 0,
  byte_size          INTEGER NOT NULL DEFAULT 0,
  sort_order         INTEGER NOT NULL DEFAULT 0,
  created_at         TEXT    NOT NULL
);

CREATE INDEX idx_vid_recycled_video_screenshots_parent
  ON vid_recycled_video_screenshots (recycled_video_id, sort_order, id);

CREATE TABLE vid_recycled_video_categories (
  recycled_video_id INTEGER NOT NULL,
  category_name     TEXT    NOT NULL,
  PRIMARY KEY (recycled_video_id, category_name)
);

CREATE TABLE vid_recycled_video_tags (
  recycled_video_id INTEGER NOT NULL,
  tag_name          TEXT    NOT NULL,
  PRIMARY KEY (recycled_video_id, tag_name)
);

-- ---------------------------------------------------------------------------------
-- Prefill templates: named sets of field values a new video can start from. Same
-- shape as doc_prefill_templates (0169), including `fields_json` -- a JSON list kept
-- deliberately to match that table and reuse its handling. Flagged and accepted.
-- ---------------------------------------------------------------------------------

CREATE TABLE vid_prefill_templates (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT    NOT NULL,
  description TEXT    NOT NULL DEFAULT '',
  is_enabled  INTEGER NOT NULL DEFAULT 1,
  fields_json TEXT    NOT NULL DEFAULT '[]',
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX idx_vid_prefill_templates_name ON vid_prefill_templates (name COLLATE NOCASE);

CREATE TRIGGER vid_prefill_templates_set_updated_at
AFTER UPDATE ON vid_prefill_templates
FOR EACH ROW
BEGIN
  UPDATE vid_prefill_templates SET updated_at = datetime('now') WHERE id = old.id;
END;
