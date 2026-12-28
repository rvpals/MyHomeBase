// The draft table (migration 0219) against a real in-memory SQLite built from the
// journal's own migrations — the same harness as person-repository.test.ts. The
// point at this level: one row per user, replaced in place by the upsert.
import path from "node:path";
import { readdirSync, readFileSync } from "node:fs";
import Database from "better-sqlite3";
import { beforeEach, describe, expect, it } from "vitest";
import { buildJournalDraft, getJournalDraft, saveJournalDraft, type JournalDraftFields } from "./draft";
import { SqliteJournalDraftRepository } from "./draft-repository";

const MIGRATIONS_DIR = path.join(process.cwd(), "migrations");
const MIGRATIONS = readdirSync(MIGRATIONS_DIR)
  .filter((file) => file.endsWith(".sql"))
  .sort()
  .map((file) => readFileSync(path.join(MIGRATIONS_DIR, file), "utf8"))
  .filter((sql) => sql.includes("jrn_"));

const fields: JournalDraftFields = {
  date: "2026-12-28",
  time: "",
  title: "Half written",
  placeName: "",
  categories: [],
  tags: [],
  content: "Started this and walked away.",
  locations: [],
  persons: [],
  weatherTemp: "",
  weatherUnit: "",
  weatherDescription: "",
  isPinned: false,
  saveLocked: false,
};

let db: Database.Database;
let repo: SqliteJournalDraftRepository;

function rowCount(): number {
  return (db.prepare("SELECT COUNT(*) AS total FROM jrn_drafts").get() as { total: number }).total;
}

beforeEach(() => {
  db = new Database(":memory:");
  for (const sql of MIGRATIONS) db.exec(sql);
  repo = new SqliteJournalDraftRepository(db);
});

describe("SqliteJournalDraftRepository", () => {
  it("returns nothing for a user with no draft", () => {
    expect(repo.getDraft(1)).toBeUndefined();
  });

  it("stores a draft and reads it back whole", () => {
    const draft = buildJournalDraft(fields, new Date("2026-12-28T09:00:00.000Z"));
    saveJournalDraft(repo, 1, draft);
    expect(getJournalDraft(repo, 1)).toEqual(draft);
    expect(repo.getDraft(1)?.savedAt).toBe("2026-12-28T09:00:00.000Z");
  });

  it("replaces a user's draft in place rather than adding a row", () => {
    saveJournalDraft(repo, 1, buildJournalDraft(fields, new Date("2026-12-28T09:00:00.000Z")));
    saveJournalDraft(repo, 1, buildJournalDraft({ ...fields, title: "Second" }, new Date("2026-12-28T09:05:00.000Z")));
    expect(rowCount()).toBe(1);
    expect(getJournalDraft(repo, 1)?.title).toBe("Second");
  });

  it("deletes only that user's draft, and deleting nothing is fine", () => {
    saveJournalDraft(repo, 1, buildJournalDraft(fields, new Date()));
    saveJournalDraft(repo, 2, buildJournalDraft(fields, new Date()));
    repo.deleteDraft(1);
    repo.deleteDraft(1);
    expect(repo.getDraft(1)).toBeUndefined();
    expect(repo.getDraft(2)).toBeDefined();
  });
});
