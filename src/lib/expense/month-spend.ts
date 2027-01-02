// This calendar month's spending, for the home screen's Money card.
//
// The same rule the Expense dashboard's total uses: a plain signed sum of
// `amountCents` (charges positive, refunds negative) over the transactions NOT in a
// category the user excluded from statistics (Expense → Settings). So the two screens
// can never disagree about what "spent" means.
//
// One read, bounded to the month in SQL by `listTransactions`' date filter — a month's
// rows, not the whole ledger.

import type { ExpenseRepository } from "./ports";
import { excludeCategoriesFromStats } from "./statistics";

export interface MonthSpend {
  /** "YYYY-MM", the month `today` falls in. */
  month: string;
  /** Signed sum over the month's counted transactions. */
  totalCents: number;
  /** How many transactions went into the sum. */
  transactionCount: number;
}

/**
 * `today` is "YYYY-MM-DD" (`todayIsoLocal()`), injected so tests don't read the clock.
 * `excluded` is `ExpenseSettings.statsExcludedCategories`.
 */
export function getMonthSpend(
  repo: Pick<ExpenseRepository, "listTransactions">,
  excluded: readonly string[],
  today: string,
): MonthSpend {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) {
    throw new Error(`getMonthSpend: expected a YYYY-MM-DD date, got "${today}"`);
  }
  const month = today.slice(0, 7);
  // `-31` as the upper bound for every month: the filter compares ISO date strings,
  // and "YYYY-MM-31" sorts after every real day of that month and before the next.
  const counted = excludeCategoriesFromStats(
    repo.listTransactions({ fromDate: `${month}-01`, toDate: `${month}-31` }),
    excluded,
  );
  return {
    month,
    totalCents: counted.reduce((sum, transaction) => sum + transaction.amountCents, 0),
    transactionCount: counted.length,
  };
}
