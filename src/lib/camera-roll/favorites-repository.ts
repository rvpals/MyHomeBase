import type Database from "better-sqlite3";
import type { CameraRollFavoriteRepository } from "./ports";
import type { CameraRollFavorite } from "./types";

interface FavoriteRow {
  id: number;
  path: string;
  created_by: number | null;
  created_at: string;
}

function toFavorite(row: FavoriteRow): CameraRollFavorite {
  return {
    id: row.id,
    path: row.path,
    createdBy: row.created_by ?? undefined,
    createdAt: row.created_at,
  };
}

const COLUMNS = "id, path, created_by, created_at";

/** `tol_camera_roll_favorites` (migration 0191). Not scoped by user — see the migration. */
export class SqliteCameraRollFavoriteRepository implements CameraRollFavoriteRepository {
  constructor(private readonly db: Database.Database) {}

  list(): CameraRollFavorite[] {
    const rows = this.db
      .prepare(`SELECT ${COLUMNS} FROM tol_camera_roll_favorites ORDER BY path COLLATE NOCASE, id`)
      .all() as FavoriteRow[];
    return rows.map(toFavorite);
  }

  add(path: string, createdBy?: number): CameraRollFavorite {
    this.db
      .prepare(`INSERT OR IGNORE INTO tol_camera_roll_favorites (path, created_by) VALUES (?, ?)`)
      .run(path, createdBy ?? null);
    const row = this.db
      .prepare(`SELECT ${COLUMNS} FROM tol_camera_roll_favorites WHERE path = ?`)
      .get(path) as FavoriteRow;
    return toFavorite(row);
  }

  remove(id: number): boolean {
    return this.db.prepare(`DELETE FROM tol_camera_roll_favorites WHERE id = ?`).run(id).changes > 0;
  }
}
