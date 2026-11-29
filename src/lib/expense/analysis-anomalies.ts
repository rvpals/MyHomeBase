// Spike and outlier detection by z-score.
//
// Two questions, one method:
// - **Category spikes** — is this month's spend in a category unusually high
//   against that category's own trailing months?
// - **Transaction outliers** — is this single charge unusually large against the
//   category's usual charge?
//
// Guards, each deliberately conservative so the digest doesn't cry wolf:
// - A baseline only counts months from the category's first spend onward. Months
//   before it existed aren't "zero spend", they're "no history" — counting them
//   would make every new category look like a spike.
// - Too little history (< 3 months, < 5 charges) yields nothing, not a guess.
// - A flat history (σ = 0) has no z-score; it is skipped, not divided by zero.
// - A rise under $25 is never flagged, however many σ it is: $3 → $9 is noise.

import { mean, sampleStandardDeviation, zScore } from "@/lib/shared/statistics";
import type { AnalysisPeriod, CategorySpike, SpikeSeverity, TransactionOutlier } from "./analysis-types";
import { monthsBefore } from "./analysis-period";
import type { MonthlyTotalsByKey } from "./analysis-spend";
import type { ExpenseTransaction } from "./types";
import { monthOf } from "./trends";
import { vendorGroupKey } from "./vendors";

/** z above this is a moderate spike. */
export const MODERATE_SPIKE_Z = 1.5;
/** z above this is a high spike. */
export const HIGH_SPIKE_Z = 2.0;
/** How many trailing months a baseline may reach back. */
export const SPIKE_BASELINE_MONTHS = 12;
/** Fewest baseline months a category-month spike needs. */
export const MIN_SPIKE_BASELINE_MONTHS = 3;
/** Fewest baseline charges a transaction outlier needs. */
export const MIN_OUTLIER_BASELINE_CHARGES = 5;
/** Smallest dollar rise above the mean worth flagging. */
export const MIN_SPIKE_DELTA_CENTS = 2500;
/** How many outliers the list keeps. */
export const OUTLIER_LIMIT = 20;

/** Maps a z-score to a severity, or undefined when it isn't a spike at all. */
export function spikeSeverity(z: number | undefined): SpikeSeverity | undefined {
  if (z === undefined) return undefined;
  if (z > HIGH_SPIKE_Z) return "high";
  if (z > MODERATE_SPIKE_Z) return "moderate";
  return undefined;
}

/** The earliest month a key has any non-zero total, or undefined. */
function firstActiveMonth(byMonth: Map<string, number>): string | undefined {
  let first: string | undefined;
  for (const [month, cents] of byMonth) {
    if (cents !== 0 && (first === undefined || month < first)) first = month;
  }
  return first;
}

/**
 * Every category-month inside the period that spikes against the category's own
 * trailing months (each month judged against the 12 before *it*). Highest z first.
 */
export function categorySpikes(byCategory: MonthlyTotalsByKey, period: AnalysisPeriod): CategorySpike[] {
  const spikes: CategorySpike[] = [];

  for (const [categoryName, byMonth] of byCategory) {
    const firstMonth = firstActiveMonth(byMonth);
    if (firstMonth === undefined) continue;

    for (const month of period.months) {
      const amountCents = byMonth.get(month) ?? 0;
      if (amountCents <= 0) continue;

      const baselineMonths = monthsBefore(month, SPIKE_BASELINE_MONTHS).filter((candidate) => candidate >= firstMonth);
      if (baselineMonths.length < MIN_SPIKE_BASELINE_MONTHS) continue;

      const baseline = baselineMonths.map((candidate) => byMonth.get(candidate) ?? 0);
      const baselineMean = mean(baseline) as number;
      const baselineSpread = sampleStandardDeviation(baseline);
      if (amountCents - baselineMean < MIN_SPIKE_DELTA_CENTS) continue;

      const z = zScore(amountCents, baselineMean, baselineSpread);
      const severity = spikeSeverity(z);
      if (z === undefined || severity === undefined) continue;

      spikes.push({
        categoryName,
        month,
        amountCents,
        baselineMeanCents: baselineMean,
        baselineStandardDeviationCents: baselineSpread as number,
        baselineMonthCount: baselineMonths.length,
        zScore: z,
        severity,
      });
    }
  }

  return spikes.sort(
    (left, right) =>
      right.zScore - left.zScore ||
      left.categoryName.localeCompare(right.categoryName) ||
      left.month.localeCompare(right.month),
  );
}

/**
 * Single charges in the period far above their category's usual charge over the
 * 12 months before the period. Refunds are never outliers. Highest z first.
 */
export function transactionOutliers(
  transactions: readonly ExpenseTransaction[],
  period: AnalysisPeriod,
  merchantLabels: ReadonlyMap<string, string>,
  limit = OUTLIER_LIMIT,
): TransactionOutlier[] {
  const periodMonths = new Set(period.months);
  const baselineMonths = new Set(monthsBefore(period.months[0], SPIKE_BASELINE_MONTHS));

  const baselineByCategory = new Map<string, number[]>();
  const candidates: ExpenseTransaction[] = [];
  for (const transaction of transactions) {
    if (transaction.amountCents <= 0) continue;
    const month = monthOf(transaction.transactionDate);
    if (month === undefined) continue;
    if (periodMonths.has(month)) candidates.push(transaction);
    else if (baselineMonths.has(month)) {
      const amounts = baselineByCategory.get(transaction.categoryName) ?? [];
      amounts.push(transaction.amountCents);
      baselineByCategory.set(transaction.categoryName, amounts);
    }
  }

  const outliers: TransactionOutlier[] = [];
  for (const transaction of candidates) {
    const baseline = baselineByCategory.get(transaction.categoryName) ?? [];
    if (baseline.length < MIN_OUTLIER_BASELINE_CHARGES) continue;

    const baselineMean = mean(baseline) as number;
    if (transaction.amountCents - baselineMean < MIN_SPIKE_DELTA_CENTS) continue;

    const z = zScore(transaction.amountCents, baselineMean, sampleStandardDeviation(baseline));
    const severity = spikeSeverity(z);
    if (z === undefined || severity === undefined) continue;

    const merchantKey = vendorGroupKey(transaction);
    outliers.push({
      transactionId: transaction.id,
      transactionDate: transaction.transactionDate,
      description: transaction.transactionDescription,
      merchantKey,
      merchantLabel: merchantLabels.get(merchantKey) ?? (merchantKey || transaction.transactionDescription),
      categoryName: transaction.categoryName,
      amountCents: transaction.amountCents,
      baselineMeanCents: baselineMean,
      zScore: z,
      severity,
    });
  }

  return outliers
    .sort((left, right) => right.zScore - left.zScore || left.transactionId - right.transactionId)
    .slice(0, limit);
}
