import type Database from "better-sqlite3";
import type { DecodedImage } from "@/lib/shared/image-upload";
import { displayTitle } from "@/lib/shared/encryption";
import type { JournalPersonRepository } from "./ports";
import type { PersonWriteData } from "./schema";
import type { JournalPerson, JournalPersonEntryLink, JournalPersonTagMatch } from "./types";

// SQLite implementation of the person port (migration 0189).
//
// Every count and list joins jrn_entries: an entry in the recycle bin keeps its
// links (see the migration), and those must not show up as linked entries until
// the entry is restored.

interface PersonRow {
  id: number;
  first_name: string;
  last_name: string;
  display_name: string;
  date_of_birth: string;
  description: string;
  headshot_mime_type: string | null;
  linked_entry_count: number;
  created_at: string;
  updated_at: string;
}

/**
 * The person columns plus the live linked-entry count. The headshot BLOB is left
 * out on purpose — only `getPersonHeadshot` reads it.
 */
const PERSON_SELECT = `
  SELECT p.id, p.first_name, p.last_name, p.display_name, p.date_of_birth,
         p.description, p.headshot_mime_type, p.created_at, p.updated_at,
         (SELECT COUNT(*) FROM jrn_entry_persons ep
            JOIN jrn_entries e ON e.id = ep.entry_id
           WHERE ep.person_id = p.id) AS linked_entry_count
    FROM jrn_persons p`;

