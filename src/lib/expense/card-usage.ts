// Credit Card Usage: what each card's statement said was due, recorded once a month,
// and the monthly rollups the screen draws from it.
//
// The rule that matters (Min, 2026-12-28): a card has ONE entry per calendar month of
// its record date, and saving another for the same card and month REPLACES it, from
// the form, the CSV import and the CLI alike. `saveCardBalance` is the only writer, so
// the rule holds everywhere.
import type { CardBalanceRepository } from "./ports";
import { saveCardBalanceSchema, type SaveCardBalanceInput } from "./schema";
import type { CardBalanceEntry, CreditCardAccount } from "./types";

/** The month an entry counts toward: its record date's "YYYY-MM". */
export function cardBalanceMonth(recordDate: string): string {
  return recordDate.slice(0, 7);
}

export function listCardBalances(repo: CardBalanceRepository): CardBalanceEntry[] {
  return repo.listCardBalances();
}

export interface SaveCardBalanceResult {
  entry: CardBalanceEntry;
  /** Entries for the same card and month that this save replaced (deleted). */
  replacedIds: number[];
}

/**
 * Creates (`id` undefined) or updates one entry, replacing any other entry the same
 * card already has in the same month.
 *
 * Editing an entry onto a different card or month replaces whatever that card already
 * had there, the same as creating one would. Throws on an unknown card (one not in
 * `accounts`) and on an `id` that no longer exists; nothing is written then.
 */
export function saveCardBalance(
  repo: CardBalanceRepository,
  accounts: readonly CreditCardAccount[],
  id: number | undefined,
  input: SaveCardBalanceInput,
): SaveCardBalanceResult {
  const data = saveCardBalanceSchema.parse(input);
  if (!accounts.some((account) => account.id === data.accountId)) {
    throw new Error("That card no longer exists. Pick one from the list.");
  }

  return repo.runInTransaction(() => {
    if (id !== undefined && !repo.getCardBalanceById(id)) {
      throw new Error("That entry no longer exists. It may have been replaced or deleted.");
    }
    const replacedIds = repo
      .findCardBalancesInMonth(data.accountId, cardBalanceMonth(data.recordDate))
      .map((entry) => entry.id)
      .filter((existingId) => existingId !== id);
    // Deleted before the write, so the month never holds two entries even for a moment.
    repo.deleteCardBalances(replacedIds);
    const entry = id === undefined ? repo.createCardBalance(data) : repo.updateCardBalance(id, data);
    return { entry, replacedIds };
  });
}

/** Deletes the listed entries, returning how many actually went. */
export function deleteCardBalances(repo: CardBalanceRepository, ids: readonly number[]): number {
  return repo.deleteCardBalances([...new Set(ids)]);
}

// --- the report ---------------------------------------------------------------------

/** One card as the report lists it: a column of the monthly table, a line of the chart. */
export interface CardUsageCard {
  accountId: number;
  /** The card's name, or "Deleted card #id" when it is no longer under Meta Data. */
  name: string;
  /** Every entry's balance for this card, summed. */
  totalCents: number;
  /** True when the card was deleted after its entries were recorded. */
  isMissing: boolean;
}

/** One calendar month of the report. */
export interface CardUsageMonth {
  /** YYYY-MM. */
  month: string;
  /** Every card's balance this month, summed. 0 when nothing was recorded. */
  totalCents: number;
  /** accountId → that card's balance this month. A card with no entry is absent. */
  byAccount: Record<number, number>;
  /** How many entries this month holds. 0 marks a month nothing was recorded in. */
  entryCount: number;
}

export interface CardUsageReport {
  /**
   * Newest month first, every calendar month from the first entry to the last, so a
   * month nothing was recorded in shows as a gap (`entryCount` 0) rather than
   * vanishing and making the trend look smoother than it was.
   */
  months: CardUsageMonth[];
  /** Cards with at least one entry: live cards by name, then deleted ones. */
  cards: CardUsageCard[];
  /** The newest month with an entry. Absent when there are no entries. */
  latest?: CardUsageMonth;
  /** The calendar month before `latest`, when anything was recorded in it. */
  previous?: CardUsageMonth;
  /** `latest.totalCents - previous.totalCents`, when both exist. */
  changeCents?: number;
  /** Mean monthly total over the months that have entries. 0 when there are none. */
  averageCents: number;
  /** The month with the largest total. Absent when there are no entries. */
  highest?: CardUsageMonth;
}

