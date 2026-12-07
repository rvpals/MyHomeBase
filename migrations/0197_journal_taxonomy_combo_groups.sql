-- My Journal: groups for the taxonomy combos (0177).
--
-- The want: once a journal holds a few dozen combos the picker is a long flat
-- list. A group ("Medical", "Sport") gathers related combos under one name and an
-- icon, and the picker opens on the groups first: pick a group, then a combo.
--
-- A group is optional. A combo with no group (every combo that existed before this
-- migration) lists under "Ungrouped" -- nothing has to be reassigned for the
-- picker to keep working, and with no groups at all the picker skips the group
-- step entirely.
--
-- One group per combo, so a plain `group_id` column on the combo rather than a
-- link table (Min, 2026-12-06).
--
-- No DB-level foreign key, per project convention. Deleting a group moves its
-- combos to Ungrouped (sets `group_id` to NULL) in the same transaction --
-- `deleteTaxonomyComboGroup` in src/lib/journal/repository.ts. Nothing else
-- references a group.
--
-- The icon follows 0176's shape exactly: a BLOB plus its own `_mime_type`, NULL
-- for "no icon", served by /api/journal/combo-groups/<id>/icon and never read by
-- a list query -- `TAXONOMY_COMBO_GROUP_COLUMNS` omits `icon_image`.
--
-- Ordered by name, like every other list in this module; no sort_order column.

CREATE TABLE jrn_taxonomy_combo_groups (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  name                 TEXT    NOT NULL,
  description          TEXT    NOT NULL DEFAULT '',
  icon_image           BLOB,
  icon_image_mime_type TEXT,
  created_at           TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at           TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- One group per name, NOCASE -- the same rule as idx_jrn_taxonomy_combos_name.
CREATE UNIQUE INDEX idx_jrn_taxonomy_combo_groups_name
  ON jrn_taxonomy_combo_groups (name COLLATE NOCASE);

-- Also fires on an icon change, which is what busts the icon URL's ?v= cache key.
CREATE TRIGGER jrn_taxonomy_combo_groups_set_updated_at
AFTER UPDATE ON jrn_taxonomy_combo_groups
FOR EACH ROW
BEGIN
  UPDATE jrn_taxonomy_combo_groups SET updated_at = datetime('now') WHERE id = old.id;
END;

-- NULL = Ungrouped.
ALTER TABLE jrn_taxonomy_combos ADD COLUMN group_id INTEGER;

CREATE INDEX idx_jrn_taxonomy_combos_group_id ON jrn_taxonomy_combos (group_id);