function personToDomain(row: PersonRow): JournalPerson {
  return {
    id: row.id,
    firstName: row.first_name,
    lastName: row.last_name,
    displayName: row.display_name,
    dateOfBirth: row.date_of_birth,
    description: row.description,
    headshotMimeType: row.headshot_mime_type ?? undefined,
    linkedEntryCount: row.linked_entry_count,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function personParams(input: PersonWriteData) {
  return {
    firstName: input.firstName,
    lastName: input.lastName,
    displayName: input.displayName,
    dateOfBirth: input.dateOfBirth,
    description: input.description,
  };
}

export class SqliteJournalPersonRepository implements JournalPersonRepository {
  constructor(private db: Database.Database) {}

  listPersons(): JournalPerson[] {
    const rows = this.db
      .prepare(`${PERSON_SELECT} ORDER BY p.display_name COLLATE NOCASE ASC`)
      .all() as PersonRow[];
    return rows.map(personToDomain);
  }

  getPersonById(id: number): JournalPerson | undefined {
    const row = this.db.prepare(`${PERSON_SELECT} WHERE p.id = ?`).get(id) as PersonRow | undefined;
    return row ? personToDomain(row) : undefined;
  }

  getPersonByDisplayName(displayName: string): JournalPerson | undefined {
    const row = this.db
      .prepare(`${PERSON_SELECT} WHERE p.display_name = ? COLLATE NOCASE`)
      .get(displayName.trim()) as PersonRow | undefined;
    return row ? personToDomain(row) : undefined;
  }

  createPerson(input: PersonWriteData): JournalPerson {
    const result = this.db
      .prepare(
        `INSERT INTO jrn_persons (first_name, last_name, display_name, date_of_birth, description)
         VALUES (@firstName, @lastName, @displayName, @dateOfBirth, @description)`,
      )
      .run(personParams(input));
    const created = this.getPersonById(Number(result.lastInsertRowid));
    if (!created) throw new Error("Failed to read back the newly created person.");
    return created;
  }

  updatePerson(id: number, input: PersonWriteData): JournalPerson {
    this.db
      .prepare(
        `UPDATE jrn_persons SET
           first_name = @firstName, last_name = @lastName, display_name = @displayName,
           date_of_birth = @dateOfBirth, description = @description
         WHERE id = @id`,
      )
      .run({ ...personParams(input), id });
    const updated = this.getPersonById(id);
    if (!updated) throw new Error(`Failed to read back person #${id}.`);
    return updated;
  }

  deletePerson(id: number): void {
    this.db.transaction(() => {
      // Links first, so an interrupted delete can never leave links pointing at
      // a person who is gone.
      this.db.prepare("DELETE FROM jrn_entry_persons WHERE person_id = ?").run(id);
      this.db.prepare("DELETE FROM jrn_persons WHERE id = ?").run(id);
    })();
  }

  getPersonHeadshot(id: number): DecodedImage | undefined {
    const row = this.db
      .prepare("SELECT headshot_image, headshot_mime_type FROM jrn_persons WHERE id = ?")
      .get(id) as { headshot_image: Buffer | null; headshot_mime_type: string | null } | undefined;
    if (!row?.headshot_image || !row.headshot_mime_type) return undefined;
    return { data: row.headshot_image, mimeType: row.headshot_mime_type };
  }

  setPersonHeadshot(id: number, image: DecodedImage | undefined): void {
    this.db
      .prepare("UPDATE jrn_persons SET headshot_image = ?, headshot_mime_type = ? WHERE id = ?")
      .run(image?.data ?? null, image?.mimeType ?? null, id);
  }

  listPersonsForEntry(entryId: number): JournalPerson[] {
    const rows = this.db
      .prepare(
        `${PERSON_SELECT}
          WHERE p.id IN (SELECT person_id FROM jrn_entry_persons WHERE entry_id = ?)
          ORDER BY p.display_name COLLATE NOCASE ASC`,
      )
      .all(entryId) as PersonRow[];
    return rows.map(personToDomain);
  }

  replaceEntryPersons(entryId: number, personIds: number[]): void {
    const insert = this.db.prepare(
      "INSERT OR IGNORE INTO jrn_entry_persons (entry_id, person_id) VALUES (?, ?)",
    );
    this.db.transaction(() => {
      this.db.prepare("DELETE FROM jrn_entry_persons WHERE entry_id = ?").run(entryId);
      for (const personId of personIds) insert.run(entryId, personId);
    })();
  }

  linkPersonToEntries(personId: number, entryIds: number[]): number {
    // The SELECT makes a non-live id contribute no row, so it is skipped rather
    // than linked to nothing — and OR IGNORE skips an existing link. `changes`
    // then counts exactly the links that were created.
    const insert = this.db.prepare(
      `INSERT OR IGNORE INTO jrn_entry_persons (entry_id, person_id)
       SELECT id, ? FROM jrn_entries WHERE id = ?`,
    );
    let created = 0;
    this.db.transaction(() => {
      for (const entryId of entryIds) created += insert.run(personId, entryId).changes;
    })();
    return created;
  }

  listTagMatchesForPerson(tagName: string, personId: number): JournalPersonTagMatch[] {
    const rows = this.db
      .prepare(
        `SELECT e.id, e.entry_date, e.entry_time, e.title, e.is_encrypted,
                EXISTS (SELECT 1 FROM jrn_entry_persons ep
                         WHERE ep.entry_id = e.id AND ep.person_id = ?) AS is_linked
           FROM jrn_entries e
          WHERE EXISTS (SELECT 1 FROM jrn_entry_tags t
                         WHERE t.entry_id = e.id AND t.tag_name = ?)
          ORDER BY e.entry_date DESC, e.entry_time DESC, e.id DESC`,
      )
      .all(personId, tagName) as Array<{
      id: number;
      entry_date: string;
      entry_time: string;
      title: string;
      is_encrypted: number;
      is_linked: number;
    }>;
    return rows.map((row) => ({
      entryId: row.id,
      entryDate: row.entry_date,
      entryTime: row.entry_time,
      title: displayTitle(row.title, row.is_encrypted === 1),
      isAlreadyLinked: row.is_linked === 1,
    }));
  }

  listEntryLinksForPerson(personId: number): JournalPersonEntryLink[] {
    const rows = this.db
      .prepare(
        `SELECT e.id, e.entry_date FROM jrn_entry_persons ep
           JOIN jrn_entries e ON e.id = ep.entry_id
          WHERE ep.person_id = ?
          ORDER BY e.id ASC`,
      )
      .all(personId) as Array<{ id: number; entry_date: string }>;
    return rows.map((row) => ({ entryId: row.id, entryDate: row.entry_date }));
  }

  getEntryDate(entryId: number): string | undefined {
    const row = this.db.prepare("SELECT entry_date FROM jrn_entries WHERE id = ?").get(entryId) as
      | { entry_date: string }
      | undefined;
    return row?.entry_date;
  }
}
