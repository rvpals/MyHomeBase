import type Database from "better-sqlite3";
import type { JournalDraftRepository, StoredJournalDraft } from "./ports";

// SQLite implementation of the draft port (migration 0219): one row per user,
// replaced on every save. The JSON is stored as given; draft.ts checks it.

interface DraftRow {
  draft_json: string;
  saved_at: string;
}

export class SqliteJournalDraftRepository implements JournalDraftRepository {
  constructor(private db: Database.Database) {}

  getDraft(userId: number): StoredJournalDraft | undefined {
    const row = this.db
      .prepare("SELECT draft_json, saved_at FROM jrn_drafts WHERE user_id = ?")
      .get(userId) as DraftRow | undefined;
    return row ? { draftJson: row.draft_json, savedAt: row.saved_at } : undefined;
  }

  saveDraft(userId: number, draft: StoredJournalDraft): void {
    this.db
      .prepare(
        `INSERT INTO jrn_drafts (user_id, draft_json, saved_at) VALUES (?, ?, ?)
         ON CONFLICT (user_id) DO UPDATE SET draft_json = excluded.draft_json, saved_at = excluded.saved_at`,
      )
      .run(userId, draft.draftJson, draft.savedAt);
  }

  deleteDraft(userId: number): void {
    this.db.prepare("DELETE FROM jrn_drafts WHERE user_id = ?").run(userId);
  }
}
