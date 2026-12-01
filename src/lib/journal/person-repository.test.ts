// Repository-level tests for persons (migration 0189), against a real in-memory
// SQLite built from the journal's own migrations — the same harness as
// bulk-edit-repository.test.ts.
//
// The point of testing at this level: person links deliberately survive an entry
// being recycled, and whether they are hidden while binned, kept on restore and
// removed on "delete forever" is decided entirely by SQL in two repositories.
import path from "node:path";
import { readdirSync, readFileSync } from "node:fs";
import Database from "better-sqlite3";
import { beforeEach, describe, expect, it } from "vitest";
import { SqliteJournalPersonRepository } from "./person-repository";
import { SqliteJournalRepository } from "./repository";
import { savePersonSchema } from "./schema";
import { parseFilterQuery } from "./filter-query";
import {
  applyMetadataImport,
  buildMetadataBundle,
  parseMetadataBundle,
  planMetadataImport,
  serializeMetadataBundle,
} from "./metadata-export";
import { resolveJournalPreferences } from "./preferences";

const MIGRATIONS_DIR = path.join(process.cwd(), "migrations");
const MIGRATIONS = readdirSync(MIGRATIONS_DIR)
  .filter((file) => file.endsWith(".sql"))
  .sort()
  .map((file) => readFileSync(path.join(MIGRATIONS_DIR, file), "utf8"))
  .filter((sql) => sql.includes("jrn_"));

let db: Database.Database;
let journal: SqliteJournalRepository;
let persons: SqliteJournalPersonRepository;

function insertEntry(date: string, tags: string[] = []): number {
  const info = db
    .prepare("INSERT INTO jrn_entries (entry_date, title) VALUES (?, ?)")
    .run(date, `Entry on ${date}`);
  const id = Number(info.lastInsertRowid);
  for (const tag of tags) {
    db.prepare("INSERT INTO jrn_entry_tags (entry_id, tag_name) VALUES (?, ?)").run(id, tag);
  }
  return id;
}

function newPerson(displayName: string) {
  return persons.createPerson(savePersonSchema.parse({ displayName }));
}

function linkCount(): number {
  return (db.prepare("SELECT COUNT(*) AS total FROM jrn_entry_persons").get() as { total: number }).total;
}

beforeEach(() => {
  db = new Database(":memory:");
  for (const sql of MIGRATIONS) db.exec(sql);
  journal = new SqliteJournalRepository(db);
  persons = new SqliteJournalPersonRepository(db);
});

describe("SqliteJournalPersonRepository", () => {
  it("refuses a second person with the same display name in any case", () => {
    newPerson("Min");
    expect(() => newPerson("MIN")).toThrow();
  });

  it("links a tag's entries once, skipping existing links and dead ids", () => {
    const a = insertEntry("2026-01-01", ["Liang"]);
    const b = insertEntry("2026-01-02", ["Liang"]);
    insertEntry("2026-01-03", ["work"]);
    const min = newPerson("Min");

    expect(persons.linkPersonToEntries(min.id, [a])).toBe(1);
    const matches = persons.listTagMatchesForPerson("Liang", min.id);
    expect(matches.map((match) => [match.entryId, match.isAlreadyLinked])).toEqual([
      [b, false],
      [a, true],
    ]);
    expect(persons.linkPersonToEntries(min.id, [a, b, 999])).toBe(1);
    expect(persons.getPersonById(min.id)?.linkedEntryCount).toBe(2);
  });

  it("replaces an entry's people and deletes a person's links with it", () => {
    const entry = insertEntry("2026-01-01");
    const min = newPerson("Min");
    const mom = newPerson("Mom");
    persons.replaceEntryPersons(entry, [min.id, mom.id]);
    expect(persons.listPersonsForEntry(entry).map((person) => person.displayName)).toEqual(["Min", "Mom"]);
    persons.deletePerson(mom.id);
    expect(persons.listPersonsForEntry(entry).map((person) => person.displayName)).toEqual(["Min"]);
    expect(linkCount()).toBe(1);
  });

  it("stores and clears a headshot without reading it into lists", () => {
    const min = newPerson("Min");
    persons.setPersonHeadshot(min.id, { data: Buffer.from("png"), mimeType: "image/png" });
    expect(persons.getPersonById(min.id)?.headshotMimeType).toBe("image/png");
    expect(persons.getPersonHeadshot(min.id)?.data.toString()).toBe("png");
    persons.setPersonHeadshot(min.id, undefined);
    expect(persons.getPersonHeadshot(min.id)).toBeUndefined();
  });
});

