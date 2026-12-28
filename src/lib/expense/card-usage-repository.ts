// SQLite storage for Credit Card Usage (`exp_card_balances`, migration 0218). The only
// file that talks to that table; it returns domain types, never raw rows. The
// one-entry-per-card-per-month rule is not here: it lives in ./card-usage.ts, which
// drives these methods inside `runInTransaction`.
import type Database from "better-sqlite3";
import type { CardBalanceRepository } from "./ports";
import { cardBalanceEntrySchema, type CardBalanceWriteData } from "./schema";
import type { CardBalanceEntry } from "./types";

interface CardBalanceRow {
  id: number;
  record_date: string;
  account_id: number;
  balance_cents: number;
  note: string;
  created_at: string;
  updated_at: string;
}

const COLUMNS = "id, record_date, account_id, balance_cents, note, created_at, updated_at";

function toEntry(row: CardBalanceRow): CardBalanceEntry {
  return cardBalanceEntrySchema.parse({
    id: row.id,
    recordDate: row.record_date,
    accountId: row.account_id,
    balanceCents: row.balance_cents,
    note: row.note,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
}

export class SqliteCardBalanceRepository implements CardBalanceRepository {
  constructor(private readonly db: Database.Database) {}

  listCardBalances(): CardBalanceEntry[] {
    const rows = this.db
      .prepare(`SELECT ${COLUMNS} FROM exp_card_balances ORDER BY record_date DESC, id DESC`)
      .all() as CardBalanceRow[];
    return rows.map(toEntry);
  }

  getCardBalanceById(id: number): CardBalanceEntry | undefined {
    const row = this.db
      .prepare(`SELECT ${COLUMNS} FROM exp_card_balances WHERE id = ?`)
      .get(id) as CardBalanceRow | undefined;
    return row ? toEntry(row) : undefined;
  }

  findCardBalancesInMonth(accountId: number, month: string): CardBalanceEntry[] {
    // A range on the ISO text rather than substr(): it uses the (account_id,
    // record_date) index, and "YYYY-MM-" sorts every day of the month between the
    // two bounds.
    const rows = this.db
      .prepare(
        `SELECT ${COLUMNS} FROM exp_card_balances
          WHERE account_id = ? AND record_date >= ? AND record_date <= ?
          ORDER BY record_date, id`,
      )
      .all(accountId, `${month}-01`, `${month}-31`) as CardBalanceRow[];
    return rows.map(toEntry);
  }

  createCardBalance(input: CardBalanceWriteData): CardBalanceEntry {
    const result = this.db
      .prepare(
        `INSERT INTO exp_card_balances (record_date, account_id, balance_cents, note)
         VALUES (@recordDate, @accountId, @balanceCents, @note)`,
      )
      .run(input);
    const created = this.getCardBalanceById(Number(result.lastInsertRowid));
    if (!created) throw new Error("Failed to read back the new card balance.");
    return created;
  }

  updateCardBalance(id: number, input: CardBalanceWriteData): CardBalanceEntry {
    this.db
      .prepare(
        `UPDATE exp_card_balances
            SET record_date = @recordDate, account_id = @accountId,
                balance_cents = @balanceCents, note = @note
          WHERE id = @id`,
      )
      .run({ ...input, id });
    const updated = this.getCardBalanceById(id);
    if (!updated) throw new Error(`Card balance ${id} no longer exists.`);
    return updated;
  }

  deleteCardBalances(ids: number[]): number {
    if (ids.length === 0) return 0;
    const remove = this.db.prepare("DELETE FROM exp_card_balances WHERE id = ?");
    return this.db.transaction(() => {
      let count = 0;
      for (const id of ids) count += remove.run(id).changes;
      return count;
    })();
  }

  runInTransaction<T>(work: () => T): T {
    return this.db.transaction(work)();
  }
}
