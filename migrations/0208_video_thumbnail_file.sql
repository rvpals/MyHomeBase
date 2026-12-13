-- A video's thumbnail becomes a file beside the video (Min, 2026-12-13): `<Video ID>.jpg`
-- in its first part's folder, next to its `<Video ID>-01.jpg` screenshots — or
-- `<entry id>.jpg` for a video with no ID. Still the 640px JPEG it always was.
--
-- `thumbnail_relative_path` is that file, relative to the library folder like every
-- other stored path. NULL = no thumbnail file. The bin table gets it too, so a binned
-- video's thumbnail path survives a restore (`MOVED_COLUMNS` copies it both ways).
--
-- The old `thumbnail_image` / `thumbnail_mime_type` BLOB columns stay for now: a video
-- whose thumbnail has not been written out yet still shows it from there. Saving a new
-- thumbnail, and the `video-library relocate-thumbnails` command, write the file and
-- clear the BLOB. Dropping the columns is a later migration, once that has run.

ALTER TABLE vid_videos ADD COLUMN thumbnail_relative_path TEXT;
ALTER TABLE vid_recycled_videos ADD COLUMN thumbnail_relative_path TEXT;
