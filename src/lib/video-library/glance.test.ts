import { describe, expect, it } from "vitest";
import { describeVideoLibraryGlance, getVideoLibraryGlance } from "./glance";
import type { VideoLibraryRepository } from "./ports";
import { SHORT_VIDEO_CATEGORY } from "./short-videos";

function repoWith(tally: { count: number; shortCount: number; newestCreatedAt?: string }) {
  const asked: string[] = [];
  const repo = {
    getVideoTally: (shortCategory: string) => {
      asked.push(shortCategory);
      return tally;
    },
  } as Pick<VideoLibraryRepository, "getVideoTally">;
  return { repo, asked };
}

/** A fixed UTC-5 clock, so the test doesn't depend on the machine's zone. */
const utcMinus5 = (date: Date) => new Date(date.getTime() - 5 * 3600 * 1000).toISOString().slice(0, 10);

describe("getVideoLibraryGlance", () => {
  it("splits short videos out of the count and asks for the Short Video category", () => {
    const { repo, asked } = repoWith({ count: 1204, shortCount: 342, newestCreatedAt: "2026-12-24 18:00:00" });
    expect(getVideoLibraryGlance(repo, "2026-12-26", utcMinus5)).toEqual({
      videoCount: 862,
      shortCount: 342,
      lastFiledDate: "2026-12-24",
      daysSinceLastFiled: 2,
    });
    expect(asked).toEqual([SHORT_VIDEO_CATEGORY]);
  });

  it("has no date for an empty library", () => {
    const { repo } = repoWith({ count: 0, shortCount: 0 });
    expect(getVideoLibraryGlance(repo, "2026-12-26")).toEqual({ videoCount: 0, shortCount: 0 });
  });
});

describe("describeVideoLibraryGlance", () => {
  it("says videos, short ones, and the last filing", () => {
    expect(
      describeVideoLibraryGlance({ videoCount: 862, shortCount: 342, lastFiledDate: "2026-12-24", daysSinceLastFiled: 2 }),
    ).toBe("862 videos · 342 short · last filed 2 days ago");
  });

  it("leaves out a zero short count and an unknown or future date", () => {
    expect(describeVideoLibraryGlance({ videoCount: 1, shortCount: 0, lastFiledDate: "2026-12-26", daysSinceLastFiled: 0 })).toBe(
      "1 video · last filed today",
    );
    expect(describeVideoLibraryGlance({ videoCount: 5, shortCount: 2, lastFiledDate: "2026-12-27", daysSinceLastFiled: -1 })).toBe(
      "5 videos · 2 short",
    );
  });

  it("still names the short ones when they are all there is", () => {
    expect(describeVideoLibraryGlance({ videoCount: 0, shortCount: 3 })).toBe("0 videos · 3 short");
  });

  it("says so when the library is empty", () => {
    expect(describeVideoLibraryGlance({ videoCount: 0, shortCount: 0 })).toBe("No videos yet");
  });
});
