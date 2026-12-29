import type Database from "better-sqlite3";
import type { ChangeCheckRepository } from "./ports";

// See migrations/0221_create_change_checks.md. Not re-exported from index.ts: the About
// view is a client component importing that barrel, and `better-sqlite3` must not follow
// it into the browser bundle. Wired in wiring.ts instead.
export class SqliteChangeCheckRepository implements ChangeCheckRepository {
  constructor(private readonly db: Database.Database) {}

  listCheckedKeys(): string[] {
    const rows = this.db.prepare("SELECT item_key FROM sys_change_checks").all() as {
      item_key: string;
    }[];
    return rows.map((row) => row.item_key);
  }

  // One transaction per call, so a release's "Mark all" lands whole or not at all.
  check(keys: string[], checkedBy: number | null): number {
    const insert = this.db.prepare(
      "INSERT OR IGNORE INTO sys_change_checks (item_key, checked_by) VALUES (?, ?)",
    );
    return this.db.transaction(() =>
      keys.reduce((added, key) => added + insert.run(key, checkedBy).changes, 0),
    )();
  }

  uncheck(keys: string[]): number {
    const remove = this.db.prepare("DELETE FROM sys_change_checks WHERE item_key = ?");
    return this.db.transaction(() =>
      keys.reduce((removed, key) => removed + remove.run(key).changes, 0),
    )();
  }
}
