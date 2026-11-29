import { describe, expect, it } from "vitest";
import { analyzeExpenses } from "./analysis";
import { charge, monthlyCharges } from "./analysis-fixtures";
import type { ExpenseTransaction } from "./types";

/** The one port method the use-case reads. */
function fakeRepo(rows: ExpenseTransaction[]) {
  return { listTransactions: () => rows };
}

// "Today" is mid-November, so the default period is October.
const now = new Date(2026, 10, 15);

const history: ExpenseTransaction[] = [
  // Dining on scattered days — a restaurant, not a subscription.
  ...[
    ["2026-04-03", 42000],
    ["2026-05-18", 48000],
    ["2026-06-09", 45000],
    ["2026-07-27", 41000],
    ["2026-08-12", 49000],
    ["2026-09-22", 45000],
    ["2026-10-05", 64000],
  ].map(([date, amount]) =>
    charge(date as string, amount as number, {
      categoryName: "Dining Out",
      transactionDescription: "TST* THE DINER",
    }),
  ),
  ...monthlyCharges("2026-06", 15, [1549, 1549, 1549, 1549, 2299], {
    categoryName: "Streaming",
    transactionDescription: "NETFLIX.COM",
    vendor: "Netflix",
  }),
  // A card payment: excluded via settings, and must not leak into any total.
  charge("2026-10-20", -250000, { categoryName: "Payment", transactionDescription: "ONLINE PAYMENT THANK YOU" }),
  // November is partial and must not be the default period.
  charge("2026-11-02", 500, { categoryName: "Dining Out" }),
];

describe("analyzeExpenses", () => {
  const analysis = analyzeExpenses({ timeframe: "1M" }, fakeRepo(history), {
    excludedCategories: ["Payment"],
    now,
  });

  it("defaults to the last complete month", () => {
    expect(analysis.period.anchorMonth).toBe("2026-10");
    expect(analysis.availableMonths.at(-1)).toBe("2026-11");
  });

  it("leaves excluded categories out of every total", () => {
    expect(analysis.periodTotalCents).toBe(64000 + 2299);
    expect(analysis.topCategories.map((row) => row.key)).not.toContain("Payment");
  });

  it("assembles spikes, subscriptions and the ranked digest", () => {
    expect(analysis.categorySpikes.map((spike) => spike.categoryName)).toContain("Dining Out");
    expect(analysis.recurring.charges.map((recurring) => recurring.merchantLabel)).toEqual(["Netflix"]);
    expect(analysis.recurring.monthlyBurnCents).toBe(2299);

    const categories = analysis.insights.map((insight) => insight.category);
    expect(categories[0]).toBe("spike");
    expect(categories).toContain("price-increase");
    expect(categories.at(-1)).toBe("summary");
  });

  it("groups the TST* merchant under its brand", () => {
    expect(analysis.topMerchants.map((row) => row.key)).toContain("DINER");
  });

  it("returns an empty, well-formed analysis for an empty table", () => {
    const empty = analyzeExpenses({ timeframe: "6M" }, fakeRepo([]), { excludedCategories: [], now });
    expect(empty.period.months).toHaveLength(6);
    expect(empty.periodTotalCents).toBe(0);
    expect(empty.topCategories).toEqual([]);
    expect(empty.recurring.charges).toEqual([]);
    expect(empty.insights.map((insight) => insight.id)).toEqual(["summary"]);
  });
});
