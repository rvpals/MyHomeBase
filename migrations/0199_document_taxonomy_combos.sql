-- Document Library: taxonomy combos and their groups -- the Video Library's 0198 (itself
-- My Journal's 0177 + 0197), for documents.
--
-- A combo is a named set of categories AND tags. Picking one in the document editor (on
-- File a document and on Edit alike) REPLACES both lists -- unlike a prefill template
-- (0169), which fills only blanks. A group is an optional, iconned bucket of combos;
-- the picker opens on the groups first. Not offered in the bulk-edit dialog (Min,
-- 2026-12-06).
--
-- Copied rather than shared with the other modules' tables (Min, 2026-12-06): each
-- module's taxonomy is its own list.
--
-- WHY THE NAMES ARE JSON AND NOT CHILD ROWS: as 0177 -- a combo is read and written whole
-- -- and as doc_prefill_templates.fields_json (0169). Nothing here is a foreign key, so
-- DELETING a category or tag also strips it from every combo, in the same transaction
-- (`deleteCategory` / `deleteTag` in src/lib/documents/repository.ts) -- otherwise
-- applying the combo and saving a document would quietly re-create it (Min, 2026-12-06).
-- The Document Library has no rename or merge, so delete is the only write to follow.
--
-- An EMPTY array is a real value: applying a combo whose tags are [] clears the tags.
--
-- No DB-level foreign keys, per project convention. Deleting a group moves its combos to
-- Ungrouped (group_id = NULL) in the same transaction.

CREATE TABLE doc_taxonomy_combo_groups (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  name                 TEXT    NOT NULL,
  description          TEXT    NOT NULL DEFAULT '',
  -- Served by /api/documents/combo-groups/<id>/icon and never read by a list query.
  icon_image           BLOB,
  icon_image_mime_type TEXT,
  created_at           TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at           TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX idx_doc_taxonomy_combo_groups_name
  ON doc_taxonomy_combo_groups (name COLLATE NOCASE);

-- Also fires on an icon change, which is what busts the icon URL's ?v= cache key.
CREATE TRIGGER doc_taxonomy_combo_groups_set_updated_at
AFTER UPDATE ON doc_taxonomy_combo_groups
FOR EACH ROW
BEGIN
  UPDATE doc_taxonomy_combo_groups SET updated_at = datetime('now') WHERE id = old.id;
END;

CREATE TABLE doc_taxonomy_combos (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  name            TEXT    NOT NULL,
  description     TEXT    NOT NULL DEFAULT '',
  -- JSON arrays of names, in chip order, e.g. ["Tax","2026"]. '[]' for none.
  categories_json TEXT    NOT NULL DEFAULT '[]',
  tags_json       TEXT    NOT NULL DEFAULT '[]',
  -- NULL = Ungrouped.
  group_id        INTEGER,                        -- -> doc_taxonomy_combo_groups.id
  created_at      TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at      TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX idx_doc_taxonomy_combos_name ON doc_taxonomy_combos (name COLLATE NOCASE);
CREATE INDEX idx_doc_taxonomy_combos_group_id ON doc_taxonomy_combos (group_id);

CREATE TRIGGER doc_taxonomy_combos_set_updated_at
AFTER UPDATE ON doc_taxonomy_combos
FOR EACH ROW
BEGIN
  UPDATE doc_taxonomy_combos SET updated_at = datetime('now') WHERE id = old.id;
END;
