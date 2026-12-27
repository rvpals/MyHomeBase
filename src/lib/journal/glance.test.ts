import { describe, expect, it } from "vitest";
import { describeJournalGlance, getJournalGlance } from "./glance";
import type { JournalRepository } from "./ports";
import type { JournalEntry } from "./types";

function fakeRepo(count: number, newestDate?: string) {
  const asked: number[] = [];
  const repo = {
    countAllEntries: () => count,
    listRecentEntries: (limit: number) => {
      asked.push(limit);
      return newestDate ? [{ id: 1, date: newestDate } as JournalEntry] : [];
    },
  } as Pick<JournalRepository, "countAllEntries" | "listRecentEntries">;
  return { repo, asked };
}

describe("getJournalGlance", () => {
  it("counts entries and measures days since the newest one", () => {
    const { repo, asked } = fakeRepo(8361, "2026-12-20");
    expect(getJournalGlance(repo, "2026-12-26")).toEqual({
      totalCount: 8361,
      lastEntryDate: "2026-12-20",
      daysSinceLastEntry: 6,
    });
    expect(asked).toEqual([1]);
  });

  it("counts across a DST change and a year boundary as whole days", () => {
    const { repo } = fakeRepo(2, "2026-03-01");
    expect(getJournalGlance(repo, "2027-03-01").daysSinceLastEntry).toBe(365);
  });

  it("skips the newest-entry read on an empty journal", () => {
    const { repo, asked } = fakeRepo(0);
    expect(getJournalGlance(repo, "2026-12-26")).toEqual({ totalCount: 0 });
    expect(asked).toEqual([]);
  });

  it("goes negative for a future-dated newest entry", () => {
    const { repo } = fakeRepo(3, "2027-01-02");
    expect(getJournalGlance(repo, "2026-12-26").daysSinceLastEntry).toBe(-7);
  });
});

describe("describeJournalGlance", () => {
  it("says today, yesterday, and N days ago", () => {
    expect(describeJournalGlance({ totalCount: 8361, lastEntryDate: "2026-12-26", daysSinceLastEntry: 0 })).toBe(
      "8,361 entries · last written today",
    );
    expect(describeJournalGlance({ totalCount: 1, lastEntryDate: "2026-12-25", daysSinceLastEntry: 1 })).toBe(
      "1 entry · last written yesterday",
    );
    expect(describeJournalGlance({ totalCount: 40, lastEntryDate: "2026-12-16", daysSinceLastEntry: 10 })).toBe(
      "40 entries · last written 10 days ago",
    );
  });

  it("names the date when the newest entry is in the future", () => {
    expect(describeJournalGlance({ totalCount: 5, lastEntryDate: "2027-01-02", daysSinceLastEntry: -7 })).toBe(
      "5 entries · newest dated 2027-01-02",
    );
  });

  it("says so when the journal is empty", () => {
    expect(describeJournalGlance({ totalCount: 0 })).toBe("No entries yet");
  });
});
