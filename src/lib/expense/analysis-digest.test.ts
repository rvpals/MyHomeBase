import { describe, expect, it } from "vitest";
import {
  aboveAverageInsight,
  buildInsights,
  formatWholeDollars,
  priceIncreaseInsight,
  spikeInsight,
  summaryInsight,
} from "./analysis-digest";
import { periodOf } from "./analysis-fixtures";
import type { CategorySpike, RecurringCharge, SpendComparison } from "./analysis-types";

const october = periodOf(["2026-10"], [], []);
october.label = "Oct 2026";

function comparison(overrides: Partial<SpendComparison> = {}): SpendComparison {
  return {
    key: "Dining Out",
    label: "Dining Out",
    periodTotalCents: 64000,
    periodMonthlyAverageCents: 64000,
    transactionCount: 12,
    trailing3AverageCents: 45000,
    trailing6AverageCents: 45000,
    changeFrom3MonthCents: 19000,
    changeFrom6MonthCents: 19000,
    changeFrom3MonthRatio: 19000 / 45000,
    changeFrom6MonthRatio: 19000 / 45000,
    ...overrides,
  };
}

function recurring(overrides: Partial<RecurringCharge> = {}): RecurringCharge {
  return {
    id: "NETFLIX#0",
    merchantKey: "NETFLIX",
    merchantLabel: "Netflix",
    categoryName: "Streaming",
    monthCount: 5,
    typicalDayOfMonth: 15,
    firstChargeDate: "2026-06-15",
    lastChargeDate: "2026-10-15",
    lastAmountCents: 2299,
    previousAmountCents: 1549,
    priceChangeCents: 750,
    priceChangeRatio: 750 / 1549,
    isVariableAmount: false,
    isActive: true,
    ...overrides,
  };
}

const spike: CategorySpike = {
  categoryName: "Travel",
  month: "2026-10",
  amountCents: 150000,
  baselineMeanCents: 40000,
  baselineStandardDeviationCents: 20000,
  baselineMonthCount: 12,
  zScore: 5.5,
  severity: "high",
};

describe("formatWholeDollars", () => {
  it("rounds to whole dollars", () => {
    expect(formatWholeDollars(64049)).toBe("$640");
    expect(formatWholeDollars(123456789)).toBe("$1,234,568");
  });
});

describe("aboveAverageInsight", () => {
  it("writes the spec's sentence for a single month", () => {
    const insight = aboveAverageInsight(comparison(), october);
    expect(insight?.description).toBe(
      "Dining Out is $640 in Oct 2026 — 42% ($190) higher than your 6-month average of $450.",
    );
    expect(insight?.severity).toBe("info");
  });

  it("is silent below 25% or below $50 a month", () => {
    expect(aboveAverageInsight(comparison({ changeFrom6MonthRatio: 0.2 }), october)).toBeUndefined();
    expect(
      aboveAverageInsight(comparison({ changeFrom6MonthRatio: 0.5, changeFrom6MonthCents: 4000 }), october),
    ).toBeUndefined();
  });

  it("is silent with no history to compare against", () => {
    expect(aboveAverageInsight(comparison({ changeFrom6MonthRatio: undefined }), october)).toBeUndefined();
  });
});

describe("priceIncreaseInsight", () => {
  it("writes the spec's sentence", () => {
    expect(priceIncreaseInsight(recurring())?.description).toBe(
      "Netflix increased from $15.49 to $22.99 (+48%). That's $90.00 more a year.",
    );
  });

  it("stays quiet for a variable bill, a lapsed charge or a price cut", () => {
    expect(priceIncreaseInsight(recurring({ isVariableAmount: true }))).toBeUndefined();
    expect(priceIncreaseInsight(recurring({ isActive: false }))).toBeUndefined();
    expect(priceIncreaseInsight(recurring({ priceChangeCents: -200 }))).toBeUndefined();
  });
});

describe("spikeInsight", () => {
  it("is an alert for a high spike and names the baseline", () => {
    const insight = spikeInsight(spike);
    expect(insight.severity).toBe("alert");
    expect(insight.description).toContain("$1,500 in Oct 2026");
    expect(insight.description).toContain("usual $400 a month");
  });
});

describe("summaryInsight", () => {
  it("says so when there's no history rather than inventing a percentage", () => {
    const insight = summaryInsight(comparison({ changeFrom6MonthRatio: undefined }), october);
    expect(insight.description).toContain("There isn't 6 months of earlier history");
  });
});

describe("buildInsights", () => {
  const input = {
    period: october,
    overall: comparison({ key: "", label: "All spending" }),
    topCategories: [comparison(), comparison({ key: "Travel", label: "Travel" })],
    categoryTrends: [],
    categorySpikes: [spike],
    transactionOutliers: [],
    recurringCharges: [recurring()],
  };

  it("ranks alerts above warnings above info, with the summary last", () => {
    const insights = buildInsights(input);
    expect(insights.map((insight) => insight.category)).toEqual([
      "spike",
      "price-increase",
      "above-average",
      "summary",
    ]);
  });

  it("doesn't also report a spiked category as above average", () => {
    const ids = buildInsights(input).map((insight) => insight.id);
    expect(ids).not.toContain("above-average:Travel");
    expect(ids).toContain("above-average:Dining Out");
  });

  it("is deterministic", () => {
    expect(buildInsights(input)).toEqual(buildInsights(input));
  });
});
