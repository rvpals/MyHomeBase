import { describe, expect, it } from "vitest";
import { getMonthSpend } from "./month-spend";
import type { ExpenseRepository, TransactionFilter } from "./ports";
import type { ExpenseTransaction } from "./types";

function tx(amountCents: number, categoryName = "Groceries"): ExpenseTransaction {
  return { amountCents, categoryName } as ExpenseTransaction;
}

/** A repo that records the filter it was asked for and returns fixed rows. */
function repoReturning(rows: ExpenseTransaction[]) {
  const calls: (TransactionFilter | undefined)[] = [];
  const repo: Pick<ExpenseRepository, "listTransactions"> = {
    listTransactions: (filter) => {
      calls.push(filter);
      return rows;
    },
  };
  return { repo, calls };
}

describe("getMonthSpend", () => {
  it("asks for exactly the month today falls in", () => {
    const { repo, calls } = repoReturning([]);
    getMonthSpend(repo, [], "2027-02-14");
    expect(calls).toEqual([{ fromDate: "2027-02-01", toDate: "2027-02-31" }]);
  });

  it("sums signed amounts, so a refund reduces the total", () => {
    const { repo } = repoReturning([tx(5000), tx(2500), tx(-1000)]);
    expect(getMonthSpend(repo, [], "2027-01-01")).toEqual({
      month: "2027-01",
      totalCents: 6500,
      transactionCount: 3,
    });
  });

  it("leaves out the categories excluded from statistics", () => {
    const { repo } = repoReturning([tx(5000), tx(90000, "Rent"), tx(1200, "")]);
    expect(getMonthSpend(repo, ["Rent"], "2027-01-10")).toEqual({
      month: "2027-01",
      totalCents: 6200,
      transactionCount: 2,
    });
  });

  it("reports zero for a month with nothing in it", () => {
    const { repo } = repoReturning([]);
    expect(getMonthSpend(repo, [], "2027-01-31")).toEqual({
      month: "2027-01",
      totalCents: 0,
      transactionCount: 0,
    });
  });

  it("refuses a date that is not YYYY-MM-DD", () => {
    const { repo, calls } = repoReturning([]);
    expect(() => getMonthSpend(repo, [], "Jan 2027")).toThrow(/YYYY-MM-DD/);
    expect(calls).toEqual([]);
  });
});
