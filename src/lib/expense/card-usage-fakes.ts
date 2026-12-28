// Test helpers for Credit Card Usage: an in-memory `CardBalanceRepository` and a card
// factory, shared by card-usage.test.ts and card-usage-csv-import.test.ts. Not exported
// from the module's index.
import type { CardBalanceRepository } from "./ports";
import type { CardBalanceWriteData } from "./schema";
import type { CardBalanceEntry, CreditCardAccount } from "./types";

export function fakeCardBalanceRepo(): CardBalanceRepository & { rows: CardBalanceEntry[] } {
  let rows: CardBalanceEntry[] = [];
  let nextId = 1;
  const stamp = "2026-12-28 00:00:00";
  const repo = {
    get rows() {
      return rows;
    },
    listCardBalances: () =>
      [...rows].sort((a, b) => b.recordDate.localeCompare(a.recordDate) || b.id - a.id),
    getCardBalanceById: (id: number) => rows.find((row) => row.id === id),
    findCardBalancesInMonth: (accountId: number, month: string) =>
      rows.filter((row) => row.accountId === accountId && row.recordDate.startsWith(`${month}-`)),
    createCardBalance: (input: CardBalanceWriteData) => {
      const entry: CardBalanceEntry = { id: nextId++, ...input, createdAt: stamp, updatedAt: stamp };
      rows.push(entry);
      return entry;
    },
    updateCardBalance: (id: number, input: CardBalanceWriteData) => {
      const index = rows.findIndex((row) => row.id === id);
      if (index < 0) throw new Error(`Card balance ${id} no longer exists.`);
      rows[index] = { ...rows[index], ...input };
      return rows[index];
    },
    deleteCardBalances: (ids: number[]) => {
      const before = rows.length;
      rows = rows.filter((row) => !ids.includes(row.id));
      return before - rows.length;
    },
    // All-or-nothing, like the real one: a throw restores the rows as they were.
    runInTransaction: <T>(work: () => T): T => {
      const snapshot = rows.map((row) => ({ ...row }));
      try {
        return work();
      } catch (error) {
        rows = snapshot;
        throw error;
      }
    },
  };
  return repo;
}

export function card(id: number, name: string): CreditCardAccount {
  return {
    id,
    name,
    description: "",
    creditLineCents: 0,
    statementCloseDay: 28,
    createdAt: "2026-01-01 00:00:00",
    updatedAt: "2026-01-01 00:00:00",
  };
}
