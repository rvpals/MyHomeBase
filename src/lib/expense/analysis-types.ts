// Domain shapes for the Expense → Analysis section. Kept apart from types.ts so
// the analysis engine reads as one unit; everything is still exported through
// the module's index.ts.
//
// Money is cents throughout, like the rest of the module. Ratios are fractions
// (0.42 for 42%), and `undefined` where there is honestly no answer — a change
// from a zero base, a z-score over a flat history.

/** The lookbacks the timeframe selector offers. `1M` is a single month. */
export const ANALYSIS_TIMEFRAMES = ["1M", "3M", "6M", "12M", "YTD"] as const;

export type AnalysisTimeframe = (typeof ANALYSIS_TIMEFRAMES)[number];

/** What the caller asks for. Both parts optional; the resolver fills defaults. */
export interface AnalysisRequest {
  timeframe: AnalysisTimeframe;
  /** YYYY-MM — the last month of the period. Defaults to the last complete month. */
  anchorMonth?: string;
}

/** The months a request resolves to. */
export interface AnalysisPeriod {
  timeframe: AnalysisTimeframe;
  /** The last month of the period, YYYY-MM. */
  anchorMonth: string;
  /** Every month in the period, oldest first. Length 1 for `1M`. */
  months: string[];
  /** The 3 months immediately before the period, oldest first. */
  trailing3Months: string[];
  /** The 6 months immediately before the period, oldest first. */
  trailing6Months: string[];
  /** "Oct 2026", or "Jun 2026 – Nov 2026" for a multi-month period. */
  label: string;
}

/**
 * One category's or merchant's spend in the period against what came before.
 *
 * Every comparison is **per month**: a 6M period is compared as its monthly
 * average, so "6 months of dining vs a 3-month average" is never a 6-to-1 ratio.
 */
export interface SpendComparison {
  /** Category name ("" for uncategorised) or merchant group key. */
  key: string;
  /** What to show: the category name, or the merchant's tidied vendor name. */
  label: string;
  /** Net spend over the whole period. */
  periodTotalCents: number;
  /** `periodTotalCents` divided by the number of months in the period. */
  periodMonthlyAverageCents: number;
  /** Charges (amount > 0) in the period — refunds aren't purchases. */
  transactionCount: number;
  trailing3AverageCents: number;
  trailing6AverageCents: number;
  /** `periodMonthlyAverageCents - trailing3AverageCents`. */
  changeFrom3MonthCents: number;
  changeFrom6MonthCents: number;
  /** Undefined when the trailing average is zero or negative — no % from nothing. */
  changeFrom3MonthRatio: number | undefined;
  changeFrom6MonthRatio: number | undefined;
}

/** One point of a monthly series. */
export interface MonthlyAmount {
  month: string;
  /** "Aug 2026". */
  label: string;
  totalCents: number;
}

/** A category's spend over the trend window, with its velocity. */
export interface CategoryTrend {
  categoryName: string;
  /** Oldest first, gaps filled with zero. Up to 12 months ending at the anchor. */
  series: MonthlyAmount[];
  /** Anchor month minus the month before it — SQL's `x - LAG(x)`. */
  changeFromPreviousMonthCents: number;
  /** Best-fit slope over the last 6 months, cents per month. Undefined below 2 points. */
  slopeCentsPerMonth: number | undefined;
  /** A sustained rise: slope above the threshold with spend in most of the window. */
  isLifestyleCreep: boolean;
}

export type SpikeSeverity = "moderate" | "high";

/** A category-month that sits well above its own history. */
export interface CategorySpike {
  categoryName: string;
  month: string;
  amountCents: number;
  baselineMeanCents: number;
  baselineStandardDeviationCents: number;
  /** How many baseline months the mean and spread came from. */
  baselineMonthCount: number;
  zScore: number;
  severity: SpikeSeverity;
}

/** A single charge far larger than its category's usual charge. */
export interface TransactionOutlier {
  transactionId: number;
  transactionDate: string;
  description: string;
  /** Merchant group key — the drill-down target. */
  merchantKey: string;
  merchantLabel: string;
  categoryName: string;
  amountCents: number;
  baselineMeanCents: number;
  zScore: number;
  severity: SpikeSeverity;
}

/** One detected monthly recurring charge. */
export interface RecurringCharge {
  /** Stable id: merchant key plus the series' position within it. */
  id: string;
  merchantKey: string;
  merchantLabel: string;
  categoryName: string;
  /** Distinct months it was seen in. */
  monthCount: number;
  /** The usual day of the month it posts on (median). */
  typicalDayOfMonth: number;
  firstChargeDate: string;
  lastChargeDate: string;
  lastAmountCents: number;
  /** The charge before the last one. Always present: detection needs three. */
  previousAmountCents: number;
  /** `last - previous` when the price changed, else 0. */
  priceChangeCents: number;
  priceChangeRatio: number | undefined;
  /**
   * The charges before the last one already varied (a utility bill, not a
   * subscription). A change on such a series is its normal wobble, so it is never
   * reported as a price increase.
   */
  isVariableAmount: boolean;
  /** Still billing: last seen in the anchor month or the one before. */
  isActive: boolean;
}

export interface RecurringSummary {
  charges: RecurringCharge[];
  /** How many of `charges` are still billing. */
  activeCount: number;
  /** Sum of the latest amount of every *active* recurring charge. */
  monthlyBurnCents: number;
  annualBurnCents: number;
}

export type InsightSeverity = "info" | "warning" | "alert";

/** What kind of finding an insight reports. */
export type InsightCategory =
  | "spike"
  | "price-increase"
  | "lifestyle-creep"
  | "outlier"
  | "above-average"
  | "summary";

/** What an insight is about, so the view can link through to its transactions. */
export interface InsightSubject {
  kind: "category" | "merchant" | "overall";
  /** Category name or merchant group key; "" for overall. */
  key: string;
}

/** The numbers behind an insight, for the card's metric line. */
export interface InsightMetric {
  valueCents: number;
  baselineCents?: number;
  changeCents?: number;
  changeRatio?: number;
  zScore?: number;
}

/** One ranked plain-English finding. */
export interface Insight {
  /** Deterministic — the same data always yields the same ids. */
  id: string;
  /** Higher first. */
  priority: number;
  severity: InsightSeverity;
  category: InsightCategory;
  subject: InsightSubject;
  title: string;
  description: string;
  metric: InsightMetric;
}

/** The whole payload behind the Analysis screen and the CLI command. */
export interface ExpenseAnalysis {
  period: AnalysisPeriod;
  /** Months that hold any transaction, oldest first — the month picker's options. */
  availableMonths: string[];
  /** Net spend for the period. */
  periodTotalCents: number;
  /** `periodTotalCents` per month of the period — equal to it for `1M`. */
  periodMonthlyAverageCents: number;
  /** All spend per month over the trend window (up to 12 months ending at the anchor). */
  monthlyTotals: MonthlyAmount[];
  topCategories: SpendComparison[];
  topMerchants: SpendComparison[];
  categoryTrends: CategoryTrend[];
  categorySpikes: CategorySpike[];
  transactionOutliers: TransactionOutlier[];
  recurring: RecurringSummary;
  /** Every insight, highest priority first. The view shows the top few. */
  insights: Insight[];
}
