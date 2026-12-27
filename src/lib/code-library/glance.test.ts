import { describe, expect, it } from "vitest";
import { describeCodeLibraryGlance, getCodeLibraryGlance } from "./glance";
import type { CodeLibraryRepository } from "./ports";

function repoWith(tally: { count: number; newestCreatedAt?: string }) {
  return { getSnippetTally: () => tally } as Pick<CodeLibraryRepository, "getSnippetTally">;
}

/** A fixed UTC-5 clock, so the test doesn't depend on the machine's zone. */
const utcMinus5 = (date: Date) => new Date(date.getTime() - 5 * 3600 * 1000).toISOString().slice(0, 10);

describe("getCodeLibraryGlance", () => {
  it("counts snippets and measures days since the newest was added, in local time", () => {
    expect(
      getCodeLibraryGlance(repoWith({ count: 87, newestCreatedAt: "2026-12-21 16:00:00" }), "2026-12-26", utcMinus5),
    ).toEqual({ totalCount: 87, lastAddedDate: "2026-12-21", daysSinceLastAdded: 5 });
  });

  it("has no date for an empty library or an unreadable stamp", () => {
    expect(getCodeLibraryGlance(repoWith({ count: 0 }), "2026-12-26")).toEqual({ totalCount: 0 });
    expect(getCodeLibraryGlance(repoWith({ count: 3, newestCreatedAt: "" }), "2026-12-26")).toEqual({ totalCount: 3 });
  });
});

describe("describeCodeLibraryGlance", () => {
  it("says the count and how long since the last snippet was added", () => {
    expect(describeCodeLibraryGlance({ totalCount: 87, lastAddedDate: "2026-12-21", daysSinceLastAdded: 5 })).toBe(
      "87 snippets · last added 5 days ago",
    );
    expect(describeCodeLibraryGlance({ totalCount: 1, lastAddedDate: "2026-12-26", daysSinceLastAdded: 0 })).toBe(
      "1 snippet · last added today",
    );
  });

  it("drops the recency when the date is in the future or unknown", () => {
    expect(describeCodeLibraryGlance({ totalCount: 4, lastAddedDate: "2026-12-30", daysSinceLastAdded: -4 })).toBe("4 snippets");
    expect(describeCodeLibraryGlance({ totalCount: 3 })).toBe("3 snippets");
  });

  it("says so when the library is empty", () => {
    expect(describeCodeLibraryGlance({ totalCount: 0 })).toBe("No snippets yet");
  });
});
