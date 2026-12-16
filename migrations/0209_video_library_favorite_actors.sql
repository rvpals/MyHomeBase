-- A favourite performer (Min, 2026-12-15): the heart on Meta Data's Performers card and
-- on the Performers cover flow. One shared set for the household, like vid_favorite_videos.
--
-- Its own table, not a column on vid_actors: most performers have no profile row (they
-- are only a name on a video), and hearting one must not quietly create a profile.
-- So Delete profile leaves the heart alone, and Rename moves it (a merge keeps it when
-- either side had one). No DB-level foreign keys, per project convention.

CREATE TABLE vid_favorite_actors (
  name       TEXT NOT NULL PRIMARY KEY COLLATE NOCASE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
