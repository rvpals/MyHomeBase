-- My Journal: the New Entry form's unsaved draft, kept on the server per user.
--
-- The draft used to live only in the writer's browser (localStorage, 2026-12-18), so a
-- page started on the phone was invisible on the laptop and cleared site data lost it.
-- It now lives here too, and entering any Journal screen while one exists asks the
-- writer to continue it or remove it (Min, 2026-12-28).
--
-- One row per user: the latest write wins, two tabs and two devices included. The
-- browser copy stays as the instant safety net for a closed tab; whichever copy is
-- newer wins when the form or the prompt opens.
--
-- Plain text, even for an entry about to be saved encrypted (Min accepted, 2026-12-28).

CREATE TABLE jrn_drafts (
  -- No REFERENCES clause, per project convention (see migration 0074's log).
  user_id    INTEGER PRIMARY KEY,                -- -> sys_users.id
  -- The JournalDraft as JSON, checked by src/lib/journal/draft.ts on the way in and
  -- on the way out. A row of another version is ignored, never migrated.
  draft_json TEXT    NOT NULL,
  -- The writer's clock when the draft was stamped (ISO), copied out of draft_json so
  -- the prompt can say "last edited on …" without parsing the whole draft.
  saved_at   TEXT    NOT NULL,
  created_at TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TRIGGER jrn_drafts_set_updated_at
AFTER UPDATE ON jrn_drafts
FOR EACH ROW
BEGIN
  UPDATE jrn_drafts SET updated_at = datetime('now') WHERE user_id = old.user_id;
END;
