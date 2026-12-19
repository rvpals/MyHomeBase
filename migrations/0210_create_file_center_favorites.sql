-- File Center: the household's favorite folders.
--
-- `tol_` because File Center is a section of the Tools module, like the Camera Roll
-- Sorter whose favorites (0191) this mirrors.
--
-- SHARED. There is no `user_id`: one list, visible to and removable by everyone granted
-- Tools. Min's call (2026-12-18), the same as the Camera Roll favorites.
--
-- `path` is RELATIVE to the admin's `tools_file_center_root`, canonical (forward slashes,
-- no leading or trailing slash, `""` for the root), exactly as the screen passes paths
-- around. Each one is checked to be a real folder inside the root when it is saved
-- (`saveFavorites`). A folder later moved or deleted stays listed; opening it is refused
-- with a reason and it can be removed.
--
-- No DB-level foreign keys, per project convention.
CREATE TABLE tol_file_center_favorites (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,

  -- The folder, relative to the File Center root.
  path        TEXT    NOT NULL,

  -- What the folder is for. Optional, so blank rather than NULL (coding-guide).
  description TEXT    NOT NULL DEFAULT '',

  -- Who saved it, or NULL once that account is gone. Attribution only -- nothing
  -- filters on it.
  created_by  INTEGER,                             -- -> sys_users.id

  created_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- One row per folder: saving it again updates the description (or leaves it, when the
-- new one is blank) instead of adding a second row.
CREATE UNIQUE INDEX idx_tol_file_center_favorites_path
  ON tol_file_center_favorites (path);