describe("persons in the metadata backup", () => {
  it("round-trips persons and re-attaches only links whose entry id and date match", () => {
    const kept = insertEntry("2026-01-01");
    const moved = insertEntry("2026-01-02");
    const min = persons.createPerson(
      savePersonSchema.parse({ firstName: "MinLiang", lastName: "Huang", dateOfBirth: "1980-05-01" }),
    );
    persons.setPersonHeadshot(min.id, { data: Buffer.from("png"), mimeType: "image/png" });
    persons.replaceEntryPersons(kept, [min.id]);
    persons.replaceEntryPersons(moved, [min.id]);

    const bundle = parseMetadataBundle(
      serializeMetadataBundle(buildMetadataBundle(journal, resolveJournalPreferences([]), new Date(), persons)),
    );
    expect(bundle.persons).toEqual([
      expect.objectContaining({
        displayName: "MinLiang Huang",
        dateOfBirth: "1980-05-01",
        entries: [
          { entryId: kept, entryDate: "2026-01-01" },
          { entryId: moved, entryDate: "2026-01-02" },
        ],
      }),
    ]);

    // Wipe the links, and make one entry's date disagree with the backup.
    persons.replaceEntryPersons(kept, []);
    persons.replaceEntryPersons(moved, []);
    db.prepare("UPDATE jrn_entries SET entry_date = '2025-12-31' WHERE id = ?").run(moved);

    expect(planMetadataImport(journal, bundle, persons).rows).toContainEqual({
      kind: "person",
      name: "MinLiang Huang",
      action: "update",
    });
    const summary = applyMetadataImport(journal, bundle, persons);
    expect(summary).toMatchObject({ personCount: 1, personLinkCount: 1, personLinkSkippedCount: 1 });
    expect(persons.listEntryLinksForPerson(min.id).map((link) => link.entryId)).toEqual([kept]);
    // The headshot does not travel, and a restore keeps the stored one.
    expect(persons.getPersonHeadshot(min.id)?.data.toString()).toBe("png");
  });

  it("refuses a person whose date of birth was hand-edited into nonsense, naming them", () => {
    const bundle = parseMetadataBundle(
      JSON.stringify({
        format: "myhomebase.journal.metadata",
        version: 1,
        persons: [{ displayName: "Mom", dateOfBirth: "last spring" }],
      }),
    );
    expect(() => applyMetadataImport(journal, bundle, persons)).toThrow(/"Mom" was rejected/);
  });
});

describe("person links across the entry lifecycle", () => {
  it("hides a recycled entry's links, then brings them back on restore", () => {
    const entry = insertEntry("2026-01-01");
    const min = newPerson("Min");
    persons.replaceEntryPersons(entry, [min.id]);

    journal.recycleEntries([entry]);
    expect(persons.getPersonById(min.id)?.linkedEntryCount).toBe(0);
    expect(linkCount()).toBe(1);

    const [binned] = journal.listRecycledEntries();
    journal.restoreRecycledEntries([binned.recycledId]);
    expect(persons.listPersonsForEntry(entry).map((person) => person.id)).toEqual([min.id]);
    expect(persons.getPersonById(min.id)?.linkedEntryCount).toBe(1);
  });

  it("removes the links when a binned entry is deleted forever", () => {
    const entry = insertEntry("2026-01-01");
    const min = newPerson("Min");
    persons.replaceEntryPersons(entry, [min.id]);
    journal.recycleEntries([entry]);
    const [binned] = journal.listRecycledEntries();
    journal.deleteRecycledEntriesForever([binned.recycledId]);
    expect(linkCount()).toBe(0);
  });

  it("removes binned entries' links when the bin is emptied, keeping live ones", () => {
    const binnedEntry = insertEntry("2026-01-01");
    const liveEntry = insertEntry("2026-01-02");
    const min = newPerson("Min");
    persons.replaceEntryPersons(binnedEntry, [min.id]);
    persons.replaceEntryPersons(liveEntry, [min.id]);
    journal.recycleEntries([binnedEntry]);
    journal.emptyRecycleBin();
    expect(persons.listEntryLinksForPerson(min.id)).toEqual([
      { entryId: liveEntry, entryDate: "2026-01-02" },
    ]);
    expect(linkCount()).toBe(1);
  });

  it("removes the links on an outright delete and on clearing the journal, sparing the bin's", () => {
    const deleted = insertEntry("2026-01-01");
    const binned = insertEntry("2026-01-02");
    const cleared = insertEntry("2026-01-03");
    const min = newPerson("Min");
    for (const id of [deleted, binned, cleared]) persons.replaceEntryPersons(id, [min.id]);

    journal.deleteEntry(deleted);
    journal.recycleEntries([binned]);
    journal.deleteAllEntries();

    const remaining = db.prepare("SELECT entry_id FROM jrn_entry_persons").all() as { entry_id: number }[];
    expect(remaining.map((row) => row.entry_id)).toEqual([binned]);
  });
});

// The entry viewer's person chips link to `?filter=person = <id>`. Run against
// the real schema so the EXISTS/JOIN is proven to be valid SQL, not just a string.
describe("findEntries with a person filter", () => {
  function idsFor(query: string): number[] {
    return journal
      .findEntries(parseFilterQuery(query), 100)
      .map((entry) => entry.id)
      .sort((a, b) => a - b);
  }

  it("lists the entries linked to a person, by id or by name", () => {
    const alice = newPerson("Alice");
    const bob = newPerson("Bob");
    const both = insertEntry("2026-01-01");
    const aliceOnly = insertEntry("2026-01-02");
    const nobody = insertEntry("2026-01-03");
    persons.replaceEntryPersons(both, [alice.id, bob.id]);
    persons.replaceEntryPersons(aliceOnly, [alice.id]);

    expect(idsFor(`person = ${alice.id}`)).toEqual([both, aliceOnly]);
    expect(idsFor("person = alice")).toEqual([both, aliceOnly]);
    expect(idsFor(`person = ${bob.id}`)).toEqual([both]);
    expect(idsFor(`person != ${bob.id}`)).toEqual([aliceOnly, nobody]);
  });

  it("matches nothing for an unknown id or name", () => {
    const alice = newPerson("Alice");
    persons.replaceEntryPersons(insertEntry("2026-01-01"), [alice.id]);
    expect(idsFor("person = 9999")).toEqual([]);
    expect(idsFor("person = Nobody")).toEqual([]);
  });
});
