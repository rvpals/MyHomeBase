import { describe, expect, it } from "vitest";
import { countSeenWords, listSeenWords, recordDealtWord, resetSeenWords } from "./games";
import type { PictionarySeenRepository, PictionaryWordRepository } from "./ports";
import { PICTIONARY_WORDS, tierSize } from "./pictionary-words";
import type { PictionaryTier, StoredPictionaryWord } from "./types";

/*
  The household's Pictionary word history (migration 0214) — the use-cases over
  `PictionarySeenRepository`, with in-memory fakes for it and the word bank.
*/

function fakeSeenRepo(): PictionarySeenRepository & { rows: { word: string; tier: PictionaryTier }[] } {
  const rows: { word: string; tier: PictionaryTier }[] = [];
  return {
    rows,
    listSeen: (tier) => rows.filter((row) => row.tier === tier).map((row) => row.word),
    markSeen: (word, tier) => {
      const exists = rows.some(
        (row) => row.tier === tier && row.word.toLowerCase() === word.toLowerCase(),
      );
      if (!exists) rows.push({ word, tier });
    },
    clearSeen: (tier) => {
      const before = rows.length;
      const kept = rows.filter((row) => tier !== undefined && row.tier !== tier);
      rows.splice(0, rows.length, ...kept);
      return before - rows.length;
    },
  };
}

/** A word bank holding only `custom`, which is all these use-cases read from it. */
function fakeWordRepo(custom: StoredPictionaryWord[] = []): PictionaryWordRepository {
  return {
    listWords: (tier) => custom.filter((entry) => tier === undefined || entry.tier === tier),
    addWords: () => 0,
    deleteWord: () => false,
    clearWords: () => 0,
    countByTier: () => ({ easy: 0, medium: 0, hard: 0 }),
  };
}

describe("recordDealtWord", () => {
  it("remembers a dealt word and returns the tier's list", () => {
    const seen = fakeSeenRepo();
    const result = recordDealtWord(seen, fakeWordRepo(), { word: "house", tier: "easy" });
    expect(result).toEqual({ seen: ["house"], cycleRestarted: false });
    expect(listSeenWords(seen, "easy")).toEqual(["house"]);
  });

  it("records a word only once however often it is dealt", () => {
    const seen = fakeSeenRepo();
    recordDealtWord(seen, fakeWordRepo(), { word: "house", tier: "easy" });
    recordDealtWord(seen, fakeWordRepo(), { word: "House", tier: "easy" });
    expect(seen.rows).toHaveLength(1);
  });

  it("clears the tier and starts a new cycle once every word has been seen", () => {
    const seen = fakeSeenRepo();
    const words = PICTIONARY_WORDS.easy;
    for (const word of words.slice(0, -1)) {
      expect(recordDealtWord(seen, fakeWordRepo(), { word, tier: "easy" }).cycleRestarted).toBe(false);
    }
    const last = recordDealtWord(seen, fakeWordRepo(), { word: words[words.length - 1], tier: "easy" });
    expect(last).toEqual({ seen: [], cycleRestarted: true });
    expect(listSeenWords(seen, "easy")).toEqual([]);
  });

  it("counts custom words in the pool, so a cycle is not complete without them", () => {
    const seen = fakeSeenRepo();
    const words = fakeWordRepo([{ id: 1, word: "inside joke", tier: "easy", createdAt: "" }]);
    for (const word of PICTIONARY_WORDS.easy) recordDealtWord(seen, words, { word, tier: "easy" });
    expect(listSeenWords(seen, "easy")).toHaveLength(tierSize("easy"));

    expect(recordDealtWord(seen, words, { word: "inside joke", tier: "easy" }).cycleRestarted).toBe(true);
  });

  it("leaves other tiers alone when one cycle restarts", () => {
    const seen = fakeSeenRepo();
    recordDealtWord(seen, fakeWordRepo(), { word: "gravity", tier: "hard" });
    for (const word of PICTIONARY_WORDS.easy) recordDealtWord(seen, fakeWordRepo(), { word, tier: "easy" });
    expect(listSeenWords(seen, "hard")).toEqual(["gravity"]);
  });

  it("rejects an unknown tier and an empty word", () => {
    expect(() => recordDealtWord(fakeSeenRepo(), fakeWordRepo(), { word: "x", tier: "expert" })).toThrow();
    expect(() => recordDealtWord(fakeSeenRepo(), fakeWordRepo(), { word: "  ", tier: "easy" })).toThrow();
  });
});

describe("countSeenWords", () => {
  it("reports seen of total for every tier", () => {
    const seen = fakeSeenRepo();
    recordDealtWord(seen, fakeWordRepo(), { word: "house", tier: "easy" });
    expect(countSeenWords(seen, fakeWordRepo())).toEqual({
      easy: { seen: 1, total: tierSize("easy") },
      medium: { seen: 0, total: tierSize("medium") },
      hard: { seen: 0, total: tierSize("hard") },
    });
  });

  it("ignores seen words no longer in the pool", () => {
    const seen = fakeSeenRepo();
    seen.markSeen("a deleted custom word", "easy");
    expect(countSeenWords(seen, fakeWordRepo()).easy.seen).toBe(0);
  });
});

describe("resetSeenWords", () => {
  it("clears one tier, or every tier", () => {
    const seen = fakeSeenRepo();
    seen.markSeen("house", "easy");
    seen.markSeen("gravity", "hard");

    expect(resetSeenWords(seen, "easy")).toBe(1);
    expect(listSeenWords(seen, "hard")).toEqual(["gravity"]);
    expect(resetSeenWords(seen)).toBe(1);
    expect(seen.rows).toEqual([]);
  });

  it("rejects an unknown tier", () => {
    expect(() => resetSeenWords(fakeSeenRepo(), "expert")).toThrow();
  });
});
