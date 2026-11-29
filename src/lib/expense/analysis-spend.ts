// Top categories and merchants for an Analysis period, each compared with the
// trailing 3- and 6-month averages before the period.
//
// Totals are net (a refund reduces its month), matching every other total in the
// module. Ranking keeps only keys whose period total is positive: a merchant that
// only ever refunded you isn't a top spender.

import type { AnalysisPeriod, SpendComparison } from "./analysis-types";
import type { ExpenseTransaction } from "./types";
import { monthOf } from "./trends";
import { vendorGroupKey } from "./vendors";

/** How many rows each ranked list keeps. */
export const TOP_SPEND_LIMIT = 10;

/** key → month → net cents. The one rollup every analysis step reads. */
export type MonthlyTotalsByKey = Map<string, Map<string, number>>;

/**
 * Net spend per key per calendar month, in one pass. Undatable rows are skipped,
 * like `monthlyTotals`.
 */
export function monthlyTotalsByKey(
  transactions: readonly ExpenseTransaction[],
  keyOf: (transaction: ExpenseTransaction) => string,
): MonthlyTotalsByKey {
  const totals: MonthlyTotalsByKey = new Map();
  for (const transaction of transactions) {
    const month = monthOf(transaction.transactionDate);
    if (month === undefined) continue;
    const key = keyOf(transaction);
    let byMonth = totals.get(key);
    if (!byMonth) {
      byMonth = new Map();
      totals.set(key, byMonth);
    }
    byMonth.set(month, (byMonth.get(month) ?? 0) + transaction.amountCents);
  }
  return totals;
}

/** Sum of a key's totals over the given months; a missing month counts as zero. */
export function sumOverMonths(byMonth: Map<string, number> | undefined, months: readonly string[]): number {
  if (!byMonth) return 0;
  let sum = 0;
  for (const month of months) sum += byMonth.get(month) ?? 0;
  return sum;
}

/** Average per month over the given months, zeros included. */
function averageOverMonths(byMonth: Map<string, number> | undefined, months: readonly string[]): number {
  return months.length === 0 ? 0 : sumOverMonths(byMonth, months) / months.length;
}

/** Change as a fraction of the baseline, or undefined from a zero/negative base. */
export function changeRatio(current: number, baseline: number): number | undefined {
  return baseline > 0 ? (current - baseline) / baseline : undefined;
}

/** One key's period figures against its trailing windows. */
export function compareWithTrailing(
  key: string,
  label: string,
  byMonth: Map<string, number> | undefined,
  period: AnalysisPeriod,
  transactionCount: number,
): SpendComparison {
  const periodTotalCents = sumOverMonths(byMonth, period.months);
  const periodMonthlyAverageCents = periodTotalCents / period.months.length;
  const trailing3AverageCents = averageOverMonths(byMonth, period.trailing3Months);
  const trailing6AverageCents = averageOverMonths(byMonth, period.trailing6Months);
  return {
    key,
    label,
    periodTotalCents,
    periodMonthlyAverageCents,
    transactionCount,
    trailing3AverageCents,
    trailing6AverageCents,
    changeFrom3MonthCents: periodMonthlyAverageCents - trailing3AverageCents,
    changeFrom6MonthCents: periodMonthlyAverageCents - trailing6AverageCents,
    changeFrom3MonthRatio: changeRatio(periodMonthlyAverageCents, trailing3AverageCents),
    changeFrom6MonthRatio: changeRatio(periodMonthlyAverageCents, trailing6AverageCents),
  };
}

/** Charges (amount > 0) per key inside the period's months. */
function chargeCountsInPeriod(
  transactions: readonly ExpenseTransaction[],
  keyOf: (transaction: ExpenseTransaction) => string,
  periodMonths: ReadonlySet<string>,
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const transaction of transactions) {
    if (transaction.amountCents <= 0) continue;
    const month = monthOf(transaction.transactionDate);
    if (month === undefined || !periodMonths.has(month)) continue;
    const key = keyOf(transaction);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

/** Ranks every key by period spend, biggest first, positives only. */
function rankByPeriodSpend(
  totals: MonthlyTotalsByKey,
  counts: Map<string, number>,
  labelOf: (key: string) => string,
  period: AnalysisPeriod,
  limit: number,
): SpendComparison[] {
  const rows: SpendComparison[] = [];
  for (const [key, byMonth] of totals) {
    const comparison = compareWithTrailing(key, labelOf(key), byMonth, period, counts.get(key) ?? 0);
    if (comparison.periodTotalCents > 0) rows.push(comparison);
  }
  return rows
    .sort((left, right) => right.periodTotalCents - left.periodTotalCents || left.key.localeCompare(right.key))
    .slice(0, limit);
}

/** The biggest categories in the period. Uncategorised rows rank under "". */
export function topCategorySpend(
  transactions: readonly ExpenseTransaction[],
  period: AnalysisPeriod,
  limit = TOP_SPEND_LIMIT,
): SpendComparison[] {
  const keyOf = (transaction: ExpenseTransaction) => transaction.categoryName;
  return rankByPeriodSpend(
    monthlyTotalsByKey(transactions, keyOf),
    chargeCountsInPeriod(transactions, keyOf, new Set(period.months)),
    (key) => key,
    period,
    limit,
  );
}

/**
 * The display name for each merchant key: the tidied vendor when any row in the
 * group carries one, else the derived key itself. Same rule as the grouped view.
 */
export function merchantLabels(transactions: readonly ExpenseTransaction[]): Map<string, string> {
  const labels = new Map<string, string>();
  for (const transaction of transactions) {
    const key = vendorGroupKey(transaction);
    const vendor = transaction.vendor.trim();
    const existing = labels.get(key);
    // A tidied name beats the derived key, whichever row came first; the first
    // tidied name seen wins over later ones so the label doesn't flicker.
    if (existing === undefined || (existing === key && vendor !== "")) {
      labels.set(key, vendor !== "" ? vendor : key);
    }
  }
  return labels;
}

/**
 * The biggest merchants in the period, grouped by `vendorGroupKey` (which strips
 * processor prefixes, order references and store numbers). Rows with no usable
 * brand at all are left out rather than pooled into one fake merchant.
 */
export function topMerchantSpend(
  transactions: readonly ExpenseTransaction[],
  period: AnalysisPeriod,
  limit = TOP_SPEND_LIMIT,
): SpendComparison[] {
  const branded = transactions.filter((transaction) => vendorGroupKey(transaction) !== "");
  const labels = merchantLabels(branded);
  return rankByPeriodSpend(
    monthlyTotalsByKey(branded, vendorGroupKey),
    chargeCountsInPeriod(branded, vendorGroupKey, new Set(period.months)),
    (key) => labels.get(key) ?? key,
    period,
    limit,
  );
}
