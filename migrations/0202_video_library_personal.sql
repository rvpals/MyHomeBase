-- A personal rating (1-5 stars) and a personal note on each video: one shared value per
-- video for the household (Min, 2026-12-07), edited on the Edit screen's Personal tab.
--
-- 0 is "not rated", so the column never needs NULL. The bin gets the same two columns,
-- so a recycled video keeps them through a restore: the repository copies the live
-- row's columns to the bin and back (MOVED_COLUMNS), and both tables must carry them.
ALTER TABLE vid_videos ADD COLUMN personal_rating INTEGER NOT NULL DEFAULT 0
  CHECK (personal_rating BETWEEN 0 AND 5);
ALTER TABLE vid_videos ADD COLUMN personal_note TEXT NOT NULL DEFAULT '';

ALTER TABLE vid_recycled_videos ADD COLUMN personal_rating INTEGER NOT NULL DEFAULT 0
  CHECK (personal_rating BETWEEN 0 AND 5);
ALTER TABLE vid_recycled_videos ADD COLUMN personal_note TEXT NOT NULL DEFAULT '';
