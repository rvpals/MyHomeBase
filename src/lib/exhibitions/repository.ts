import type Database from "better-sqlite3";
import type { ExhibitionRepository } from "./ports";
import { SHARING_MODES } from "./types";
import type {
  CarpetColor,
  CarpetPattern,
  Exhibition,
  ExhibitionRoom,
  ExhibitionSharing,
  SharingMode,
  ExhibitionSummary,
  FloorKind,
  FrameStyleName,
  RoomPicture,
  RoomSettings,
  RoomSize,
  Wall,
  WallMode,
  WallTexture,
} from "./types";

/** The nine settings columns, shared by rooms and (as defaults) exhibitions. */
interface SettingsColumns {
  floor: string;
  carpet_pattern: string;
  carpet_color: string;
  size: string;
  wall_mode: string;
  wall_color: string;
  wall_texture: string;
  furniture: number;
  plants: number;
  carpet_texture_id: number | null;
  wall_texture_id: number | null;
}

// The values were validated by `roomSettingsPatchSchema` before they were written.
function toSettings(row: SettingsColumns): RoomSettings {
  return {
    floor: row.floor as FloorKind,
    carpetPattern: row.carpet_pattern as CarpetPattern,
    carpetColor: row.carpet_color as CarpetColor | "",
    size: row.size as RoomSize,
    wallMode: row.wall_mode as WallMode,
    wallColor: row.wall_color,
    wallTexture: row.wall_texture as WallTexture,
    furniture: row.furniture === 1,
    plants: row.plants === 1,
    carpetTextureId: row.carpet_texture_id,
    wallTextureId: row.wall_texture_id,
  };
}

const SETTINGS_ASSIGNMENTS =
  "floor = ?, carpet_pattern = ?, carpet_color = ?, size = ?, wall_mode = ?, wall_color = ?, wall_texture = ?, furniture = ?, plants = ?, carpet_texture_id = ?, wall_texture_id = ?";

function settingsParams(settings: RoomSettings): (string | number | null)[] {
  return [
    settings.floor,
    settings.carpetPattern,
    settings.carpetColor,
    settings.size,
    settings.wallMode,
    settings.wallColor,
    settings.wallTexture,
    settings.furniture ? 1 : 0,
    settings.plants ? 1 : 0,
    settings.carpetTextureId,
    settings.wallTextureId,
  ];
}

// The only file in this module that knows SQL. Tables: `pho_exhibitions`,
// `pho_exhibition_rooms`, `pho_exhibition_pictures` (migrations/0223). There are no
// foreign keys, per project convention, so deletes remove children explicitly.

interface ExhibitionRow extends SettingsColumns {
  id: number;
  name: string;
  description: string;
  share_mode: string;
  share_token: string | null;
  share_password: string;
  created_at: string;
  updated_at: string;
}

interface SummaryRow extends ExhibitionRow {
  room_count: number;
  picture_count: number;
  cover_path: string | null;
}

