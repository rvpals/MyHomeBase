-- Actors on a video (Min, 2026-12-08): several names per video, in the order typed (the
-- lead first). A free list -- there is no master `vid_actors` table: the names are what
-- videos carry, and the editor's autocomplete offers the distinct names already used.
--
-- The bin gets the same pairing so a recycled video keeps its actors through a restore.
-- No DB-level foreign keys, per project convention: the repository deletes the rows.

CREATE TABLE vid_video_actors (
  video_id    INTEGER NOT NULL,                   -- -> vid_videos.id
  actor_name  TEXT    NOT NULL COLLATE NOCASE,    -- "Aoi Sora" and "aoi sora" are one actor
  sort_order  INTEGER NOT NULL DEFAULT 0,         -- 0 = listed first
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (video_id, actor_name)
);

CREATE INDEX idx_vid_video_actors_name ON vid_video_actors (actor_name);

CREATE TABLE vid_recycled_video_actors (
  recycled_video_id INTEGER NOT NULL,             -- -> vid_recycled_videos.id
  actor_name        TEXT    NOT NULL COLLATE NOCASE,
  sort_order        INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (recycled_video_id, actor_name)
);

-- ---------------------------------------------------------------------------------
-- One-off backfill (Min, 2026-12-08): a video filed from a metadata folder has its
-- .nfo actors in the description as one line, `Actor = A, B, C`. Copy those names into
-- the new table, keeping their order. The description is left as it is.
--
-- `lines` splits each description on newlines (a CR is trimmed); `names` splits the
-- `Actor = ` line on commas. A name ending in `…` was cut short by the description's
-- length cap and is skipped rather than stored half-written. Names over 100 characters
-- (the schema's cap) are skipped too.
-- ---------------------------------------------------------------------------------

INSERT OR IGNORE INTO vid_video_actors (video_id, actor_name, sort_order)
WITH RECURSIVE
  lines (video_id, line, rest) AS (
    SELECT id, NULL, description || char(10) FROM vid_videos WHERE description LIKE '%Actor =%'
    UNION ALL
    SELECT video_id,
           trim(substr(rest, 1, instr(rest, char(10)) - 1), ' ' || char(13) || char(9)),
           substr(rest, instr(rest, char(10)) + 1)
      FROM lines WHERE rest <> ''
  ),
  actor_lists (video_id, list) AS (
    SELECT video_id, trim(substr(line, instr(line, '=') + 1))
      FROM lines WHERE line LIKE 'Actor =%'
  ),
  names (video_id, name, rest, position) AS (
    SELECT video_id, NULL, list || ',', -1 FROM actor_lists
    UNION ALL
    SELECT video_id,
           trim(substr(rest, 1, instr(rest, ',') - 1)),
           substr(rest, instr(rest, ',') + 1),
           position + 1
      FROM names WHERE rest <> ''
  )
SELECT video_id, name, position FROM names
 WHERE name IS NOT NULL AND name <> '' AND length(name) <= 100 AND name NOT LIKE '%…';

INSERT OR IGNORE INTO vid_recycled_video_actors (recycled_video_id, actor_name, sort_order)
WITH RECURSIVE
  lines (recycled_video_id, line, rest) AS (
    SELECT id, NULL, description || char(10) FROM vid_recycled_videos WHERE description LIKE '%Actor =%'
    UNION ALL
    SELECT recycled_video_id,
           trim(substr(rest, 1, instr(rest, char(10)) - 1), ' ' || char(13) || char(9)),
           substr(rest, instr(rest, char(10)) + 1)
      FROM lines WHERE rest <> ''
  ),
  actor_lists (recycled_video_id, list) AS (
    SELECT recycled_video_id, trim(substr(line, instr(line, '=') + 1))
      FROM lines WHERE line LIKE 'Actor =%'
  ),
  names (recycled_video_id, name, rest, position) AS (
    SELECT recycled_video_id, NULL, list || ',', -1 FROM actor_lists
    UNION ALL
    SELECT recycled_video_id,
           trim(substr(rest, 1, instr(rest, ',') - 1)),
           substr(rest, instr(rest, ',') + 1),
           position + 1
      FROM names WHERE rest <> ''
  )
SELECT recycled_video_id, name, position FROM names
 WHERE name IS NOT NULL AND name <> '' AND length(name) <= 100 AND name NOT LIKE '%…';
