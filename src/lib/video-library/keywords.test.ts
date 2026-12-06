import { describe, expect, it } from "vitest";
import { rankVideoKeywords, videosForKeyword } from "./keywords";
import { testVideo } from "./test-videos";

function video(id: number, title: string, description = "") {
  return testVideo(id, { title, description });
}

describe("rankVideoKeywords", () => {
  const videos = [
    video(1, "Beach sunset", "A beach in summer"),
    video(2, "Mountain sunset"),
    video(3, "The beach again"),
  ];

  it("ranks by how many videos use a word, then by occurrences, skipping stopwords", () => {
    const ranking = rankVideoKeywords(videos);
    expect(ranking.keywords.slice(0, 2)).toEqual([
      { word: "beach", videoCount: 2, occurrences: 3 },
      { word: "sunset", videoCount: 2, occurrences: 2 },
    ]);
    expect(ranking.keywords.map((keyword) => keyword.word)).not.toContain("the");
    expect(ranking.videosScanned).toBe(3);
  });

  it("leaves out ignored words and honours the limit", () => {
    const ranking = rankVideoKeywords(videos, { excludedWords: ["Beach"], limit: 1 });
    expect(ranking.keywords).toEqual([{ word: "sunset", videoCount: 2, occurrences: 2 }]);
    expect(ranking.totalWords).toBeGreaterThan(1);
  });
});

describe("videosForKeyword", () => {
  it("finds the videos using a word by the ranking's own rule, and nothing for a blank", () => {
    const videos = [video(1, "Beach sunset"), video(2, "Mountain")];
    expect(videosForKeyword(videos, " BEACH ").map((found) => found.id)).toEqual([1]);
    expect(videosForKeyword(videos, "")).toEqual([]);
  });
});
