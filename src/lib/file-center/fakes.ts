import type { FileCenterFavoriteRepository } from "./ports";
import type { FileCenterFavorite } from "./types";

/** An in-memory `tol_file_center_favorites`, for tests. Same rules as the SQLite one. */
export class FakeFileCenterFavoriteRepository implements FileCenterFavoriteRepository {
  private rows: FileCenterFavorite[] = [];
  private nextId = 1;

  list(): FileCenterFavorite[] {
    return [...this.rows].sort((a, b) => a.path.localeCompare(b.path));
  }

  save(path: string, description: string | undefined, createdBy?: number): FileCenterFavorite {
    const existing = this.rows.find((row) => row.path === path);
    if (existing) {
      if (description !== undefined) existing.description = description;
      return { ...existing };
    }
    const row: FileCenterFavorite = { id: this.nextId++, path, description: description ?? "", createdBy, createdAt: "2026-12-18 10:00:00" };
    this.rows.push(row);
    return { ...row };
  }

  remove(id: number): boolean {
    const before = this.rows.length;
    this.rows = this.rows.filter((row) => row.id !== id);
    return this.rows.length < before;
  }
}
