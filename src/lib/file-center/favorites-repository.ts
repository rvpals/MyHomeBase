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

/**
 * The tables this class may read, each with the same columns and a unique `path`:
 *   - `tol_file_center_favorites` (migration 0210) — Tools → File Center.
 *   - `pho_picture_browser_favorites` (migration 0222) — Picture Gallery → Picture
 *     Browser, a clone of File Center over the photo archive.
 *
 * A closed list rather than any string, because the name is spliced into the SQL: a
 * table name can't be a bound parameter.
 */
export const FAVORITE_TABLES = ["tol_file_center_favorites", "pho_picture_browser_favorites"] as const;

export type FavoriteTable = (typeof FAVORITE_TABLES)[number];

/** One favorites table. Not scoped by user — see migrations 0210 and 0222. */
export class SqliteFileCenterFavoriteRepository implements FileCenterFavoriteRepository {
  constructor(
    private readonly db: Database.Database,
    private readonly table: FavoriteTable = "tol_file_center_favorites",
  ) {
    // Checked at run time too: the type stops a typo in TS, this stops a cast.
    if (!(FAVORITE_TABLES as readonly string[]).includes(table)) {
      throw new Error(`Unknown favorites table: ${String(table)}`);
    }
  }

  list(): FileCenterFavorite[] {
    const rows = this.db
      .prepare(`SELECT ${COLUMNS} FROM ${this.table} ORDER BY path COLLATE NOCASE, id`)
      .all() as FavoriteRow[];
    return rows.map(toFavorite);
  }

  save(path: string, description: string | undefined, createdBy?: number): FileCenterFavorite {
    if (description === undefined) {
      this.db
        .prepare(`INSERT OR IGNORE INTO ${this.table} (path, created_by) VALUES (?, ?)`)
        .run(path, createdBy ?? null);
    } else {
      this.db
        .prepare(
          `INSERT INTO ${this.table} (path, description, created_by) VALUES (?, ?, ?)
           ON CONFLICT (path) DO UPDATE SET description = excluded.description`,
        )
        .run(path, description, createdBy ?? null);
    }
    const row = this.db
      .prepare(`SELECT ${COLUMNS} FROM ${this.table} WHERE path = ?`)
      .get(path) as FavoriteRow;
    return toFavorite(row);
  }

  remove(id: number): boolean {
    return this.db.prepare(`DELETE FROM ${this.table} WHERE id = ?`).run(id).changes > 0;
  }
}
