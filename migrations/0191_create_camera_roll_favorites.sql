-- Camera Roll Sorter: the household's saved folders.
--
-- `tol_` because the sorter is a section of the Tools module, alongside the TODO Lists
-- and the two file browsers -- the same reasoning 0123 gives.
--
-- SHARED, LIKE THE TODO LISTS. There is no `user_id`: one list, offered in both the
-- source and the target pickers, visible to and removable by everyone granted Tools.
-- Min's call (2026-12-02) -- the NAS's camera-roll and photo folders are the
-- household's, so a favorite saved by one person is useful to the next.
--
-- Every saved path is confined to the admin's `tools_camera_roll_root` when it is
-- saved (`addFavorite`). A path that later falls outside a CHANGED root stays listed,
-- and a run started from it is refused with a reason rather than quietly dropped.
--
-- No DB-level foreign keys, per project convention.
CREATE TABLE tol_camera_roll_favorites (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,

  -- The absolute folder path, as the server resolved it.
  path       TEXT    NOT NULL,

  -- Who saved it, or NULL once that account is gone. Attribution only -- nothing
  -- filters on it.
  created_by INTEGER,                             -- -> sys_users.id

  created_at TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- One row per folder, so saving the same path twice is a no-op (`INSERT OR IGNORE`).
CREATE UNIQUE INDEX idx_tol_camera_roll_favorites_path
  ON tol_camera_roll_favorites (path);
