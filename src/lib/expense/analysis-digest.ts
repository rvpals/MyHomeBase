// The rule-based plain-English digest: maps the statistical findings to ranked
// insight cards. No model, no randomness — the same data always produces the same
// sentences, ids and order.
//
// Ranking is a severity band plus a capped magnitude bonus, so every alert
// outranks every warning, and within a band a bigger finding sits higher:
//   alert 300–399 · warning 200–299 · info 100–199 · summary 50

import { formatCents } from "@/lib/shared/money";
import type {
  AnalysisPeriod,
  CategorySpike,
  CategoryTrend,
  Insight,
  InsightSeverity,
  RecurringCharge,
  SpendComparison,
  TransactionOutlier,
} from "./analysis-types";
import { SLOPE_WINDOW_MONTHS } from "./analysis-trends";
import { UNCATEGORISED_TREND_LABEL, monthLabel } from "./trends";

/** An above-average category must be at least this much higher… */
export const ABOVE_AVERAGE_MIN_RATIO = 0.25;
/** …and at least this many dollars higher per month, to make the digest. */
export const ABOVE_AVERAGE_MIN_CENTS = 5000;

const SEVERITY_BASE: Record<InsightSeverity, number> = { alert: 300, warning: 200, info: 100 };
const SUMMARY_PRIORITY = 50;
const MAX_BONUS = 99;

/** Priority within a severity band, the bonus capped so bands never overlap. */
function priorityFor(severity: InsightSeverity, bonus: number): number {
  return SEVERITY_BASE[severity] + Math.max(0, Math.min(MAX_BONUS, Math.round(bonus)));
}

/** "$640" — averages are fractional cents, and the cents are noise in a sentence. */
export function formatWholeDollars(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
  }).format(Math.round(cents / 100));
}

/** "42%" from 0.42. */
export function formatPercent(ratio: number): string {
  return `${Math.round(ratio * 100)}%`;
}

function categoryLabel(categoryName: string): string {
  return categoryName === "" ? UNCATEGORISED_TREND_LABEL : categoryName;
}

/** A category-month that spiked. High → alert, moderate → warning. */
export function spikeInsight(spike: CategorySpike): Insight {
  const severity: InsightSeverity = spike.severity === "high" ? "alert" : "warning";
  const label = categoryLabel(spike.categoryName);
  const change = spike.amountCents - spike.baselineMeanCents;
  const ratio = spike.baselineMeanCents > 0 ? change / spike.baselineMeanCents : undefined;
  const ratioText = ratio === undefined ? "" : `${formatPercent(ratio)} (${formatWholeDollars(change)}) `;
  return {
    id: `spike:${spike.categoryName}:${spike.month}`,
    priority: priorityFor(severity, spike.zScore * 15),
    severity,
    category: "spike",
    subject: { kind: "category", key: spike.categoryName },
    title: `${label} spiked in ${monthLabel(spike.month)}`,
    description:
      `${label} was ${formatWholeDollars(spike.amountCents)} in ${monthLabel(spike.month)} — ` +
      `${ratioText}above its usual ${formatWholeDollars(spike.baselineMeanCents)} a month ` +
      `(${spike.zScore.toFixed(1)}σ over ${spike.baselineMonthCount} months).`,
    metric: {
      valueCents: spike.amountCents,
      baselineCents: spike.baselineMeanCents,
      changeCents: change,
      changeRatio: ratio,
      zScore: spike.zScore,
    },
  };
}

