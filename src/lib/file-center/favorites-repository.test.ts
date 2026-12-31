// The favorites repository against a real in-memory SQLite built from the two
// migrations whose tables it reads. The point is the table split: File Center and
// Picture Browser keep separate lists through one class.
import path from "node:path";
import { readFileSync } from "node:fs";
import Database from "better-sqlite3";
import { describe, expect, it } from "vitest";
import { SqliteFileCenterFavoriteRepository, type FavoriteTable } from "./favorites-repository";

const MIGRATIONS = ["0210_create_file_center_favorites.sql", "0222_create_picture_browser_favorites.sql"];

function newDb(): Database.Database {
  const db = new Database(":memory:");
  for (const migration of MIGRATIONS) {
    db.exec(readFileSync(path.join(process.cwd(), "migrations", migration), "utf8"));
  }
  return db;
}

describe("SqliteFileCenterFavoriteRepository", () => {
  it("defaults to File Center's table", () => {
    const db = newDb();
    new SqliteFileCenterFavoriteRepository(db).save("Movies", "films");
    const count = db.prepare("SELECT COUNT(*) AS n FROM tol_file_center_favorites").get() as { n: number };
    expect(count.n).toBe(1);
  });

  it("keeps the two tables' lists apart", () => {
    const db = newDb();
    const files = new SqliteFileCenterFavoriteRepository(db, "tol_file_center_favorites");
    const pictures = new SqliteFileCenterFavoriteRepository(db, "pho_picture_browser_favorites");
    files.save("Movies", "films");
    pictures.save("2019/06", "summer");

    expect(files.list().map((favorite) => favorite.path)).toEqual(["Movies"]);
    expect(pictures.list().map((favorite) => favorite.path)).toEqual(["2019/06"]);
  });

  it("updates a saved folder's description instead of adding a row, and keeps it on a blank save", () => {
    const pictures = new SqliteFileCenterFavoriteRepository(newDb(), "pho_picture_browser_favorites");
    pictures.save("2019/06", "summer", 7);
    pictures.save("2019/06", "beach");
    pictures.save("2019/06", undefined);

    const [only, ...rest] = pictures.list();
    expect(rest).toHaveLength(0);
    expect(only).toMatchObject({ path: "2019/06", description: "beach", createdBy: 7 });
  });

  it("removes by id and reports a missing one", () => {
    const pictures = new SqliteFileCenterFavoriteRepository(newDb(), "pho_picture_browser_favorites");
    const saved = pictures.save("2020", undefined);
    expect(pictures.remove(saved.id)).toBe(true);
    expect(pictures.remove(saved.id)).toBe(false);
    expect(pictures.list()).toEqual([]);
  });

  it("refuses a table that isn't one of the two", () => {
    expect(() => new SqliteFileCenterFavoriteRepository(newDb(), "sys_users" as FavoriteTable)).toThrow(/Unknown favorites table/);
  });
});
