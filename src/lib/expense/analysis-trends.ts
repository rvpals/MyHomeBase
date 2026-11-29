// Multi-month category trends for the Analysis section: each category's monthly
// series, its month-over-month change, and its spend velocity (least-squares
// slope) — the signal behind "lifestyle creep".
//
// The series are computed in TypeScript from one rollup rather than with SQL
// `LAG()`: month bucketing here is string arithmetic on purpose (see trends.ts),
// and the slope has to be computed in code anyway.

import { linearRegressionSlope } from "@/lib/shared/statistics";
import type { CategoryTrend, MonthlyAmount } from "./analysis-types";
import { monthsEndingAt } from "./analysis-period";
import type { MonthlyTotalsByKey } from "./analysis-spend";
import { monthLabel } from "./trends";

/** How far back the trend series reach. */
export const TREND_WINDOW_MONTHS = 12;

/** How many recent months the velocity is fitted over. */
export const SLOPE_WINDOW_MONTHS = 6;

/** A rise of more than $15/month sustained over the slope window is creep. */
export const LIFESTYLE_CREEP_SLOPE_CENTS = 1500;

/**
 * Months of the slope window that must carry spend for a rise to count as
 * sustained. Without it, one big month at the end of five empty ones fits a
 * steep line — that's a spike, which the anomaly detector reports instead.
 */
export const LIFESTYLE_CREEP_MIN_ACTIVE_MONTHS = 4;

/** A key's totals laid out over the given months, zeros filling the gaps. */
export function seriesOver(byMonth: Map<string, number> | undefined, months: readonly string[]): MonthlyAmount[] {
  return months.map((month) => ({ month, label: monthLabel(month), totalCents: byMonth?.get(month) ?? 0 }));
}

/** Total spend per month over the trend window ending at the anchor. */
export function overallMonthlySeries(
  byCategory: MonthlyTotalsByKey,
  anchorMonth: string,
  windowMonths = TREND_WINDOW_MONTHS,
): MonthlyAmount[] {
  const combined = new Map<string, number>();
  for (const byMonth of byCategory.values()) {
    for (const [month, cents] of byMonth) combined.set(month, (combined.get(month) ?? 0) + cents);
  }
  return seriesOver(combined, monthsEndingAt(anchorMonth, windowMonths));
}

/** Whether a slope over these values is a sustained rise rather than a blip. */
export function isLifestyleCreep(values: readonly number[], slope: number | undefined): boolean {
  if (slope === undefined || slope <= LIFESTYLE_CREEP_SLOPE_CENTS) return false;
  const activeMonths = values.filter((value) => value > 0).length;
  return activeMonths >= LIFESTYLE_CREEP_MIN_ACTIVE_MONTHS;
}

/**
 * One trend per category with any spend in the window, biggest anchor-month
 * spend first (ties by name, so the order is deterministic).
 */
export function categoryTrends(
  byCategory: MonthlyTotalsByKey,
  anchorMonth: string,
  windowMonths = TREND_WINDOW_MONTHS,
): CategoryTrend[] {
  const months = monthsEndingAt(anchorMonth, windowMonths);
  const trends: CategoryTrend[] = [];

  for (const [categoryName, byMonth] of byCategory) {
    const series = seriesOver(byMonth, months);
    if (series.every((point) => point.totalCents === 0)) continue;

    const slopeValues = series.slice(-SLOPE_WINDOW_MONTHS).map((point) => point.totalCents);
    const slope = linearRegressionSlope(slopeValues);
    const last = series[series.length - 1]?.totalCents ?? 0;
    const previous = series[series.length - 2]?.totalCents ?? 0;

    trends.push({
      categoryName,
      series,
      changeFromPreviousMonthCents: last - previous,
      slopeCentsPerMonth: slope,
      isLifestyleCreep: isLifestyleCreep(slopeValues, slope),
    });
  }

  return trends.sort((left, right) => {
    const leftLast = left.series[left.series.length - 1].totalCents;
    const rightLast = right.series[right.series.length - 1].totalCents;
    return rightLast - leftLast || left.categoryName.localeCompare(right.categoryName);
  });
}
