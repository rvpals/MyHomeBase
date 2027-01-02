import type Database from "better-sqlite3";
import type { CarpetColor, CarpetPattern, WallTexture } from "@/lib/room-dressing";
import type { LibraryRoomSize } from "./library-floor-plan";
import type {
  LibraryFloor,
  LibraryRoomSettings,
  LibraryRoomSettingsByKind,
  LibraryRoomSettingsRepository,
} from "./library-room-settings";
import type { LibraryRoomKind } from "./library-view";

// `vid_library_rooms` (migrations 0225, 0227, 0228): one row per Library View room.

interface RoomRow {
  room_kind: LibraryRoomKind;
  size: LibraryRoomSize;
  floor: LibraryFloor;
  carpet_pattern: CarpetPattern;
  /** A named colour, or '' for the theme's. */
  carpet_color: CarpetColor | "";
  carpet_texture_id: number | null;
  wall_color: string;
  wall_texture: WallTexture;
  wall_texture_id: number | null;
  show_furniture: number;
  show_plants: number;
  show_projector: number;
}

export class SqliteLibraryRoomSettingsRepository implements LibraryRoomSettingsRepository {
  constructor(private db: Database.Database) {}

  listRooms(): Partial<LibraryRoomSettingsByKind> {
    const rows = this.db
      .prepare(
        `SELECT room_kind, size, floor, carpet_pattern, carpet_color, carpet_texture_id, wall_color, wall_texture,
                wall_texture_id, show_furniture, show_plants, show_projector
           FROM vid_library_rooms`,
      )
      .all() as RoomRow[];
    const byKind: Partial<LibraryRoomSettingsByKind> = {};
    for (const row of rows) {
      byKind[row.room_kind] = {
        size: row.size,
        floor: row.floor,
        carpetPattern: row.carpet_pattern,
        carpetColor: row.carpet_color === "" ? undefined : row.carpet_color,
        carpetTextureId: row.carpet_texture_id ?? undefined,
        wallColor: row.wall_color === "" ? undefined : row.wall_color,
        wallTexture: row.wall_texture,
        wallTextureId: row.wall_texture_id ?? undefined,
        showFurniture: row.show_furniture === 1,
        showPlants: row.show_plants === 1,
        showProjector: row.show_projector === 1,
      };
    }
    return byKind;
  }

  saveRoom(kind: LibraryRoomKind, settings: LibraryRoomSettings): void {
    this.db
      .prepare(
        `INSERT INTO vid_library_rooms
                (room_kind, size, floor, carpet_pattern, carpet_color, carpet_texture_id, wall_color,
                 wall_texture, wall_texture_id, show_furniture, show_plants, show_projector, updated_at)
         VALUES (@kind, @size, @floor, @carpetPattern, @carpetColor, @carpetTextureId, @wallColor,
                 @wallTexture, @wallTextureId, @showFurniture, @showPlants, @showProjector, datetime('now'))
         ON CONFLICT(room_kind) DO UPDATE SET
                size = excluded.size,
                floor = excluded.floor,
                carpet_pattern = excluded.carpet_pattern,
                carpet_color = excluded.carpet_color,
                carpet_texture_id = excluded.carpet_texture_id,
                wall_color = excluded.wall_color,
                wall_texture = excluded.wall_texture,
                wall_texture_id = excluded.wall_texture_id,
                show_furniture = excluded.show_furniture,
                show_plants = excluded.show_plants,
                show_projector = excluded.show_projector,
                updated_at = excluded.updated_at`,
      )
      .run({
        kind,
        size: settings.size,
        floor: settings.floor,
        carpetPattern: settings.carpetPattern,
        carpetColor: settings.carpetColor ?? "",
        carpetTextureId: settings.carpetTextureId ?? null,
        wallColor: settings.wallColor ?? "",
        wallTexture: settings.wallTexture,
        wallTextureId: settings.wallTextureId ?? null,
        showFurniture: settings.showFurniture ? 1 : 0,
        showPlants: settings.showPlants ? 1 : 0,
        showProjector: settings.showProjector ? 1 : 0,
      });
  }

  clearRoom(kind: LibraryRoomKind): void {
    this.db.prepare(`DELETE FROM vid_library_rooms WHERE room_kind = ?`).run(kind);
  }
}