interface RoomRow extends SettingsColumns {
  id: number;
  exhibition_id: number;
  name: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

interface PictureRow {
  id: number;
  room_id: number;
  relative_path: string;
  sort_order: number;
  note: string;
  pin_wall: string;
  pin_slot: number;
  frame_style: string;
  added_at: string;
}

function toExhibition(row: ExhibitionRow): Exhibition {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    defaults: toSettings(row),
    sharing: {
      // Validated by `sharingModeSchema` before it was written; anything else reads as
      // private, so a garbled row never opens an exhibition to the internet.
      mode: (SHARING_MODES as readonly string[]).includes(row.share_mode) ? (row.share_mode as SharingMode) : "private",
      token: row.share_token,
      password: row.share_password,
    },
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toRoom(row: RoomRow): ExhibitionRoom {
  return {
    id: row.id,
    exhibitionId: row.exhibition_id,
    name: row.name,
    sortOrder: row.sort_order,
    settings: toSettings(row),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function toPicture(row: PictureRow): RoomPicture {
  return {
    id: row.id,
    roomId: row.room_id,
    relativePath: row.relative_path,
    sortOrder: row.sort_order,
    note: row.note,
    // The CHECK constraint limits the column to these five values.
    pinWall: row.pin_wall as Wall | "",
    pinSlot: row.pin_slot,
    // Validated by `frameStyleSchema` before it was written.
    frameStyle: row.frame_style as FrameStyleName | "",
    addedAt: row.added_at,
  };
}

export class SqliteExhibitionRepository implements ExhibitionRepository {
  constructor(private db: Database.Database) {}

  listSummaries(): ExhibitionSummary[] {
    // The cover is the first picture of the first room, in the same order the
    // walk-through hangs them, so the tile shows what a visitor sees first.
    const rows = this.db
      .prepare(
        `SELECT e.*,
                (SELECT COUNT(*) FROM pho_exhibition_rooms r WHERE r.exhibition_id = e.id) AS room_count,
                (SELECT COUNT(*) FROM pho_exhibition_pictures p
                   JOIN pho_exhibition_rooms r ON r.id = p.room_id
                  WHERE r.exhibition_id = e.id) AS picture_count,
                (SELECT p.relative_path FROM pho_exhibition_pictures p
                   JOIN pho_exhibition_rooms r ON r.id = p.room_id
                  WHERE r.exhibition_id = e.id
                  ORDER BY r.sort_order, r.id, p.sort_order, p.id
                  LIMIT 1) AS cover_path
           FROM pho_exhibitions e
          ORDER BY e.created_at DESC, e.id DESC`,
      )
      .all() as SummaryRow[];
    return rows.map((row) => ({
      ...toExhibition(row),
      roomCount: row.room_count,
      pictureCount: row.picture_count,
      coverPath: row.cover_path ?? undefined,
    }));
  }

  get(id: number): Exhibition | undefined {
    const row = this.db.prepare("SELECT * FROM pho_exhibitions WHERE id = ?").get(id) as
      | ExhibitionRow
      | undefined;
    return row === undefined ? undefined : toExhibition(row);
  }

  getByShareToken(token: string): Exhibition | undefined {
    const row = this.db.prepare("SELECT * FROM pho_exhibitions WHERE share_token = ?").get(token) as
      | ExhibitionRow
      | undefined;
    return row === undefined ? undefined : toExhibition(row);
  }

  setSharing(id: number, sharing: ExhibitionSharing): void {
    this.db
      .prepare(
        "UPDATE pho_exhibitions SET share_mode = ?, share_token = ?, share_password = ?, updated_at = datetime('now') WHERE id = ?",
      )
      .run(sharing.mode, sharing.token, sharing.password, id);
  }

  nameExists(name: string, exceptId?: number): boolean {
    const row =
      exceptId === undefined
        ? this.db.prepare("SELECT 1 FROM pho_exhibitions WHERE name = ? COLLATE NOCASE").get(name)
        : this.db
            .prepare("SELECT 1 FROM pho_exhibitions WHERE name = ? COLLATE NOCASE AND id <> ?")
            .get(name, exceptId);
    return row !== undefined;
  }

  create(name: string, description: string): Exhibition {
    const row = this.db
      .prepare(
        `INSERT INTO pho_exhibitions (name, description, created_at, updated_at)
         VALUES (?, ?, datetime('now'), datetime('now'))
         RETURNING *`,
      )
      .get(name, description) as ExhibitionRow;
    return toExhibition(row);
  }

  update(id: number, name: string, description: string): void {
    this.db
      .prepare(
        "UPDATE pho_exhibitions SET name = ?, description = ?, updated_at = datetime('now') WHERE id = ?",
      )
      .run(name, description, id);
  }

  remove(id: number): void {
    const run = this.db.transaction((exhibitionId: number) => {
      this.db
        .prepare(
          `DELETE FROM pho_exhibition_pictures
            WHERE room_id IN (SELECT id FROM pho_exhibition_rooms WHERE exhibition_id = ?)`,
        )
        .run(exhibitionId);
      this.db.prepare("DELETE FROM pho_exhibition_rooms WHERE exhibition_id = ?").run(exhibitionId);
      this.db.prepare("DELETE FROM pho_exhibitions WHERE id = ?").run(exhibitionId);
    });
    run(id);
  }

  listRooms(exhibitionId: number): ExhibitionRoom[] {
    const rows = this.db
      .prepare(
        "SELECT * FROM pho_exhibition_rooms WHERE exhibition_id = ? ORDER BY sort_order, id",
      )
      .all(exhibitionId) as RoomRow[];
    return rows.map(toRoom);
  }

  getRoom(roomId: number): ExhibitionRoom | undefined {
    const row = this.db.prepare("SELECT * FROM pho_exhibition_rooms WHERE id = ?").get(roomId) as
      | RoomRow
      | undefined;
    return row === undefined ? undefined : toRoom(row);
  }

  roomNameExists(exhibitionId: number, name: string, exceptRoomId?: number): boolean {
    const row =
      exceptRoomId === undefined
        ? this.db
            .prepare(
              "SELECT 1 FROM pho_exhibition_rooms WHERE exhibition_id = ? AND name = ? COLLATE NOCASE",
            )
            .get(exhibitionId, name)
        : this.db
            .prepare(
              "SELECT 1 FROM pho_exhibition_rooms WHERE exhibition_id = ? AND name = ? COLLATE NOCASE AND id <> ?",
            )
            .get(exhibitionId, name, exceptRoomId);
    return row !== undefined;
  }

  createRoom(exhibitionId: number, name: string, settings: RoomSettings): ExhibitionRoom {
    const row = this.db
      .prepare(
        `INSERT INTO pho_exhibition_rooms
           (exhibition_id, name, sort_order,
            floor, carpet_pattern, carpet_color, size, wall_mode, wall_color, wall_texture, furniture, plants,
            carpet_texture_id, wall_texture_id,
            created_at, updated_at)
         VALUES (?, ?,
                 (SELECT COALESCE(MAX(sort_order) + 1, 0) FROM pho_exhibition_rooms WHERE exhibition_id = ?),
                 ?, ?, ?, ?, ?, ?, ?, ?, ?,
                 ?, ?,
                 datetime('now'), datetime('now'))
         RETURNING *`,
      )
      .get(exhibitionId, name, exhibitionId, ...settingsParams(settings)) as RoomRow;
    this.touchExhibition(exhibitionId);
    return toRoom(row);
  }

  setRoomSettings(roomId: number, settings: RoomSettings): void {
    this.db
      .prepare(`UPDATE pho_exhibition_rooms SET ${SETTINGS_ASSIGNMENTS}, updated_at = datetime('now') WHERE id = ?`)
      .run(...settingsParams(settings), roomId);
    this.touchRoomExhibition(roomId);
  }

  setDefaults(exhibitionId: number, settings: RoomSettings): void {
    this.db
      .prepare(`UPDATE pho_exhibitions SET ${SETTINGS_ASSIGNMENTS}, updated_at = datetime('now') WHERE id = ?`)
      .run(...settingsParams(settings), exhibitionId);
  }

  applyDefaultsToRooms(exhibitionId: number): number {
    const exhibition = this.get(exhibitionId);
    if (exhibition === undefined) return 0;
    const result = this.db
      .prepare(
        `UPDATE pho_exhibition_rooms SET ${SETTINGS_ASSIGNMENTS}, updated_at = datetime('now') WHERE exhibition_id = ?`,
      )
      .run(...settingsParams(exhibition.defaults), exhibitionId);
    this.touchExhibition(exhibitionId);
    return result.changes;
  }

  setFrameStyle(pictureId: number, frameStyle: FrameStyleName | ""): void {
    this.db
      .prepare("UPDATE pho_exhibition_pictures SET frame_style = ? WHERE id = ?")
      .run(frameStyle, pictureId);
    this.touchPictureExhibition(pictureId);
  }

  renameRoom(roomId: number, name: string): void {
    this.db
      .prepare("UPDATE pho_exhibition_rooms SET name = ?, updated_at = datetime('now') WHERE id = ?")
      .run(name, roomId);
    this.touchRoomExhibition(roomId);
  }

  removeRoom(roomId: number): void {
    // Touched first: once the room row is gone there is no way back to its exhibition.
    this.touchRoomExhibition(roomId);
    const run = this.db.transaction((id: number) => {
      this.db.prepare("DELETE FROM pho_exhibition_pictures WHERE room_id = ?").run(id);
      this.db.prepare("DELETE FROM pho_exhibition_rooms WHERE id = ?").run(id);
    });
    run(roomId);
  }

  setRoomOrder(exhibitionId: number, roomIds: number[]): void {
    const update = this.db.prepare(
      "UPDATE pho_exhibition_rooms SET sort_order = ? WHERE exhibition_id = ? AND id = ?",
    );
    const run = this.db.transaction((ids: number[]) => {
      ids.forEach((id, index) => update.run(index, exhibitionId, id));
    });
    run(roomIds);
    this.touchExhibition(exhibitionId);
  }

  listPictures(roomId: number): RoomPicture[] {
    const rows = this.db
      .prepare("SELECT * FROM pho_exhibition_pictures WHERE room_id = ? ORDER BY sort_order, id")
      .all(roomId) as PictureRow[];
    return rows.map(toPicture);
  }

  getPicture(pictureId: number): RoomPicture | undefined {
    const row = this.db
      .prepare("SELECT * FROM pho_exhibition_pictures WHERE id = ?")
      .get(pictureId) as PictureRow | undefined;
    return row === undefined ? undefined : toPicture(row);
  }

  addPictures(roomId: number, relativePaths: string[]): number {
    const nextOrder = (
      this.db
        .prepare(
          "SELECT COALESCE(MAX(sort_order) + 1, 0) AS next FROM pho_exhibition_pictures WHERE room_id = ?",
        )
        .get(roomId) as { next: number }
    ).next;
    const insert = this.db.prepare(
      `INSERT INTO pho_exhibition_pictures (room_id, relative_path, sort_order, added_at)
       VALUES (?, ?, ?, datetime('now'))
       ON CONFLICT(room_id, relative_path) DO NOTHING`,
    );
    // One transaction for the batch, and a skipped duplicate consumes no position.
    const run = this.db.transaction((paths: string[]) => {
      let added = 0;
      for (const relativePath of paths) {
        if (insert.run(roomId, relativePath, nextOrder + added).changes > 0) added += 1;
      }
      return added;
    });
    const added = run(relativePaths);
    if (added > 0) this.touchRoomExhibition(roomId);
    return added;
  }

  removePictures(roomId: number, pictureIds: number[]): number {
    if (pictureIds.length === 0) return 0;
    const placeholders = pictureIds.map(() => "?").join(", ");
    const result = this.db
      .prepare(`DELETE FROM pho_exhibition_pictures WHERE room_id = ? AND id IN (${placeholders})`)
      .run(roomId, ...pictureIds);
    if (result.changes > 0) this.touchRoomExhibition(roomId);
    return result.changes;
  }

  setPictureOrder(roomId: number, pictureIds: number[]): void {
    const update = this.db.prepare(
      "UPDATE pho_exhibition_pictures SET sort_order = ? WHERE room_id = ? AND id = ?",
    );
    const run = this.db.transaction((ids: number[]) => {
      ids.forEach((id, index) => update.run(index, roomId, id));
    });
    run(pictureIds);
    this.touchRoomExhibition(roomId);
  }

  setNote(pictureId: number, note: string): void {
    this.db.prepare("UPDATE pho_exhibition_pictures SET note = ? WHERE id = ?").run(note, pictureId);
    this.touchPictureExhibition(pictureId);
  }

  setPins(pins: { pictureId: number; wall: Wall | ""; slot: number }[]): void {
    if (pins.length === 0) return;
    const update = this.db.prepare(
      "UPDATE pho_exhibition_pictures SET pin_wall = ?, pin_slot = ? WHERE id = ?",
    );
    const run = this.db.transaction((rows: typeof pins) => {
      for (const pin of rows) update.run(pin.wall, pin.wall === "" ? 0 : pin.slot, pin.pictureId);
    });
    run(pins);
    this.touchPictureExhibition(pins[0].pictureId);
  }

  /** A change to a room or a picture is a change to the exhibition it belongs to. */
  private touchExhibition(exhibitionId: number): void {
    this.db
      .prepare("UPDATE pho_exhibitions SET updated_at = datetime('now') WHERE id = ?")
      .run(exhibitionId);
  }

  private touchRoomExhibition(roomId: number): void {
    this.db
      .prepare(
        `UPDATE pho_exhibitions SET updated_at = datetime('now')
          WHERE id = (SELECT exhibition_id FROM pho_exhibition_rooms WHERE id = ?)`,
      )
      .run(roomId);
  }

  private touchPictureExhibition(pictureId: number): void {
    this.db
      .prepare(
        `UPDATE pho_exhibitions SET updated_at = datetime('now')
          WHERE id = (SELECT r.exhibition_id FROM pho_exhibition_rooms r
                        JOIN pho_exhibition_pictures p ON p.room_id = r.id
                       WHERE p.id = ?)`,
      )
      .run(pictureId);
  }
}
