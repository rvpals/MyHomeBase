import { describe, expect, it } from "vitest";
import {
  autoMapCardBalanceHeaders,
  importCardBalancesCsv,
  resolveCard,
  resolveCardByName,
  testCardBalanceImport,
} from "./card-usage-csv-import";
import { card, fakeCardBalanceRepo } from "./card-usage-fakes";
import { saveCardBalance } from "./card-usage";

const ACCOUNTS = [card(1, "Chase Sapphire"), card(2, "Amex Gold")];

// A money cell holding a comma must be quoted, or the CSV splits it into two cells.
const CLEAN_FILE = [
  "Date,Card,Balance,Note",
  '11/05/2026,Chase Sapphire,"$1,234.56",',
  "11/06/2026,amex gold,$80.00,paid early",
  "12/05/2026,Chase Sapphire,900.00,",
].join("\n");

function mapping() {
  return autoMapCardBalanceHeaders(["Date", "Card", "Balance", "Note"]);
}

describe("autoMapCardBalanceHeaders", () => {
  it("maps the recognised headers and gives the date a format", () => {
    const { columnMapping, fieldOptions } = autoMapCardBalanceHeaders(["Date", "Card", "Amount Due", "Mystery"]);
    expect(columnMapping).toEqual({ "0": "recordDate", "1": "card", "2": "balance" });
    expect(fieldOptions).toEqual({ "0": { dateFormat: "MM/DD/YYYY" } });
  });
});

describe("resolveCardByName", () => {
  it("matches case-insensitively and ignores surrounding space", () => {
    expect(resolveCardByName(ACCOUNTS, "  AMEX gold ").id).toBe(2);
  });

  it("refuses an unknown name", () => {
    expect(() => resolveCardByName(ACCOUNTS, "Discover")).toThrow(/No card named "Discover"/);
  });

  it("refuses a name two cards share", () => {
    expect(() => resolveCardByName([...ACCOUNTS, card(3, "amex gold")], "Amex Gold")).toThrow(/Two cards/);
  });
});

describe("importCardBalancesCsv", () => {
  it("imports several cards and months", () => {
    const repo = fakeCardBalanceRepo();
    const { columnMapping, fieldOptions } = mapping();
    const summary = importCardBalancesCsv(repo, ACCOUNTS, CLEAN_FILE, columnMapping, fieldOptions);
    expect(summary.importedCount).toBe(3);
    expect(summary.skippedCount).toBe(0);
    expect(repo.rows.map((row) => [row.recordDate, row.accountId, row.balanceCents, row.note])).toEqual([
      ["2026-11-05", 1, 1_234_56, ""],
      ["2026-11-06", 2, 80_00, "paid early"],
      ["2026-12-05", 1, 900_00, ""],
    ]);
  });

  it("replaces an entry the card already has that month, and is safe to re-run", () => {
    const repo = fakeCardBalanceRepo();
    saveCardBalance(repo, ACCOUNTS, undefined, { recordDate: "2026-11-20", accountId: 1, balanceCents: 1 });
    const { columnMapping, fieldOptions } = mapping();

    const first = importCardBalancesCsv(repo, ACCOUNTS, CLEAN_FILE, columnMapping, fieldOptions);
    expect([first.importedCount, first.updatedCount]).toEqual([2, 1]);

    const again = importCardBalancesCsv(repo, ACCOUNTS, CLEAN_FILE, columnMapping, fieldOptions);
    expect([again.importedCount, again.updatedCount]).toEqual([0, 3]);
    expect(repo.rows).toHaveLength(3);
  });

  it("lets a later row in the file replace an earlier one for the same card and month", () => {
    const repo = fakeCardBalanceRepo();
    const file = ["Date,Card,Balance", "11/01/2026,Amex Gold,10", "11/28/2026,Amex Gold,20"].join("\n");
    const { columnMapping, fieldOptions } = autoMapCardBalanceHeaders(["Date", "Card", "Balance"]);
    const summary = importCardBalancesCsv(repo, ACCOUNTS, file, columnMapping, fieldOptions);
    expect(summary.results.map((r) => r.status)).toEqual(["imported", "updated"]);
    expect(repo.rows.map((row) => row.balanceCents)).toEqual([20_00]);
  });

  it("skips a bad row with its reason and keeps going", () => {
    const repo = fakeCardBalanceRepo();
    const file = [
      "Date,Card,Balance",
      "11/05/2026,Discover,10",
      "13/05/2026,Amex Gold,10",
      "11/05/2026,Amex Gold,lots",
      "11/05/2026,,10",
      "11/05/2026,Amex Gold,10",
    ].join("\n");
    const { columnMapping, fieldOptions } = autoMapCardBalanceHeaders(["Date", "Card", "Balance"]);
    const summary = importCardBalancesCsv(repo, ACCOUNTS, file, columnMapping, fieldOptions);
    expect(summary.importedCount).toBe(1);
    expect(summary.results.filter((r) => r.status === "skipped").map((r) => [r.rowNumber, r.reason])).toEqual([
      [2, expect.stringMatching(/"Discover" is not matched to a card/)],
      [3, expect.stringMatching(/Month 13 out of range/)],
      [4, '"lots" is not an amount'],
      [5, expect.stringMatching(/no Card column/)],
    ]);
  });

  it("drops unticked rows without reporting them", () => {
    const repo = fakeCardBalanceRepo();
    const { columnMapping, fieldOptions } = mapping();
    const summary = importCardBalancesCsv(repo, ACCOUNTS, CLEAN_FILE, columnMapping, fieldOptions, {
      excludedRowIndexes: [0, 2],
    });
    expect(summary.results).toEqual([{ rowNumber: 3, status: "imported" }]);
  });
});

