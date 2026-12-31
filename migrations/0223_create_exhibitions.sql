-- Picture Gallery → Exhibitions: walk-through 3D galleries of the household's photos.
-- See 0223_create_exhibitions.md for the reasoning.
--
-- `pho_` because Exhibitions is a section of Picture Gallery (coding-guide.md's prefix
-- table). Like an album, an exhibition stores PATHS into the photo archive, never
-- bytes or copies: deleting one never touches a file.
--
-- SHARED. No `user_id`: one set of exhibitions for everyone granted Picture Gallery,
-- the same call as Albums and Favorite photos.
--
-- No DB-level foreign keys, per project convention. The repository deletes a room's
-- pictures and an exhibition's rooms explicitly, in one transaction.

CREATE TABLE pho_exhibitions (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  name        TEXT    NOT NULL,
  -- Optional, so blank rather than NULL (coding-guide).
  description TEXT    NOT NULL DEFAULT '',
  created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at  TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Case-insensitive, like album names: two exhibitions a reader can't tell apart in a
-- list are two they will open the wrong one of.
CREATE UNIQUE INDEX idx_pho_exhibitions_name ON pho_exhibitions (name COLLATE NOCASE);

-- One room of an exhibition. Rooms are joined in a line, in `sort_order`: room 0 has
-- only an exit door, the last room only an entrance, every other room both.
CREATE TABLE pho_exhibition_rooms (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  exhibition_id INTEGER NOT NULL,                  -- -> pho_exhibitions.id
  -- Shown above the room's entrance and in the walk-through's room label.
  name          TEXT    NOT NULL,
  sort_order    INTEGER NOT NULL,
  created_at    TEXT    NOT NULL DEFAULT (datetime('now')),
  updated_at    TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- Room names are unique within their exhibition, not across exhibitions: every
-- exhibition can have a "Room 1".
CREATE UNIQUE INDEX idx_pho_exhibition_rooms_name
  ON pho_exhibition_rooms (exhibition_id, name COLLATE NOCASE);
CREATE INDEX idx_pho_exhibition_rooms_order
  ON pho_exhibition_rooms (exhibition_id, sort_order);

-- One photograph hung in one room.
CREATE TABLE pho_exhibition_pictures (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  room_id       INTEGER NOT NULL,                  -- -> pho_exhibition_rooms.id
  -- Path from the photo root, as an album stores it.
  relative_path TEXT    NOT NULL,
  -- The room's own order, which is the order auto-layout hangs pictures in.
  sort_order    INTEGER NOT NULL,
  -- The curation note shown in the viewer's Note panel. It belongs to the picture's
  -- place in THIS room, so the same photo can tell a different story elsewhere.
  note          TEXT    NOT NULL DEFAULT '',
  -- A pin: '' = not pinned (auto-layout places it), else the wall it is pinned to
  -- (n/e/s/w) and the position on that wall, counted from the left as seen from
  -- inside the room. A pin whose position no longer exists (the room shrank) is
  -- ignored by the layout, not deleted, so it comes back if the room grows again.
  pin_wall      TEXT    NOT NULL DEFAULT '' CHECK (pin_wall IN ('', 'n', 'e', 's', 'w')),
  pin_slot      INTEGER NOT NULL DEFAULT 0,
  added_at      TEXT    NOT NULL DEFAULT (datetime('now'))
);

-- A photograph hangs at most once in a given room. No date column in it
-- (coding-guide.md, "Never put a DATE column in a unique index").
CREATE UNIQUE INDEX idx_pho_exhibition_pictures_unique
  ON pho_exhibition_pictures (room_id, relative_path);
CREATE INDEX idx_pho_exhibition_pictures_order
  ON pho_exhibition_pictures (room_id, sort_order);
