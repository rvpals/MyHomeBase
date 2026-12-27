// Expense's at-a-glance line, in the one-screen hero beside the module name
// (new_module_ui.md §1c): "1,240 transactions · latest dated 2 days ago · 12 awaiting
// rules".
//
// "Latest dated" is the newest `transaction_date`, the statement's own date (already a
// calendar date, so no UTC conversion), not when it was imported. "Awaiting rules" is
// the queue Transaction Rules works through; shown only when there is one, because it
// is the one figure here that asks the reader to do something.
//
// Two reads, both single aggregate rows: `getTransactionTally` and `countUnprocessed`.

import { daysBetweenIsoDates, describeDaysAgo, formatCount } from "../shared/glance";
import type { ExpenseRepository } from "./ports";

export interface ExpenseGlance {
  transactionCount: number;
  /** The newest transaction's date, "YYYY-MM-DD". Absent when there are none. */
  latestTransactionDate?: string;
  /** Whole days from `latestTransactionDate` to today. Absent with the date. */
  daysSinceLatest?: number;
  /** Transactions still waiting for the post-import rules. */
  awaitingRulesCount: number;
}

/** `today` is "YYYY-MM-DD" (`todayIsoLocal()`), injected so tests don't read the clock. */
export function getExpenseGlance(
  repo: Pick<ExpenseRepository, "getTransactionTally" | "countUnprocessed">,
  today: string,
): ExpenseGlance {
  const tally = repo.getTransactionTally();
  const glance: ExpenseGlance = { transactionCount: tally.count, awaitingRulesCount: repo.countUnprocessed() };
  if (tally.latestTransactionDate === undefined) return glance;
  return {
    ...glance,
    latestTransactionDate: tally.latestTransactionDate,
    daysSinceLatest: daysBetweenIsoDates(tally.latestTransactionDate, today),
  };
}

export function describeExpenseGlance(glance: ExpenseGlance): string {
  if (glance.transactionCount === 0) return "No transactions yet";
  const parts = [formatCount(glance.transactionCount, "transaction", "transactions")];
  const ago = glance.daysSinceLatest === undefined ? undefined : describeDaysAgo(glance.daysSinceLatest);
  // A future-dated row (a pending charge, a typo) would read as "latest dated in 3
  // days"; name the date instead.
  if (ago) parts.push(`latest dated ${ago}`);
  else if (glance.latestTransactionDate) parts.push(`latest dated ${glance.latestTransactionDate}`);
  if (glance.awaitingRulesCount > 0) parts.push(`${glance.awaitingRulesCount.toLocaleString("en-US")} awaiting rules`);
  return parts.join(" · ");
}
