import type { JournalDraftRepository, StoredJournalDraft } from "./ports";

/** In-memory draft store for tests: one draft per user, like the table. */
export class InMemoryJournalDraftRepository implements JournalDraftRepository {
  readonly rows = new Map<number, StoredJournalDraft>();

  getDraft(userId: number): StoredJournalDraft | undefined {
    const row = this.rows.get(userId);
    return row ? { ...row } : undefined;
  }

  saveDraft(userId: number, draft: StoredJournalDraft): void {
    this.rows.set(userId, { ...draft });
  }

  deleteDraft(userId: number): void {
    this.rows.delete(userId);
  }
}
