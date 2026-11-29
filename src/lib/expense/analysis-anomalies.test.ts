import { describe, expect, it } from "vitest";
import { categorySpikes, spikeSeverity, transactionOutliers } from "./analysis-anomalies";
import { charge, monthlyCharges, periodOf } from "./analysis-fixtures";
import { monthlyTotalsByKey } from "./analysis-spend";
import type { ExpenseTransaction } from "./types";

const october = periodOf(["2026-10"], [], []);

function byCategory(rows: ExpenseTransaction[]) {
  return monthlyTotalsByKey(rows, (transaction) => transaction.categoryName);
}

describe("spikeSeverity", () => {
  it("maps z to moderate above 1.5 and high above 2.0", () => {
    expect(spikeSeverity(1.5)).toBeUndefined();
    expect(spikeSeverity(1.6)).toBe("moderate");
    expect(spikeSeverity(2.0)).toBe("moderate");
    expect(spikeSeverity(2.1)).toBe("high");
    expect(spikeSeverity(undefined)).toBeUndefined();
  });
});

describe("categorySpikes", () => {
  // Baseline Apr–Sep around $450 with some spread (mean 450, σ ≈ 31.6).
  const baseline = monthlyCharges("2026-04", 10, [42000, 48000, 45000, 41000, 49000, 45000], {
    categoryName: "Dining",
  });

  it("flags a high spike against the category's own history", () => {
    const rows = [...baseline, charge("2026-10-10", 64000, { categoryName: "Dining" })];
    const [spike] = categorySpikes(byCategory(rows), october);
    expect(spike.categoryName).toBe("Dining");
    expect(spike.severity).toBe("high");
    expect(spike.baselineMeanCents).toBe(45000);
    expect(spike.baselineMonthCount).toBe(6);
    expect(spike.zScore).toBeGreaterThan(2);
  });

  it("flags nothing for a normal month", () => {
    const rows = [...baseline, charge("2026-10-10", 46000, { categoryName: "Dining" })];
    expect(categorySpikes(byCategory(rows), october)).toEqual([]);
  });

  it("skips a flat history instead of dividing by a zero spread", () => {
    const flat = monthlyCharges("2026-04", 10, [1000, 1000, 1000, 1000, 1000, 1000, 9000], {
      categoryName: "Streaming",
    });
    expect(categorySpikes(byCategory(flat), october)).toEqual([]);
  });

  it("needs three months of the category's own history", () => {
    // Two months of history, then a jump: too little to judge.
    const young = monthlyCharges("2026-08", 10, [1000, 1200, 50000], { categoryName: "Pets" });
    expect(categorySpikes(byCategory(young), october)).toEqual([]);
  });

  it("does not count months before a category existed as zero spend", () => {
    // Three months of history (mean $330, σ $30), then $360: z = 1.0, no spike.
    // Counting the nine empty months before July as zeros would drag the mean
    // to ~$83 and make the same month a moderate spike (z ≈ 1.85).
    const rows = monthlyCharges("2026-07", 10, [30000, 36000, 33000, 36000], { categoryName: "Kids" });
    expect(categorySpikes(byCategory(rows), october)).toEqual([]);
  });

  it("ignores a statistically large rise worth under $25", () => {
    const tiny = monthlyCharges("2026-04", 10, [300, 310, 290, 300, 305, 295, 1500], { categoryName: "Fees" });
    expect(categorySpikes(byCategory(tiny), october)).toEqual([]);
  });

  it("never flags a month that nets to a refund", () => {
    const rows = [...baseline, charge("2026-10-10", -20000, { categoryName: "Dining" })];
    expect(categorySpikes(byCategory(rows), october)).toEqual([]);
  });
});

describe("transactionOutliers", () => {
  // Ten ordinary electronics charges over the year before October.
  const usual = monthlyCharges("2025-11", 5, [2500, 3000, 2800, 3200, 2700, 3100, 2900, 3000, 2600, 3300], {
    categoryName: "Electronics",
    transactionDescription: "BEST BUY #1234",
  });

  it("flags a single charge far above the category's usual charge", () => {
    const big = charge("2026-10-14", 120000, {
      categoryName: "Electronics",
      transactionDescription: "BEST BUY #1234",
    });
    const [outlier] = transactionOutliers([...usual, big], october, new Map([["BEST", "Best Buy"]]));
    expect(outlier.transactionId).toBe(big.id);
    expect(outlier.severity).toBe("high");
    expect(outlier.merchantKey).toBe("BEST");
    expect(outlier.merchantLabel).toBe("Best Buy");
  });

  it("never treats a refund as an outlier", () => {
    const refund = charge("2026-10-14", -120000, { categoryName: "Electronics" });
    expect(transactionOutliers([...usual, refund], october, new Map())).toEqual([]);
  });

  it("needs five baseline charges in the category", () => {
    const few = usual.slice(0, 4);
    const big = charge("2026-10-14", 120000, { categoryName: "Electronics" });
    expect(transactionOutliers([...few, big], october, new Map())).toEqual([]);
  });
});