/** "YYYY-MM" one calendar month earlier. */
export function previousMonth(month: string): string {
  const [year, monthNumber] = month.split("-").map(Number);
  return monthNumber === 1
    ? `${year - 1}-12`
    : `${year}-${String(monthNumber - 1).padStart(2, "0")}`;
}

/** Every "YYYY-MM" from `first` to `last` inclusive, oldest first. */
function monthsBetween(first: string, last: string): string[] {
  const result: string[] = [];
  let month = last;
  while (month >= first) {
    result.unshift(month);
    month = previousMonth(month);
  }
  return result;
}

/**
 * Rolls the entries up by month and by card. Pure: takes the entries and the card list,
 * reads no clock, so "the latest month" is the newest one recorded, not today's.
 */
export function buildCardUsageReport(
  entries: readonly CardBalanceEntry[],
  accounts: readonly CreditCardAccount[],
): CardUsageReport {
  if (entries.length === 0) return { months: [], cards: [], averageCents: 0 };

  const byMonth = new Map<string, CardUsageMonth>();
  const cardTotals = new Map<number, number>();
  for (const entry of entries) {
    const month = cardBalanceMonth(entry.recordDate);
    const row = byMonth.get(month) ?? { month, totalCents: 0, byAccount: {}, entryCount: 0 };
    row.totalCents += entry.balanceCents;
    row.byAccount[entry.accountId] = (row.byAccount[entry.accountId] ?? 0) + entry.balanceCents;
    row.entryCount += 1;
    byMonth.set(month, row);
    cardTotals.set(entry.accountId, (cardTotals.get(entry.accountId) ?? 0) + entry.balanceCents);
  }

  const recorded = [...byMonth.keys()].sort();
  const months = monthsBetween(recorded[0], recorded[recorded.length - 1])
    .map((month) => byMonth.get(month) ?? { month, totalCents: 0, byAccount: {}, entryCount: 0 })
    .reverse();

  const accountsById = new Map(accounts.map((account) => [account.id, account]));
  const cards: CardUsageCard[] = [...cardTotals.entries()]
    .map(([accountId, totalCents]) => {
      const account = accountsById.get(accountId);
      return {
        accountId,
        name: account?.name ?? `Deleted card #${accountId}`,
        totalCents,
        isMissing: account === undefined,
      };
    })
    .sort(
      (a, b) =>
        Number(a.isMissing) - Number(b.isMissing) ||
        a.name.localeCompare(b.name, undefined, { sensitivity: "base" }) ||
        a.accountId - b.accountId,
    );

  const withEntries = months.filter((month) => month.entryCount > 0);
  const latest = withEntries[0];
  const previous = byMonth.get(previousMonth(latest.month));
  const highest = withEntries.reduce((best, month) => (month.totalCents > best.totalCents ? month : best));
  const averageCents = Math.round(
    withEntries.reduce((sum, month) => sum + month.totalCents, 0) / withEntries.length,
  );

  return {
    months,
    cards,
    latest,
    previous,
    changeCents: previous ? latest.totalCents - previous.totalCents : undefined,
    averageCents,
    highest,
  };
}

/** The chart key a card's line is drawn under. */
export function cardUsageSeriesKey(accountId: number): string {
  return `card_${accountId}`;
}

/**
 * The report as chart rows, oldest month first: `{ month, total, card_<id>… }` in cents.
 * A month nothing was recorded in carries no values at all, and a card with no entry
 * that month carries no key, so both plot as a gap rather than a fake drop to zero.
 */
export function cardUsageTrendRows(report: CardUsageReport): Record<string, number | string>[] {
  return [...report.months].reverse().map((month) => {
    const row: Record<string, number | string> = { month: month.month };
    if (month.entryCount === 0) return row;
    row.total = month.totalCents;
    for (const [accountId, cents] of Object.entries(month.byAccount)) {
      row[cardUsageSeriesKey(Number(accountId))] = cents;
    }
    return row;
  });
}
