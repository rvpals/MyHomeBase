// Recurring-charge (subscription) detection and price-creep flags.
//
// A charge series is **monthly recurring** when, for one merchant:
// - it appears in at least 3 distinct calendar months, at most once per month;
// - no more than one month is skipped between appearances;
// - every charge posts within ±4 days of the series' usual day of the month
//   (measured around the month's end, so the 30th and the 2nd are 2 days apart).
//
// Merchants are grouped by `vendorGroupKey`, which already strips processor
// prefixes (`SQ *`, `TST*`), order references (`*2A3B…`) and store numbers. One
// merchant can bill several subscriptions ("APPLE.COM/BILL" for iCloud and for
// Music). When a merchant charges more than once in the same month its charges
// are split by amount into separate series first; a coffee shop visited weekly
// then fails the once-a-month rule in every series, which is the right answer.
//
// Everything is judged as of the anchor month — charges after it are ignored —
// so picking an older month shows the subscriptions you had then.

import { mean, sampleStandardDeviation } from "@/lib/shared/statistics";
import type { RecurringCharge, RecurringSummary } from "./analysis-types";
import type { ExpenseTransaction } from "./types";
import { monthOf, previousMonthOf } from "./trends";
import { vendorGroupKey } from "./vendors";

export const MIN_RECURRING_MONTHS = 3;
export const RECURRING_DAY_TOLERANCE = 4;
/** Two amounts more than 25% apart belong to different series of one merchant. */
export const AMOUNT_SERIES_GAP_RATIO = 0.25;
/** Prior charges varying by more than this (coefficient of variation) are a variable bill. */
export const VARIABLE_AMOUNT_RATIO = 0.05;
/** A change smaller than this is rounding or tax, not a price change. */
export const MIN_PRICE_CHANGE_CENTS = 25;

/** A dated charge, pre-parsed once. */
interface Charge {
  transaction: ExpenseTransaction;
  month: string;
  day: number;
}

/** Months since year 0 — makes "how many months apart" a subtraction. */
function monthIndex(month: string): number {
  return Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1;
}

/** Distance between two days of the month, wrapping at a 30-day month. */
export function dayOfMonthDistance(left: number, right: number): number {
  const direct = Math.abs(left - right);
  return Math.min(direct, 30 - direct);
}

/** The middle value (lower middle for an even count — a whole day). */
function medianDay(days: number[]): number {
  const sorted = [...days].sort((left, right) => left - right);
  return sorted[Math.floor((sorted.length - 1) / 2)];
}

/**
 * Splits one merchant's charges into series. Only a merchant that charges more
 * than once in some month is split — otherwise one series keeps a real price
 * increase (15.49 → 22.99) in the series it belongs to.
 */
export function splitMerchantSeries<T extends { month: string; transaction: ExpenseTransaction }>(
  charges: T[],
): T[][] {
  const months = new Set(charges.map((charge) => charge.month));
  if (months.size === charges.length) return [charges];

  const byAmount = [...charges].sort(
    (left, right) => left.transaction.amountCents - right.transaction.amountCents,
  );
  const series: T[][] = [];
  let current: T[] = [];
  for (const charge of byAmount) {
    const previous = current[current.length - 1];
    if (
      previous &&
      charge.transaction.amountCents > previous.transaction.amountCents * (1 + AMOUNT_SERIES_GAP_RATIO)
    ) {
      series.push(current);
      current = [];
    }
    current.push(charge);
  }
  if (current.length > 0) series.push(current);
  return series;
}

/** Whether a date-ordered series meets the monthly-recurring rules. */
function isMonthlyRecurring(series: Charge[]): boolean {
  const months = series.map((charge) => charge.month);
  if (new Set(months).size !== series.length) return false;
  if (series.length < MIN_RECURRING_MONTHS) return false;

  for (let index = 1; index < months.length; index++) {
    if (monthIndex(months[index]) - monthIndex(months[index - 1]) > 2) return false;
  }

  const typical = medianDay(series.map((charge) => charge.day));
  return series.every((charge) => dayOfMonthDistance(charge.day, typical) <= RECURRING_DAY_TOLERANCE);
}

