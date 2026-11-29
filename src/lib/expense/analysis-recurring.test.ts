import { describe, expect, it } from "vitest";
import { charge, monthlyCharges } from "./analysis-fixtures";
import { dayOfMonthDistance, detectRecurringCharges } from "./analysis-recurring";

const labels = new Map([["NETFLIX", "Netflix"]]);

describe("dayOfMonthDistance", () => {
  it("wraps around the end of the month", () => {
    expect(dayOfMonthDistance(30, 2)).toBe(2);
    expect(dayOfMonthDistance(10, 14)).toBe(4);
  });
});

describe("detectRecurringCharges", () => {
  it("detects a monthly subscription and its price increase", () => {
    const rows = monthlyCharges("2026-06", 15, [1549, 1549, 1549, 1549, 2299], {
      transactionDescription: "NETFLIX.COM 866-579-7172",
      categoryName: "Streaming",
    });
    const { charges, monthlyBurnCents, annualBurnCents } = detectRecurringCharges(rows, "2026-10", labels);
    expect(charges).toHaveLength(1);
    const [netflix] = charges;
    expect(netflix.merchantLabel).toBe("Netflix");
    expect(netflix.monthCount).toBe(5);
    expect(netflix.typicalDayOfMonth).toBe(15);
    expect(netflix.previousAmountCents).toBe(1549);
    expect(netflix.lastAmountCents).toBe(2299);
    expect(netflix.priceChangeCents).toBe(750);
    expect(netflix.priceChangeRatio).toBeCloseTo(0.484, 3);
    expect(netflix.isVariableAmount).toBe(false);
    expect(netflix.isActive).toBe(true);
    expect(monthlyBurnCents).toBe(2299);
    expect(annualBurnCents).toBe(2299 * 12);
  });

  it("tolerates posting dates drifting by up to 4 days, across the month end", () => {
    const rows = [
      charge("2026-06-29", 999, { transactionDescription: "SPOTIFY" }),
      charge("2026-07-30", 999, { transactionDescription: "SPOTIFY" }),
      charge("2026-09-01", 999, { transactionDescription: "SPOTIFY" }),
      charge("2026-10-02", 999, { transactionDescription: "SPOTIFY" }),
    ];
    // Days 29, 30, 1, 2 sit within 4 of each other around the month end. August
    // has no charge (Jul 30 → Sep 1) and one skipped month is allowed.
    expect(detectRecurringCharges(rows, "2026-10", new Map()).charges).toHaveLength(1);
  });

  it("rejects charges whose day of the month wanders", () => {
    const rows = [
      charge("2026-07-02", 999, { transactionDescription: "GYM" }),
      charge("2026-08-15", 999, { transactionDescription: "GYM" }),
      charge("2026-09-25", 999, { transactionDescription: "GYM" }),
    ];
    expect(detectRecurringCharges(rows, "2026-10", new Map()).charges).toEqual([]);
  });

  it("needs three distinct months", () => {
    const rows = monthlyCharges("2026-09", 5, [999, 999], { transactionDescription: "HULU" });
    expect(detectRecurringCharges(rows, "2026-10", new Map()).charges).toEqual([]);
  });

  it("does not call a weekly habit a subscription", () => {
    const rows = ["07", "08", "09"].flatMap((month) =>
      ["03", "10", "17", "24"].map((day) => charge(`2026-${month}-${day}`, 550, { transactionDescription: "STARBUCKS" })),
    );
    expect(detectRecurringCharges(rows, "2026-10", new Map()).charges).toEqual([]);
  });

  it("splits two subscriptions billed by one merchant", () => {
    const rows = [
      ...monthlyCharges("2026-07", 3, [99, 99, 99, 99], { transactionDescription: "APPLE.COM/BILL" }),
      ...monthlyCharges("2026-07", 12, [1099, 1099, 1099, 1199], { transactionDescription: "APPLE.COM/BILL" }),
    ];
    const { charges } = detectRecurringCharges(rows, "2026-10", new Map());
    expect(charges.map((recurring) => recurring.lastAmountCents)).toEqual([1199, 99]);
    expect(charges[0].priceChangeCents).toBe(100);
    expect(charges[1].priceChangeCents).toBe(0);
  });

  it("marks a variable bill so its wobble isn't reported as a price increase", () => {
    const rows = monthlyCharges("2026-06", 20, [8000, 11000, 9500, 14000, 12000], {
      transactionDescription: "CITY POWER & LIGHT",
    });
    const [bill] = detectRecurringCharges(rows, "2026-10", new Map()).charges;
    expect(bill.isVariableAmount).toBe(true);
  });

  it("ignores refunds and charges after the anchor month", () => {
    const rows = [
      ...monthlyCharges("2026-06", 15, [1549, 1549, 1549], { transactionDescription: "NETFLIX.COM" }),
      charge("2026-08-20", -1549, { transactionDescription: "NETFLIX.COM" }),
      charge("2026-09-15", 2299, { transactionDescription: "NETFLIX.COM" }),
    ];
    const [asOfAugust] = detectRecurringCharges(rows, "2026-08", labels).charges;
    expect(asOfAugust.lastAmountCents).toBe(1549);
    expect(asOfAugust.monthCount).toBe(3);
  });

  it("leaves a lapsed subscription out of the burn rate", () => {
    const rows = monthlyCharges("2026-01", 5, [1500, 1500, 1500], { transactionDescription: "OLDSUB" });
    const summary = detectRecurringCharges(rows, "2026-10", new Map());
    expect(summary.charges[0].isActive).toBe(false);
    expect(summary.monthlyBurnCents).toBe(0);
  });
});