describe("testCardBalanceImport", () => {
  it("shows what would be stored and writes nothing", () => {
    const { columnMapping, fieldOptions } = mapping();
    const rows = testCardBalanceImport(ACCOUNTS, CLEAN_FILE, columnMapping, fieldOptions, [1, 2]);
    expect(rows).toEqual([
      {
        rowNumber: 2,
        label: "Chase Sapphire, 2026-11",
        fields: [
          { label: "Date", rawValue: "11/05/2026", value: "2026-11-05" },
          { label: "Card", rawValue: "Chase Sapphire", value: "Chase Sapphire" },
          { label: "Balance Amount", rawValue: "$1,234.56", value: "$1234.56" },
          // Mapped, so listed, even though this row's cell is blank.
          { label: "Note", rawValue: "", value: "" },
        ],
      },
    ]);
  });

  it("reports a row's error", () => {
    const { columnMapping, fieldOptions } = mapping();
    const rows = testCardBalanceImport([], CLEAN_FILE, columnMapping, fieldOptions, [1, 2]);
    expect(rows[0].error).toMatch(/is not matched to a card/);
  });
});

describe("card matches", () => {
  const BANK_FILE = [
    "Date,Account,Balance",
    "11/05/2026,CHASE ...4421,100.00",
    "11/06/2026,chase ...4421 ,50.00",
    "11/07/2026,Amex Gold,25.00",
    "11/08/2026,DISCOVER 9,10.00",
  ].join("\n");

  function bankMapping() {
    return autoMapCardBalanceHeaders(["Date", "Account", "Balance"]);
  }

  it("resolveCard prefers a match, ignoring case and space, then falls back to the name", () => {
    const matches = { "Chase ...4421": 1 };
    expect(resolveCard(ACCOUNTS, " CHASE ...4421 ", matches).id).toBe(1);
    expect(resolveCard(ACCOUNTS, "amex gold", matches).id).toBe(2);
  });

  it("resolveCard ignores a match to a card that no longer exists", () => {
    expect(() => resolveCard(ACCOUNTS, "CHASE ...4421", { "CHASE ...4421": 99 })).toThrow(
      /is not matched to a card/,
    );
  });

  it("imports matched rows and skips an unmatched one with its reason", () => {
    const repo = fakeCardBalanceRepo();
    const { columnMapping, fieldOptions } = bankMapping();
    const summary = importCardBalancesCsv(repo, ACCOUNTS, BANK_FILE, columnMapping, fieldOptions, {
      cardMatches: { "CHASE ...4421": 1 },
    });
    // Rows 2 and 3 are the same card and month, so the second replaces the first.
    expect(summary.importedCount).toBe(2);
    expect(summary.updatedCount).toBe(1);
    expect(summary.results.filter((r) => r.status === "skipped").map((r) => r.rowNumber)).toEqual([5]);
    expect(repo.listCardBalances().map((entry) => [entry.accountId, entry.balanceCents])).toEqual(
      expect.arrayContaining([
        [1, 5000],
        [2, 2500],
      ]),
    );
  });

  it("testCardBalanceImport applies the matches the same way", () => {
    const { columnMapping, fieldOptions } = bankMapping();
    const rows = testCardBalanceImport(ACCOUNTS, BANK_FILE, columnMapping, fieldOptions, [], {
      "CHASE ...4421": 1,
    });
    expect(rows.map((row) => row.label || row.error)).toEqual([
      "Chase Sapphire, 2026-11",
      "Chase Sapphire, 2026-11",
      "Amex Gold, 2026-11",
      expect.stringMatching(/"DISCOVER 9" is not matched/),
    ]);
  });

  it("rejects a malformed match before writing anything", () => {
    const repo = fakeCardBalanceRepo();
    const { columnMapping, fieldOptions } = bankMapping();
    expect(() =>
      importCardBalancesCsv(repo, ACCOUNTS, BANK_FILE, columnMapping, fieldOptions, {
        cardMatches: { "CHASE ...4421": -1 },
      }),
    ).toThrow();
    expect(repo.listCardBalances()).toEqual([]);
  });
});
