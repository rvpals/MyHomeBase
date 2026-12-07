import type Database from "better-sqlite3";
import type { AppStateRepository } from "./ports";
import type { AppStateEntry } from "./types";

interface AppStateRow {
  state_key: string;
  state_value: string;
  updated_at: string;
}

function toDomain(row: AppStateRow): AppStateEntry {
  return { key: row.state_key, value: row.state_value, updatedAt: row.updated_at };
}

function isMissingTable(err: unknown): boolean {
  return (
    err instanceof Error && "code" in err && err.code === "SQLITE_ERROR" &&
    /no such table/i.test(err.message)
  );
}

export class SqliteAppStateRepository implements AppStateRepository {
  constructor(private db: Database.Database) {}

  // Reads tolerate a database migration 0200 hasn't reached yet: a missing table
  // means nothing is recorded, which every caller already handles. Writes do not
  // -- a silently dropped write would hide a real deployment problem.
  get(key: string): AppStateEntry | undefined {
    try {
      const row = this.db
        .prepare("SELECT state_key, state_value, updated_at FROM sys_app_state WHERE state_key = ?")
        .get(key) as AppStateRow | undefined;
      return row ? toDomain(row) : undefined;
    } catch (err: unknown) {
      if (isMissingTable(err)) return undefined;
      throw err;
    }
  }

  list(): AppStateEntry[] {
    try {
      const rows = this.db
        .prepare("SELECT state_key, state_value, updated_at FROM sys_app_state ORDER BY state_key")
        .all() as AppStateRow[];
      return rows.map(toDomain);
    } catch (err: unknown) {
      if (isMissingTable(err)) return [];
      throw err;
    }
  }

  set(key: string, value: string): void {
    this.db
      .prepare(
        `INSERT INTO sys_app_state (state_key, state_value) VALUES (?, ?)
         ON CONFLICT(state_key) DO UPDATE SET state_value = excluded.state_value`,
      )
      .run(key, value);
  }

  remove(key: string): void {
    this.db.prepare("DELETE FROM sys_app_state WHERE state_key = ?").run(key);
  }
}
