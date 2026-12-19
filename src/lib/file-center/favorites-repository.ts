import type Database from "better-sqlite3";
import type { FileCenterFavoriteRepository } from "./ports";
import type { FileCenterFavorite } from "./types";

interface FavoriteRow {
  id: number;
  path: string;
  description: string;
  created_by: number | null;
  created_at: string;
}

function toFavorite(row: FavoriteRow): FileCenterFavorite {
  return {
    id: row.id,
    path: row.path,
    description: row.description,
    createdBy: row.created_by ?? undefined,
    createdAt: row.created_at,
  };
}

const COLUMNS = "id, path, description, created_by, created_at";

/** `tol_file_center_favorites` (migration 0210). Not scoped by user — see the migration. */
export class SqliteFileCenterFavoriteRepository implements FileCenterFavoriteRepository {
  constructor(private readonly db: Database.Database) {}

  list(): FileCenterFavorite[] {
    const rows = this.db
      .prepare(`SELECT ${COLUMNS} FROM tol_file_center_favorites ORDER BY path COLLATE NOCASE, id`)
      .all() as FavoriteRow[];
    return rows.map(toFavorite);
  }

  save(path: string, description: string | undefined, createdBy?: number): FileCenterFavorite {
    if (description === undefined) {
      this.db
        .prepare(`INSERT OR IGNORE INTO tol_file_center_favorites (path, created_by) VALUES (?, ?)`)
        .run(path, createdBy ?? null);
    } else {
      this.db
        .prepare(
          `INSERT INTO tol_file_center_favorites (path, description, created_by) VALUES (?, ?, ?)
           ON CONFLICT (path) DO UPDATE SET description = excluded.description`,
        )
        .run(path, description, createdBy ?? null);
    }
    const row = this.db
      .prepare(`SELECT ${COLUMNS} FROM tol_file_center_favorites WHERE path = ?`)
      .get(path) as FavoriteRow;
    return toFavorite(row);
  }

  remove(id: number): boolean {
    return this.db.prepare(`DELETE FROM tol_file_center_favorites WHERE id = ?`).run(id).changes > 0;
  }
}
