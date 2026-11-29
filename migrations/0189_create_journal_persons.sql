-- My Journal: persons -- the people an entry is about, and the links between them.
--
-- The want: tags have been standing in for people ("Liang", "Mom"), but a tag is a
-- bare word. A person has a proper name, a birthday, a note, and a face, and the
-- same person is often tagged under several spellings over the years. A person row
-- holds all of that once; jrn_entry_persons links it to as many entries as it
-- appears in, and an entry to as many people as it involves.
--
-- WHY PERSONS ARE NOT PART OF THE ENTRY AGGREGATE. Categories, tags and locations
-- are child rows the entry repository rewrites on every save and moves into the
-- recycle bin with the entry. Person links are not: they are written by their own
-- use-case (setEntryPersons) and survive the entry being recycled, the same way
-- clip links (migration 0155) do. That is safe because jrn_entries is
-- AUTOINCREMENT -- a recycled entry's id is never handed to another entry, and
-- restoreRecycledEntries puts it back at that same id. The rare fresh-id fallback
-- re-points the links; deleting forever (or emptying the bin) removes them.
--
-- No DB-level foreign keys, per project convention. Deleting a person deletes its
-- links in the same transaction (in the repository).

CREATE TABLE jrn_persons (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  first_name         TEXT    NOT NULL DEFAULT '',
  last_name          TEXT    NOT NULL DEFAULT '',

  -- What every screen shows. Never blank: the use-case fills "First Last" when the
  -- writer leaves it empty, so a reader never sees a nameless chip.
  display_name       TEXT    NOT NULL,

  -- YYYY-MM-DD, or '' for "not known". '' rather than NULL so there is one kind of
  -- nothing, the same choice jrn_entries.entry_time makes.
  date_of_birth      TEXT    NOT NULL DEFAULT '',
  description        TEXT    NOT NULL DEFAULT '',

  -- The headshot, as bytes with its type, served by /api/journal/persons/[id]/photo
  -- -- never a base64 data URL in a column (the lesson migration 0079 recorded).
  -- Both NULL together for "no photo".
  headshot_image     BLOB,
  headshot_mime_type TEXT,

  created_at         TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at         TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- One person per display name, NOCASE. The display name is what the pickers list
-- and what a metadata backup matches on, so two people both shown as "Min" would be
-- indistinguishable in both places.
CREATE UNIQUE INDEX idx_jrn_persons_display_name
  ON jrn_persons (display_name COLLATE NOCASE);

CREATE TRIGGER jrn_persons_set_updated_at
AFTER UPDATE ON jrn_persons
FOR EACH ROW
BEGIN
  UPDATE jrn_persons SET updated_at = datetime('now') WHERE id = old.id;
END;

-- Entry <-> person pairings (many-to-many). Same shape as jrn_entry_tags.
CREATE TABLE jrn_entry_persons (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  entry_id   INTEGER NOT NULL,                 -- -> jrn_entries.id
  person_id  INTEGER NOT NULL,                 -- -> jrn_persons.id
  created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Makes linking idempotent: INSERT OR IGNORE turns a repeat "Map now" into a no-op.
-- Leads with entry_id, so it also serves "the people on this entry".
CREATE UNIQUE INDEX idx_jrn_entry_persons_unique
  ON jrn_entry_persons (entry_id, person_id);

-- "The entries this person is on" -- the linked-entry counts and the mapping
-- preview's "already linked" check.
CREATE INDEX idx_jrn_entry_persons_person_id
  ON jrn_entry_persons (person_id);