/** Builds the summary row for one recurring series (date-ordered, ≥ 3 charges). */
function toRecurringCharge(
  id: string,
  merchantKey: string,
  merchantLabel: string,
  series: Charge[],
  anchorMonth: string,
): RecurringCharge {
  const last = series[series.length - 1];
  const previous = series[series.length - 2];
  const lastAmountCents = last.transaction.amountCents;
  const previousAmountCents = previous.transaction.amountCents;

  const priorAmounts = series.slice(0, -1).map((charge) => charge.transaction.amountCents);
  const priorMean = mean(priorAmounts) as number;
  const priorSpread = sampleStandardDeviation(priorAmounts) ?? 0;
  const isVariableAmount = priorMean > 0 && priorSpread / priorMean > VARIABLE_AMOUNT_RATIO;

  const rawChange = lastAmountCents - previousAmountCents;
  const priceChangeCents = Math.abs(rawChange) < MIN_PRICE_CHANGE_CENTS ? 0 : rawChange;

  const activeFrom = previousMonthOf(anchorMonth) ?? anchorMonth;

  return {
    id,
    merchantKey,
    merchantLabel,
    categoryName: last.transaction.categoryName,
    monthCount: series.length,
    typicalDayOfMonth: medianDay(series.map((charge) => charge.day)),
    firstChargeDate: series[0].transaction.transactionDate,
    lastChargeDate: last.transaction.transactionDate,
    lastAmountCents,
    previousAmountCents,
    priceChangeCents,
    priceChangeRatio: priceChangeCents === 0 ? undefined : priceChangeCents / previousAmountCents,
    isVariableAmount,
    isActive: last.month >= activeFrom,
  };
}

/**
 * Every monthly recurring charge as of `anchorMonth`, active ones first and then
 * by amount, plus the burn rate of the active ones.
 */
export function detectRecurringCharges(
  transactions: readonly ExpenseTransaction[],
  anchorMonth: string,
  merchantLabels: ReadonlyMap<string, string>,
): RecurringSummary {
  const byMerchant = new Map<string, Charge[]>();
  for (const transaction of transactions) {
    if (transaction.amountCents <= 0) continue;
    const month = monthOf(transaction.transactionDate);
    if (month === undefined || month > anchorMonth) continue;
    const key = vendorGroupKey(transaction);
    if (key === "") continue;
    const charges = byMerchant.get(key) ?? [];
    charges.push({ transaction, month, day: Number(transaction.transactionDate.slice(8, 10)) });
    byMerchant.set(key, charges);
  }

  const charges: RecurringCharge[] = [];
  for (const [merchantKey, merchantCharges] of byMerchant) {
    const label = merchantLabels.get(merchantKey) ?? merchantKey;
    splitMerchantSeries(merchantCharges).forEach((series, index) => {
      const ordered = [...series].sort(
        (left, right) =>
          left.transaction.transactionDate.localeCompare(right.transaction.transactionDate) ||
          left.transaction.id - right.transaction.id,
      );
      if (isMonthlyRecurring(ordered)) {
        charges.push(toRecurringCharge(`${merchantKey}#${index}`, merchantKey, label, ordered, anchorMonth));
      }
    });
  }

  charges.sort(
    (left, right) =>
      Number(right.isActive) - Number(left.isActive) ||
      right.lastAmountCents - left.lastAmountCents ||
      left.id.localeCompare(right.id),
  );

  const active = charges.filter((charge) => charge.isActive);
  const monthlyBurnCents = active.reduce((sum, charge) => sum + charge.lastAmountCents, 0);

  return { charges, activeCount: active.length, monthlyBurnCents, annualBurnCents: monthlyBurnCents * 12 };
}
