import { describe, expect, it } from "vitest";
import { monthlyCharges } from "./analysis-fixtures";
import { monthlyTotalsByKey } from "./analysis-spend";
import { categoryTrends, isLifestyleCreep, overallMonthlySeries } from "./analysis-trends";
import type { ExpenseTransaction } from "./types";

function byCategory(rows: ExpenseTransaction[]) {
  return monthlyTotalsByKey(rows, (transaction) => transaction.categoryName);
}

describe("categoryTrends", () => {
  it("fits the velocity over the last 6 months and flags a sustained rise", () => {
    // $400 rising by $20 a month for six months.
    const rows = monthlyCharges("2026-05", 3, [40000, 42000, 44000, 46000, 48000, 50000], {
      categoryName: "Groceries",
    });
    const [trend] = categoryTrends(byCategory(rows), "2026-10");
    expect(trend.slopeCentsPerMonth).toBeCloseTo(2000);
    expect(trend.isLifestyleCreep).toBe(true);
    expect(trend.changeFromPreviousMonthCents).toBe(2000);
    expect(trend.series).toHaveLength(12);
    expect(trend.series[0].totalCents).toBe(0);
  });

  it("does not flag a rise under $15/month", () => {
    const rows = monthlyCharges("2026-05", 3, [10000, 11000, 12000, 13000, 14000, 15000], {
      categoryName: "Coffee",
    });
    expect(categoryTrends(byCategory(rows), "2026-10")[0].isLifestyleCreep).toBe(false);
  });

  it("does not call one big month after empty ones creep", () => {
    const rows = monthlyCharges("2026-10", 3, [90000], { categoryName: "Travel" });
    const [trend] = categoryTrends(byCategory(rows), "2026-10");
    expect(trend.slopeCentsPerMonth).toBeGreaterThan(1500);
    expect(trend.isLifestyleCreep).toBe(false);
  });

  it("leaves out categories with nothing in the window", () => {
    const rows = monthlyCharges("2024-01", 3, [5000], { categoryName: "Ancient" });
    expect(categoryTrends(byCategory(rows), "2026-10")).toEqual([]);
  });
});

describe("isLifestyleCreep", () => {
  it("needs a known slope", () => {
    expect(isLifestyleCreep([1, 2, 3, 4], undefined)).toBe(false);
  });
});

describe("overallMonthlySeries", () => {
  it("sums every category per month across the window", () => {
    const rows = [
      ...monthlyCharges("2026-09", 1, [1000, 2000], { categoryName: "A" }),
      ...monthlyCharges("2026-10", 1, [500], { categoryName: "B" }),
    ];
    const series = overallMonthlySeries(byCategory(rows), "2026-10", 3);
    expect(series.map((point) => point.totalCents)).toEqual([0, 1000, 2500]);
    expect(series[2].label).toBe("Oct 2026");
  });
});
