-- Facts the application records about itself, one row per key.
--
-- Not settings. A setting is a choice somebody makes (sys_app_settings,
-- sys_module_settings) and can be edited or reset to defaults. A state row is a
-- fact the code writes -- "the newest calendar event imported is 2026-11-30" --
-- and must survive both. So this table has no seed defaults, no reset, and is
-- only ever written one key at a time. See coding-guide.md -> Settings vs state.
CREATE TABLE sys_app_state (
  state_key   TEXT PRIMARY KEY,                       -- namespaced, e.g. journal.ics.last_event_date
  state_value TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TRIGGER app_state_set_updated_at
AFTER UPDATE ON sys_app_state
FOR EACH ROW
BEGIN
  UPDATE sys_app_state SET updated_at = datetime('now') WHERE state_key = old.state_key;
END;

-- Backfill the calendar import's mark from what is already imported, so the first
-- import after this migration already knows where the last one stopped. Writes no
-- row at all when nothing has been imported from a calendar yet.
INSERT INTO sys_app_state (state_key, state_value)
SELECT 'journal.ics.last_event_date', latest
FROM (
  SELECT MAX(entry_date) AS latest
  FROM jrn_entries
  WHERE source = 'ics' AND entry_date <> ''
)
WHERE latest IS NOT NULL;
