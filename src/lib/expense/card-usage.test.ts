import { describe, expect, it } from "vitest";
import {
  buildCardUsageReport,
  cardBalanceMonth,
  cardUsageTrendRows,
  deleteCardBalances,
  previousMonth,
  saveCardBalance,
} from "./card-usage";
import { card, fakeCardBalanceRepo } from "./card-usage-fakes";
import type { CardBalanceEntry } from "./types";

const VISA = card(1, "Visa");
const AMEX = card(2, "Amex");
const ACCOUNTS = [VISA, AMEX];

function entry(id: number, recordDate: string, accountId: number, balanceCents: number): CardBalanceEntry {
  return { id, recordDate, accountId, balanceCents, note: "", createdAt: "", updatedAt: "" };
}

describe("cardBalanceMonth / previousMonth", () => {
  it("takes the record date's month", () => {
    expect(cardBalanceMonth("2026-12-05")).toBe("2026-12");
  });

  it("steps back a month, across a year boundary", () => {
    expect(previousMonth("2026-03")).toBe("2026-02");
    expect(previousMonth("2026-01")).toBe("2025-12");
  });
});

describe("saveCardBalance", () => {
  it("creates an entry", () => {
    const repo = fakeCardBalanceRepo();
    const { entry: saved, replacedIds } = saveCardBalance(repo, ACCOUNTS, undefined, {
      recordDate: "2026-12-05",
      accountId: 1,
      balanceCents: 123_45,
    });
    expect(saved).toMatchObject({ recordDate: "2026-12-05", accountId: 1, balanceCents: 123_45, note: "" });
    expect(replacedIds).toEqual([]);
    expect(repo.rows).toHaveLength(1);
  });

  it("replaces the same card's entry in the same month", () => {
    const repo = fakeCardBalanceRepo();
    const first = saveCardBalance(repo, ACCOUNTS, undefined, {
      recordDate: "2026-12-05",
      accountId: 1,
      balanceCents: 100_00,
    }).entry;
    const second = saveCardBalance(repo, ACCOUNTS, undefined, {
      recordDate: "2026-12-20",
      accountId: 1,
      balanceCents: 250_00,
    });
    expect(second.replacedIds).toEqual([first.id]);
    expect(repo.rows.map((row) => row.balanceCents)).toEqual([250_00]);
  });

  it("keeps other cards and other months", () => {
    const repo = fakeCardBalanceRepo();
    saveCardBalance(repo, ACCOUNTS, undefined, { recordDate: "2026-12-05", accountId: 1, balanceCents: 1 });
    saveCardBalance(repo, ACCOUNTS, undefined, { recordDate: "2026-12-05", accountId: 2, balanceCents: 2 });
    saveCardBalance(repo, ACCOUNTS, undefined, { recordDate: "2026-11-05", accountId: 1, balanceCents: 3 });
    expect(repo.rows).toHaveLength(3);
  });

  it("editing an entry does not replace itself, but does replace what it is moved onto", () => {
    const repo = fakeCardBalanceRepo();
    const nov = saveCardBalance(repo, ACCOUNTS, undefined, {
      recordDate: "2026-11-05",
      accountId: 1,
      balanceCents: 1,
    }).entry;
    const dec = saveCardBalance(repo, ACCOUNTS, undefined, {
      recordDate: "2026-12-05",
      accountId: 1,
      balanceCents: 2,
    }).entry;

    const sameMonth = saveCardBalance(repo, ACCOUNTS, dec.id, {
      recordDate: "2026-12-09",
      accountId: 1,
      balanceCents: 5,
    });
    expect(sameMonth.replacedIds).toEqual([]);

    const moved = saveCardBalance(repo, ACCOUNTS, dec.id, {
      recordDate: "2026-11-30",
      accountId: 1,
      balanceCents: 7,
    });
    expect(moved.replacedIds).toEqual([nov.id]);
    expect(repo.rows).toEqual([expect.objectContaining({ id: dec.id, recordDate: "2026-11-30", balanceCents: 7 })]);
  });

  it("allows a negative (credit) balance", () => {
    const repo = fakeCardBalanceRepo();
    const { entry: saved } = saveCardBalance(repo, ACCOUNTS, undefined, {
      recordDate: "2026-12-05",
      accountId: 2,
      balanceCents: -15_00,
    });
    expect(saved.balanceCents).toBe(-15_00);
  });

  it("refuses an unknown card and writes nothing", () => {
    const repo = fakeCardBalanceRepo();
    expect(() =>
      saveCardBalance(repo, ACCOUNTS, undefined, { recordDate: "2026-12-05", accountId: 99, balanceCents: 1 }),
    ).toThrow(/card no longer exists/);
    expect(repo.rows).toHaveLength(0);
  });

  it("refuses an impossible date", () => {
    const repo = fakeCardBalanceRepo();
    expect(() =>
      saveCardBalance(repo, ACCOUNTS, undefined, { recordDate: "2026-02-31", accountId: 1, balanceCents: 1 }),
    ).toThrow(/real date/);
  });

  it("refuses an id that no longer exists, leaving the month's entry in place", () => {
    const repo = fakeCardBalanceRepo();
    saveCardBalance(repo, ACCOUNTS, undefined, { recordDate: "2026-12-05", accountId: 1, balanceCents: 1 });
    expect(() =>
      saveCardBalance(repo, ACCOUNTS, 42, { recordDate: "2026-12-06", accountId: 1, balanceCents: 2 }),
    ).toThrow(/no longer exists/);
    expect(repo.rows.map((row) => row.balanceCents)).toEqual([1]);
  });
});

