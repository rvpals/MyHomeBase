import { describe, expect, it } from "vitest";
import { describeClipsGlance, getClipsGlance } from "./glance";
import type { ClipsRepository } from "./ports";

function repoWith(tally: { count: number; newestCreatedAt?: string }) {
  return { getClipTally: () => tally } as Pick<ClipsRepository, "getClipTally">;
}

/** A fixed UTC-5 clock, so the test doesn't depend on the machine's zone. */
const utcMinus5 = (date: Date) => new Date(date.getTime() - 5 * 3600 * 1000).toISOString().slice(0, 10);

describe("getClipsGlance", () => {
  it("counts clips and measures days since the newest was kept, in local time", () => {
    // 03:00 UTC on the 26th is 22:00 on the 25th at UTC-5: kept yesterday.
    expect(getClipsGlance(repoWith({ count: 214, newestCreatedAt: "2026-12-26 03:00:00" }), "2026-12-26", utcMinus5)).toEqual({
      totalCount: 214,
      lastKeptDate: "2026-12-25",
      daysSinceLastKept: 1,
    });
  });

  it("has no date for an empty module or an unreadable stamp", () => {
    expect(getClipsGlance(repoWith({ count: 0 }), "2026-12-26")).toEqual({ totalCount: 0 });
    expect(getClipsGlance(repoWith({ count: 2, newestCreatedAt: "n/a" }), "2026-12-26")).toEqual({ totalCount: 2 });
  });
});

describe("describeClipsGlance", () => {
  it("says the count and how long since the last clip was kept", () => {
    expect(describeClipsGlance({ totalCount: 214, lastKeptDate: "2026-12-25", daysSinceLastKept: 1 })).toBe(
      "214 clips · last kept yesterday",
    );
    expect(describeClipsGlance({ totalCount: 1, lastKeptDate: "2026-12-26", daysSinceLastKept: 0 })).toBe(
      "1 clip · last kept today",
    );
  });

  it("drops the recency when the date is in the future or unknown", () => {
    expect(describeClipsGlance({ totalCount: 5, lastKeptDate: "2026-12-27", daysSinceLastKept: -1 })).toBe("5 clips");
    expect(describeClipsGlance({ totalCount: 2 })).toBe("2 clips");
  });

  it("says so when there are no clips", () => {
    expect(describeClipsGlance({ totalCount: 0 })).toBe("No clips yet");
  });
});
