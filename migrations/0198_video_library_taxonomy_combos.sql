-- Video Library: taxonomy combos and their groups -- My Journal's 0177 + 0197, for videos.
--
-- A combo is a named set of categories AND tags. Picking one in the video editor (on
-- File a video and on Edit alike) REPLACES both lists -- unlike a prefill template
-- (0193), which fills only blanks. A group is an optional, iconned bucket of combos;
-- the picker opens on the groups first.
--
-- Copied rather than shared with the Journal's tables (Min, 2026-12-06): the two
-- modules' taxonomies are separate lists, so a shared table would need a module column
-- and every read would filter on it.
--
-- WHY THE NAMES ARE JSON AND NOT CHILD ROWS: the reasoning in 0177 -- a combo is read
-- and written whole every time -- and it matches vid_prefill_templates.fields_json.
-- The consequence is the same too: nothing here is a foreign key, so DELETING a
-- category or tag must also strip it from every combo, in the same transaction
-- (`deleteCategory` / `deleteTag` in src/lib/video-library/repository.ts) -- otherwise
-- applying the combo and saving the video would quietly re-create it, because saving a
-- video registers any name it carries (Min, 2026-12-06). The Video Library has no
-- rename or merge, so delete is the only write that has to follow.
--
-- An EMPTY array is a real value: applying a combo whose tags are [] clears the tags.
--
-- No DB-level foreign keys, per project convention. Deleting a group moves its combos
-- to Ungrouped (group_id = NULL) in the same transaction.

CREATE TABLE vid_taxonomy_combo_groups (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  name                 TEXT    NOT NULL,
  description          TEXT    NOT NULL DEFAULT '',
  -- Served by /api/video-library/combo-groups/<id>/icon and never read by a list query.
  icon_image           BLOB,
  icon_image_mime_type TEXT,
  created_at           TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at           TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX idx_vid_taxonomy_combo_groups_name
  ON vid_taxonomy_combo_groups (name COLLATE NOCASE);

-- Also fires on an icon change, which is what busts the icon URL's ?v= cache key.
CREATE TRIGGER vid_taxonomy_combo_groups_set_updated_at
AFTER UPDATE ON vid_taxonomy_combo_groups
FOR EACH ROW
BEGIN
  UPDATE vid_taxonomy_combo_groups SET updated_at = datetime('now') WHERE id = old.id;
END;

CREATE TABLE vid_taxonomy_combos (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  name            TEXT    NOT NULL,
  description     TEXT    NOT NULL DEFAULT '',
  -- JSON arrays of names, in chip order, e.g. ["Drama","Beach"]. '[]' for none.
  categories_json TEXT    NOT NULL DEFAULT '[]',
  tags_json       TEXT    NOT NULL DEFAULT '[]',
  -- NULL = Ungrouped.
  group_id        INTEGER,                        -- -> vid_taxonomy_combo_groups.id
  created_at      TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX idx_vid_taxonomy_combos_name ON vid_taxonomy_combos (name COLLATE NOCASE);
CREATE INDEX idx_vid_taxonomy_combos_group_id ON vid_taxonomy_combos (group_id);

CREATE TRIGGER vid_taxonomy_combos_set_updated_at
AFTER UPDATE ON vid_taxonomy_combos
FOR EACH ROW
BEGIN
  UPDATE vid_taxonomy_combos SET updated_at = datetime('now') WHERE id = old.id;
END;
