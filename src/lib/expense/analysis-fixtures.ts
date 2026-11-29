// Test fixtures shared by the analysis-*.test.ts files. Not a test itself, and
// not exported from index.ts — production code never imports it.

import type { AnalysisPeriod } from "./analysis-types";
import type { ExpenseTransaction } from "./types";

let nextId = 1;

/** A charge on `date` for `amountCents`, with any field overridden. Ids auto-increment. */
export function charge(
  date: string,
  amountCents: number,
  overrides: Partial<ExpenseTransaction> = {},
): ExpenseTransaction {
  const id = nextId++;
  return {
    id,
    transactionDate: date,
    postingDate: "",
    transactionAccountId: 1,
    transactionDescription: "",
    categoryName: "",
    vendor: "",
    amountCents,
    note: "",
    status: "new",
    processed: false,
    createdByUserId: 1,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

/** One charge per month on the given day, one amount per month, oldest first. */
export function monthlyCharges(
  firstMonth: string,
  day: number,
  amountsCents: readonly number[],
  overrides: Partial<ExpenseTransaction> = {},
): ExpenseTransaction[] {
  let year = Number(firstMonth.slice(0, 4));
  let month = Number(firstMonth.slice(5, 7));
  return amountsCents.map((amountCents) => {
    const date = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
    return charge(date, amountCents, overrides);
  });
}

/** A hand-built period, for tests that don't go through the resolver. */
export function periodOf(months: string[], trailing3: string[], trailing6: string[]): AnalysisPeriod {
  return {
    timeframe: months.length === 1 ? "1M" : "3M",
    anchorMonth: months[months.length - 1],
    months,
    trailing3Months: trailing3,
    trailing6Months: trailing6,
    label: months.join(" – "),
  };
}
