import { describe, expect, it } from "vitest";
import { charge, periodOf } from "./analysis-fixtures";
import {
  changeRatio,
  merchantLabels,
  monthlyTotalsByKey,
  topCategorySpend,
  topMerchantSpend,
} from "./analysis-spend";

const october = periodOf(
  ["2026-10"],
  ["2026-07", "2026-08", "2026-09"],
  ["2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09"],
);

describe("monthlyTotalsByKey", () => {
  it("nets refunds into their month and skips undatable rows", () => {
    const totals = monthlyTotalsByKey(
      [
        charge("2026-10-02", 5000, { categoryName: "Dining" }),
        charge("2026-10-09", -1500, { categoryName: "Dining" }),
        charge("not a date", 9999, { categoryName: "Dining" }),
      ],
      (transaction) => transaction.categoryName,
    );
    expect(totals.get("Dining")?.get("2026-10")).toBe(3500);
    expect(totals.get("Dining")?.size).toBe(1);
  });
});

describe("changeRatio", () => {
  it("is undefined from a zero or negative base", () => {
    expect(changeRatio(100, 0)).toBeUndefined();
    expect(changeRatio(100, -50)).toBeUndefined();
    expect(changeRatio(150, 100)).toBe(0.5);
  });
});

describe("topCategorySpend", () => {
  it("compares the period with its trailing 3- and 6-month averages", () => {
    const rows = [
      // Six months at $450 before October, then $640.
      ...["04", "05", "06", "07", "08", "09"].map((month) =>
        charge(`2026-${month}-10`, 45000, { categoryName: "Dining Out" }),
      ),
      charge("2026-10-10", 64000, { categoryName: "Dining Out" }),
    ];
    const [dining] = topCategorySpend(rows, october);
    expect(dining.periodTotalCents).toBe(64000);
    expect(dining.trailing3AverageCents).toBe(45000);
    expect(dining.trailing6AverageCents).toBe(45000);
    expect(dining.changeFrom6MonthCents).toBe(19000);
    expect(dining.changeFrom6MonthRatio).toBeCloseTo(0.4222, 3);
    expect(dining.transactionCount).toBe(1);
  });

  it("counts empty trailing months as zero and gives a new category no ratio", () => {
    const [fresh] = topCategorySpend([charge("2026-10-01", 2000, { categoryName: "Pets" })], october);
    expect(fresh.trailing6AverageCents).toBe(0);
    expect(fresh.changeFrom6MonthRatio).toBeUndefined();
  });

  it("ranks by spend and drops categories that net to a refund", () => {
    const ranked = topCategorySpend(
      [
        charge("2026-10-01", 1000, { categoryName: "Small" }),
        charge("2026-10-01", 9000, { categoryName: "Big" }),
        charge("2026-10-01", -3000, { categoryName: "Returns" }),
      ],
      october,
    );
    expect(ranked.map((row) => row.key)).toEqual(["Big", "Small"]);
  });

  it("averages a multi-month period per month", () => {
    const quarter = periodOf(["2026-08", "2026-09", "2026-10"], [], []);
    const [row] = topCategorySpend(
      [
        charge("2026-08-01", 3000, { categoryName: "Gas" }),
        charge("2026-09-01", 3000, { categoryName: "Gas" }),
        charge("2026-10-01", 3000, { categoryName: "Gas" }),
      ],
      quarter,
    );
    expect(row.periodTotalCents).toBe(9000);
    expect(row.periodMonthlyAverageCents).toBe(3000);
  });
});

describe("topMerchantSpend", () => {
  it("groups store numbers and processor prefixes under one merchant", () => {
    const [merchant, ...rest] = topMerchantSpend(
      [
        charge("2026-10-01", 1000, { transactionDescription: "COSTCO WHSE #1017 SEATTLE WA" }),
        charge("2026-10-05", 2000, { transactionDescription: "COSTCO GAS #0422" }),
        charge("2026-10-06", 500, { transactionDescription: "SQ *BLUE BOTTLE" }),
      ],
      october,
    );
    expect(merchant.key).toBe("COSTCO");
    expect(merchant.periodTotalCents).toBe(3000);
    expect(merchant.transactionCount).toBe(2);
    expect(rest.map((row) => row.key)).toEqual(["BLUE"]);
  });

  it("leaves out rows with no usable brand", () => {
    expect(topMerchantSpend([charge("2026-10-01", 1000, { transactionDescription: "#12345" })], october)).toEqual([]);
  });
});

describe("merchantLabels", () => {
  it("prefers a tidied vendor name over the derived key, whichever row came first", () => {
    const labels = merchantLabels([
      charge("2026-10-01", 100, { transactionDescription: "NETFLIX.COM 866-579" }),
      charge("2026-10-02", 100, { vendor: "Netflix", transactionDescription: "NETFLIX.COM" }),
    ]);
    // The tidied row groups under "NETFLIX" (its vendor, upper-cased); the raw
    // description also derives "NETFLIX", so they share one label.
    expect(labels.get("NETFLIX")).toBe("Netflix");
  });
});
