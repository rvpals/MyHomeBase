-- Picture Gallery → Picture Browser: the household's favorite folders.
--
-- `pho_` because Picture Browser is a section of Picture Gallery (coding-guide.md's
-- prefix table). The columns mirror `tol_file_center_favorites` (0210) exactly: the
-- screen is a clone of File Center's and the same repository class reads both tables.
--
-- SHARED. There is no `user_id`: one list, visible to and removable by everyone granted
-- Picture Gallery -- the same call as File Center's favorites and the Favorite photos.
--
-- `path` is RELATIVE to the photo archive (the Journal module's `photo_root`, else
-- `MYHOMEBASE_PHOTO_ROOT`), canonical (forward slashes, no leading or trailing slash,
-- `""` for the archive's top). Each one is checked to be a real folder inside the
-- archive when it is saved. A folder later moved or deleted stays listed; opening it is
-- refused with a reason and it can be removed.
--
-- No DB-level foreign keys, per project convention.
CREATE TABLE pho_picture_browser_favorites (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,

  -- The folder, relative to the photo archive.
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
CREATE UNIQUE INDEX idx_pho_picture_browser_favorites_path
  ON pho_picture_browser_favorites (path);
