import { describe, expect, it } from "vitest";
import { describeExpenseGlance, getExpenseGlance } from "./glance";
import type { ExpenseRepository } from "./ports";

function repoWith(tally: { count: number; latestTransactionDate?: string }, unprocessed = 0) {
  return {
    getTransactionTally: () => tally,
    countUnprocessed: () => unprocessed,
  } as Pick<ExpenseRepository, "getTransactionTally" | "countUnprocessed">;
}

describe("getExpenseGlance", () => {
  it("counts transactions, measures days since the newest, and reads the rules queue", () => {
    expect(getExpenseGlance(repoWith({ count: 1240, latestTransactionDate: "2026-12-24" }, 12), "2026-12-26")).toEqual({
      transactionCount: 1240,
      latestTransactionDate: "2026-12-24",
      daysSinceLatest: 2,
      awaitingRulesCount: 12,
    });
  });

  it("has no date when there are no transactions", () => {
    expect(getExpenseGlance(repoWith({ count: 0 }), "2026-12-26")).toEqual({ transactionCount: 0, awaitingRulesCount: 0 });
  });
});

describe("describeExpenseGlance", () => {
  it("says the count, the latest date, and the rules queue", () => {
    expect(
      describeExpenseGlance({ transactionCount: 1240, latestTransactionDate: "2026-12-24", daysSinceLatest: 2, awaitingRulesCount: 12 }),
    ).toBe("1,240 transactions · latest dated 2 days ago · 12 awaiting rules");
  });

  it("leaves the queue out when it is empty", () => {
    expect(
      describeExpenseGlance({ transactionCount: 1, latestTransactionDate: "2026-12-26", daysSinceLatest: 0, awaitingRulesCount: 0 }),
    ).toBe("1 transaction · latest dated today");
  });

  it("names a future date rather than counting down to it", () => {
    expect(
      describeExpenseGlance({ transactionCount: 3, latestTransactionDate: "2026-12-29", daysSinceLatest: -3, awaitingRulesCount: 0 }),
    ).toBe("3 transactions · latest dated 2026-12-29");
  });

  it("says so when there are no transactions", () => {
    expect(describeExpenseGlance({ transactionCount: 0, awaitingRulesCount: 0 })).toBe("No transactions yet");
  });
});
