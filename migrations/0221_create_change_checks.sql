-- Administration → About → Change history: tick each logged change once it has been
-- seen working after a deploy (Min, 2026-12-29).
--
-- CHANGE_HISTORY.md carries no ids, so an item is keyed by a fingerprint of its release
-- heading and its own first line (src/lib/change-history/checklist.ts). Rewording a
-- shipped item drops its tick; that was accepted.
--
-- One shared list, not per user. A row means "ticked"; unticking deletes the row.

CREATE TABLE sys_change_checks (
  -- changeItemKey(): 14 hex digits.
  item_key   TEXT    PRIMARY KEY,
  -- No REFERENCES clause, per project convention (see migration 0074's log).
  checked_by INTEGER,                              -- -> sys_users.id; null from the CLI
  checked_at TEXT    NOT NULL DEFAULT (datetime('now'))
);
