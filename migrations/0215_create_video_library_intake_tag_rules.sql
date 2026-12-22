-- Video Library → Meta Data → Intake Tag parsing (Min, 2026-12-22). Rules that rewrite
-- the tags intake parses out of a metadata folder's .nfo (its `<genre>`s) before they
-- prefill the File a video form: `AAA` becomes `BBB`, or `BBB` + `CCC`, or, with "Do
-- not add" (`skip`), nothing at all. The library applies them (`intake-tag-rules.ts`).
--
-- One rule per input tag, unique case-insensitively, matching how the library looks a
-- tag up. The targets are a child table, not a JSON column, per the no-JSON rule:
-- ordered by `sort_order`, so the form lists them as the reader picked them. A skipped
-- rule holds no targets; the use-case clears them on save.
--
-- Targets are free text, not ids into `vid_tags`: a target that is not yet a tag is
-- created when the video is saved, as every intake tag already is, and renaming or
-- deleting a tag on the Categories & Tags tab does not touch these rules.
--
-- Shared by the household: no owner column, like the prefill templates and saved
-- filters. No DB-level foreign keys, per project convention: the repository deletes a
-- rule's targets with the rule, in one transaction.

CREATE TABLE vid_intake_tag_rules (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  input_tag  TEXT    NOT NULL,
  skip       INTEGER NOT NULL DEFAULT 0 CHECK (skip IN (0, 1)),
  created_at TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE UNIQUE INDEX idx_vid_intake_tag_rules_input ON vid_intake_tag_rules (input_tag COLLATE NOCASE);

CREATE TRIGGER vid_intake_tag_rules_set_updated_at
AFTER UPDATE ON vid_intake_tag_rules
FOR EACH ROW
BEGIN
  UPDATE vid_intake_tag_rules SET updated_at = datetime('now') WHERE id = old.id;
END;

CREATE TABLE vid_intake_tag_rule_targets (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  rule_id    INTEGER NOT NULL,
  tag_name   TEXT    NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX idx_vid_intake_tag_rule_targets_rule ON vid_intake_tag_rule_targets (rule_id, sort_order);
