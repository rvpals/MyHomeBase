-- Named, reusable filters for the Video Library's Library Entries screen (Min,
-- 2026-12-10). This is Journal's `jrn_saved_filters` (migrations 0043 and 0152) for
-- videos: a reader builds conditions in the Filtering card, names the set, and picks it
-- from a dropdown later.
--
-- The columns are Journal's, plus what 0152 added there: a free-text category to group
-- by (no catalog table, for the reasons that migration gives) and a description in the
-- reader's own words. Both are `NOT NULL DEFAULT ''`, so blank is the only kind of
-- nothing.
--
-- `filter_json` holds the condition tree, an allowed exception to the no-JSON rule on
-- the same grounds 0043 gives: a variable-shape tree (one level of AND/OR groups, each
-- with N conditions of different field types) that is replaced whole on every save and
-- never queried by SQL. The library reads it back forgivingly (`parseStoredVideoFilter`):
-- an unreadable row is an empty filter, not a crash.
--
-- The name is unique case-insensitively, like `vid_prefill_templates`, and the use-case
-- checks for a clash first so the reader gets a sentence rather than a constraint error.
-- Shared by the household: no owner column, matching Journal's filters and the templates.
-- No DB-level foreign keys, per project convention: nothing references this table.

CREATE TABLE vid_saved_filters (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  name          TEXT    NOT NULL,
  category_name TEXT    NOT NULL DEFAULT '',
  description   TEXT    NOT NULL DEFAULT '',
  filter_json   TEXT    NOT NULL,
  created_at    TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX idx_vid_saved_filters_name ON vid_saved_filters (name COLLATE NOCASE);

-- The list's order: by category, then name, both ignoring case.
CREATE INDEX idx_vid_saved_filters_category ON vid_saved_filters (category_name COLLATE NOCASE, name);

CREATE TRIGGER vid_saved_filters_set_updated_at
AFTER UPDATE ON vid_saved_filters
FOR EACH ROW
BEGIN
  UPDATE vid_saved_filters SET updated_at = datetime('now') WHERE id = old.id;
END;