/** A stable-priced active subscription that went up. Undefined otherwise. */
export function priceIncreaseInsight(charge: RecurringCharge): Insight | undefined {
  if (!charge.isActive || charge.isVariableAmount || charge.priceChangeCents <= 0) return undefined;
  const ratio = charge.priceChangeRatio ?? 0;
  return {
    id: `price-increase:${charge.id}`,
    priority: priorityFor("warning", ratio * 100),
    severity: "warning",
    category: "price-increase",
    subject: { kind: "merchant", key: charge.merchantKey },
    title: `${charge.merchantLabel} raised its price`,
    description:
      `${charge.merchantLabel} increased from ${formatCents(charge.previousAmountCents)} to ` +
      `${formatCents(charge.lastAmountCents)} (+${formatPercent(ratio)}). ` +
      `That's ${formatCents(charge.priceChangeCents * 12)} more a year.`,
    metric: {
      valueCents: charge.lastAmountCents,
      baselineCents: charge.previousAmountCents,
      changeCents: charge.priceChangeCents,
      changeRatio: charge.priceChangeRatio,
    },
  };
}

/** A category rising steadily over the slope window. Undefined otherwise. */
export function lifestyleCreepInsight(trend: CategoryTrend): Insight | undefined {
  if (!trend.isLifestyleCreep || trend.slopeCentsPerMonth === undefined) return undefined;
  const window = trend.series.slice(-SLOPE_WINDOW_MONTHS);
  const first = window[0];
  const last = window[window.length - 1];
  const label = categoryLabel(trend.categoryName);
  return {
    id: `lifestyle-creep:${trend.categoryName}`,
    priority: priorityFor("warning", trend.slopeCentsPerMonth / 100),
    severity: "warning",
    category: "lifestyle-creep",
    subject: { kind: "category", key: trend.categoryName },
    title: `${label} keeps creeping up`,
    description:
      `${label} has risen about ${formatWholeDollars(trend.slopeCentsPerMonth)} a month over the last ` +
      `${window.length} months, from ${formatWholeDollars(first.totalCents)} in ${first.label} ` +
      `to ${formatWholeDollars(last.totalCents)} in ${last.label}.`,
    metric: {
      valueCents: last.totalCents,
      baselineCents: first.totalCents,
      changeCents: last.totalCents - first.totalCents,
    },
  };
}

/** One unusually large charge. High → warning, moderate → info. */
export function outlierInsight(outlier: TransactionOutlier): Insight {
  const severity: InsightSeverity = outlier.severity === "high" ? "warning" : "info";
  const multiple = outlier.baselineMeanCents > 0 ? outlier.amountCents / outlier.baselineMeanCents : undefined;
  const label = categoryLabel(outlier.categoryName);
  const comparison =
    multiple === undefined
      ? `well above your usual ${label} charge`
      : `${multiple.toFixed(1)}× your usual ${label} charge (${formatWholeDollars(outlier.baselineMeanCents)})`;
  return {
    id: `outlier:${outlier.transactionId}`,
    priority: priorityFor(severity, outlier.zScore * 10),
    severity,
    category: "outlier",
    subject: { kind: "merchant", key: outlier.merchantKey },
    title: `Large charge at ${outlier.merchantLabel}`,
    description:
      `A ${formatCents(outlier.amountCents)} charge at ${outlier.merchantLabel} on ` +
      `${outlier.transactionDate} is ${comparison}.`,
    metric: {
      valueCents: outlier.amountCents,
      baselineCents: outlier.baselineMeanCents,
      changeCents: outlier.amountCents - outlier.baselineMeanCents,
      zScore: outlier.zScore,
    },
  };
}

/** How the period is named in a sentence: "in Oct 2026" or "a month over …". */
function periodPhrase(period: AnalysisPeriod): { amountSuffix: string; when: string } {
  return period.months.length === 1
    ? { amountSuffix: "", when: `in ${period.label}` }
    : { amountSuffix: " a month", when: `on average over ${period.label}` };
}