describe("deleteCardBalances", () => {
  it("deletes the listed entries and reports the count", () => {
    const repo = fakeCardBalanceRepo();
    const a = saveCardBalance(repo, ACCOUNTS, undefined, { recordDate: "2026-12-05", accountId: 1, balanceCents: 1 });
    saveCardBalance(repo, ACCOUNTS, undefined, { recordDate: "2026-12-05", accountId: 2, balanceCents: 2 });
    expect(deleteCardBalances(repo, [a.entry.id, a.entry.id, 999])).toBe(1);
    expect(repo.rows).toHaveLength(1);
  });
});

describe("buildCardUsageReport", () => {
  it("is empty with no entries", () => {
    expect(buildCardUsageReport([], ACCOUNTS)).toEqual({ months: [], cards: [], averageCents: 0 });
  });

  it("totals by month and by card, newest month first", () => {
    const report = buildCardUsageReport(
      [
        entry(1, "2026-11-04", 1, 100_00),
        entry(2, "2026-11-10", 2, 50_00),
        entry(3, "2026-12-04", 1, 300_00),
        entry(4, "2026-12-11", 2, 20_00),
      ],
      ACCOUNTS,
    );
    expect(report.months.map((m) => [m.month, m.totalCents])).toEqual([
      ["2026-12", 320_00],
      ["2026-11", 150_00],
    ]);
    expect(report.months[0].byAccount).toEqual({ 1: 300_00, 2: 20_00 });
    expect(report.latest?.month).toBe("2026-12");
    expect(report.previous?.month).toBe("2026-11");
    expect(report.changeCents).toBe(170_00);
    expect(report.averageCents).toBe(235_00);
    expect(report.highest?.month).toBe("2026-12");
    // Live cards by name.
    expect(report.cards.map((c) => [c.name, c.totalCents])).toEqual([
      ["Amex", 70_00],
      ["Visa", 400_00],
    ]);
  });

  it("fills a month nothing was recorded in, and leaves it out of the average and the change", () => {
    const report = buildCardUsageReport(
      [entry(1, "2026-09-04", 1, 100_00), entry(2, "2026-11-04", 1, 300_00)],
      ACCOUNTS,
    );
    expect(report.months.map((m) => [m.month, m.entryCount])).toEqual([
      ["2026-11", 1],
      ["2026-10", 0],
      ["2026-09", 1],
    ]);
    expect(report.previous).toBeUndefined();
    expect(report.changeCents).toBeUndefined();
    expect(report.averageCents).toBe(200_00);
  });

  it("labels a deleted card and lists it after the live ones", () => {
    const report = buildCardUsageReport(
      [entry(1, "2026-12-04", 7, 10_00), entry(2, "2026-12-04", 1, 5_00)],
      ACCOUNTS,
    );
    expect(report.cards.map((c) => [c.name, c.isMissing])).toEqual([
      ["Visa", false],
      ["Deleted card #7", true],
    ]);
  });
});

describe("cardUsageTrendRows", () => {
  it("gives oldest-first rows, with gaps for unrecorded months and cards", () => {
    const report = buildCardUsageReport(
      [entry(1, "2026-09-04", 1, 100_00), entry(2, "2026-11-04", 1, 300_00), entry(3, "2026-11-05", 2, 5_00)],
      ACCOUNTS,
    );
    expect(cardUsageTrendRows(report)).toEqual([
      { month: "2026-09", total: 100_00, card_1: 100_00 },
      { month: "2026-10" },
      { month: "2026-11", total: 305_00, card_1: 300_00, card_2: 5_00 },
    ]);
  });
});
