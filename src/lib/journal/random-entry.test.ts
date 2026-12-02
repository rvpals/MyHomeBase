// The Random Journal card's pick, against a real in-memory SQLite built from the
// journal's own migrations — the rule lives in SQL, so a fake could only show the
// threshold reaching the repository. Same setup as bulk-edit-repository.test.ts.
import path from "node:path";
import { readdirSync, readFileSync } from "node:fs";
import Database from "better-sqlite3";
import { beforeEach, describe, expect, it } from "vitest";
import { pickRandomSubstantialEntry, type RandomJournalEntryReader } from "./random-entry";
import { SqliteJournalRepository } from "./repository";

const MIGRATIONS_DIR = path.join(process.cwd(), "migrations");
const MIGRATIONS = readdirSync(MIGRATIONS_DIR)
  .filter((file) => file.endsWith(".sql"))
  .sort()
  .map((file) => readFileSync(path.join(MIGRATIONS_DIR, file), "utf8"))
  .filter((sql) => sql.includes("jrn_"));

let db: Database.Database;
let repo: SqliteJournalRepository;

function words(count: number): string {
  return Array.from({ length: count }, () => "x").join(" ");
}

function insertEntry(content: string, options: { encrypted?: boolean; category?: string } = {}): number {
  const info = db
    .prepare(
      "INSERT INTO jrn_entries (entry_date, title, content, place_name, is_encrypted) VALUES (?, ?, ?, ?, ?)",
    )
    .run("2026-11-17", "t", content, "", options.encrypted ? 1 : 0);
  const id = Number(info.lastInsertRowid);
  if (options.category) {
    db.prepare("INSERT OR IGNORE INTO jrn_categories (name) VALUES (?)").run(options.category);
    db.prepare("INSERT INTO jrn_entry_categories (entry_id, category_name) VALUES (?, ?)").run(
      id,
      options.category,
    );
  }
  return id;
}

beforeEach(() => {
  db = new Database(":memory:");
  for (const sql of MIGRATIONS) db.exec(sql);
  repo = new SqliteJournalRepository(db);
});

describe("pickRandomSubstantialEntry", () => {
  it("returns an entry over the threshold and never one at or under it", () => {
    insertEntry(words(10));
    const long = insertEntry(words(11));

    for (let i = 0; i < 20; i += 1) {
      expect(pickRandomSubstantialEntry(repo, 10)?.id).toBe(long);
    }
  });

  it("honours a configured threshold", () => {
    insertEntry(words(11));
    expect(pickRandomSubstantialEntry(repo, 10)).toBeDefined();
    expect(pickRandomSubstantialEntry(repo, 11)).toBeUndefined();
  });

  it("skips encrypted and Log entries, matching Log loosely", () => {
    insertEntry(words(50), { encrypted: true });
    insertEntry(words(50), { category: "Log" });
    insertEntry(words(50), { category: " log " });
    expect(pickRandomSubstantialEntry(repo, 10)).toBeUndefined();
  });

  it("never repeats the excluded entry while another qualifies", () => {
    const first = insertEntry(words(20));
    const second = insertEntry(words(20));
    for (let i = 0; i < 20; i += 1) {
      expect(pickRandomSubstantialEntry(repo, 10, first)?.id).toBe(second);
    }
  });

  it("falls back to the excluded entry when it is the only one", () => {
    const only = insertEntry(words(20));
    expect(pickRandomSubstantialEntry(repo, 10, only)?.id).toBe(only);
  });

  it("returns undefined for an empty journal", () => {
    expect(pickRandomSubstantialEntry(repo, 10)).toBeUndefined();
  });

  it("clamps the threshold before it reaches the repository", () => {
    const asked: number[] = [];
    const fake: RandomJournalEntryReader = {
      pickRandomSubstantialEntry: (minWords) => {
        asked.push(minWords);
        return undefined;
      },
    };
    pickRandomSubstantialEntry(fake, 0);
    pickRandomSubstantialEntry(fake, 1e9);
    expect(asked).toEqual([1, 1000]);
  });
});