/** A category well above its 6-month average. Undefined when it isn't. */
export function aboveAverageInsight(comparison: SpendComparison, period: AnalysisPeriod): Insight | undefined {
  const ratio = comparison.changeFrom6MonthRatio;
  if (ratio === undefined || ratio < ABOVE_AVERAGE_MIN_RATIO) return undefined;
  if (comparison.changeFrom6MonthCents < ABOVE_AVERAGE_MIN_CENTS) return undefined;
  const label = categoryLabel(comparison.key);
  const { amountSuffix, when } = periodPhrase(period);
  return {
    id: `above-average:${comparison.key}`,
    priority: priorityFor("info", comparison.changeFrom6MonthCents / 1000),
    severity: "info",
    category: "above-average",
    subject: { kind: "category", key: comparison.key },
    title: `${label} is above average`,
    description:
      `${label} is ${formatWholeDollars(comparison.periodMonthlyAverageCents)}${amountSuffix} ${when} — ` +
      `${formatPercent(ratio)} (${formatWholeDollars(comparison.changeFrom6MonthCents)}) higher than ` +
      `your 6-month average of ${formatWholeDollars(comparison.trailing6AverageCents)}.`,
    metric: {
      valueCents: comparison.periodMonthlyAverageCents,
      baselineCents: comparison.trailing6AverageCents,
      changeCents: comparison.changeFrom6MonthCents,
      changeRatio: ratio,
    },
  };
}

/** The one-line headline: total spend against the 6 months before. Always present. */
export function summaryInsight(overall: SpendComparison, period: AnalysisPeriod): Insight {
  const { amountSuffix, when } = periodPhrase(period);
  const ratio = overall.changeFrom6MonthRatio;
  const spent = `You spent ${formatWholeDollars(overall.periodMonthlyAverageCents)}${amountSuffix} ${when}`;
  const description =
    ratio === undefined
      ? `${spent}. There isn't 6 months of earlier history to compare it with yet.`
      : `${spent} — ${formatPercent(Math.abs(ratio))} ${ratio >= 0 ? "more" : "less"} than your ` +
        `6-month average of ${formatWholeDollars(overall.trailing6AverageCents)}.`;
  return {
    id: "summary",
    priority: SUMMARY_PRIORITY,
    severity: "info",
    category: "summary",
    subject: { kind: "overall", key: "" },
    title: `Spending ${when}`,
    description,
    metric: {
      valueCents: overall.periodMonthlyAverageCents,
      baselineCents: overall.trailing6AverageCents,
      changeCents: overall.changeFrom6MonthCents,
      changeRatio: ratio,
    },
  };
}

/** Everything the digest reads. */
export interface DigestInput {
  period: AnalysisPeriod;
  overall: SpendComparison;
  topCategories: readonly SpendComparison[];
  categoryTrends: readonly CategoryTrend[];
  categorySpikes: readonly CategorySpike[];
  transactionOutliers: readonly TransactionOutlier[];
  recurringCharges: readonly RecurringCharge[];
}

/**
 * Every insight, highest priority first (ties by id, so the order is stable).
 *
 * A category already reported as a spike isn't also reported as "above
 * average" — that would be the same finding said twice, the weaker way.
 */
export function buildInsights(input: DigestInput): Insight[] {
  const insights: Insight[] = [];

  for (const spike of input.categorySpikes) insights.push(spikeInsight(spike));
  const spikedCategories = new Set(input.categorySpikes.map((spike) => spike.categoryName));

  for (const charge of input.recurringCharges) {
    const insight = priceIncreaseInsight(charge);
    if (insight) insights.push(insight);
  }
  for (const trend of input.categoryTrends) {
    const insight = lifestyleCreepInsight(trend);
    if (insight) insights.push(insight);
  }
  for (const outlier of input.transactionOutliers) insights.push(outlierInsight(outlier));
  for (const comparison of input.topCategories) {
    if (spikedCategories.has(comparison.key)) continue;
    const insight = aboveAverageInsight(comparison, input.period);
    if (insight) insights.push(insight);
  }
  insights.push(summaryInsight(input.overall, input.period));

  return insights.sort((left, right) => right.priority - left.priority || left.id.localeCompare(right.id));
}
