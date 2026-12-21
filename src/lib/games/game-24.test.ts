import { describe, expect, it } from "vitest";
import {
  EMPTY_GAME24_STATS,
  GAME24_BUZZ_SECONDS,
  NEW_BUZZ_STATE,
  appendToken,
  assignCards,
  backspaceToken,
  buzzAnswer,
  buzzIn,
  buzzTimeout,
  classifyPuzzle,
  divideFractions,
  fraction,
  generatePuzzle,
  getHint,
  listPuzzles,
  nextBuzzDeal,
  parseGame24Stats,
  previewExpression,
  puzzleKey,
  recordRound,
  scoreRound,
  secondsLeft,
  solve24,
  validateExpression,
} from "./game-24";

/** A deterministic stand-in for Math.random. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

function expectEverySolutionValid(cards: number[]) {
  const { solutions } = solve24(cards);
  for (const solution of solutions) {
    expect(validateExpression(solution, cards), solution).toMatchObject({ valid: true });
  }
}

describe("fractions", () => {
  it("reduces and normalises the sign", () => {
    expect(fraction(6, -8)).toEqual({ num: -3, den: 4 });
    expect(fraction(0, -5)).toEqual({ num: 0, den: 1 });
  });

  it("refuses a zero denominator and a division by zero", () => {
    expect(() => fraction(1, 0)).toThrow(RangeError);
    expect(divideFractions(fraction(3), fraction(0))).toBeUndefined();
  });
});

describe("solve24", () => {
  it("finds the 3 × 8 kind of answer", () => {
    for (const cards of [
      [3, 4, 2, 6],
      [8, 7, 4, 1],
    ]) {
      const result = solve24(cards);
      expect(result.solvable).toBe(true);
      expect(result.solutions.length).toBeGreaterThan(0);
      expectEverySolutionValid(cards);
    }
  });

  it("finds answers that pass through a fraction", () => {
    const cases: [number[], string][] = [
      [[3, 3, 8, 8], "8 / (3 - 8 / 3)"],
      [[1, 5, 5, 5], "(5 - 1 / 5) * 5"],
      [[1, 3, 4, 6], "6 / (1 - 3 / 4)"],
    ];
    for (const [cards, known] of cases) {
      const result = solve24(cards);
      expect(result.solvable).toBe(true);
      // The known answer is accepted, and the solver's own list agrees on its value.
      expect(validateExpression(known, cards).valid).toBe(true);
      expectEverySolutionValid(cards);
    }
    expect(solve24([3, 3, 8, 8]).solutions).toContain("8 / (3 - 8 / 3)");
  });

  it("says so when there is no answer", () => {
    expect(solve24([1, 1, 1, 1])).toEqual({ solvable: false, solutions: [] });
  });

  it("does not list the same answer twice", () => {
    const { solutions } = solve24([2, 3, 4, 6]);
    expect(new Set(solutions).size).toBe(solutions.length);
    expect(solutions.filter((s) => s === "3 * 8" || s === "8 * 3")).toHaveLength(0);
  });
});

describe("classifyPuzzle", () => {
  it("rates deals that need a fraction as hard", () => {
    expect(classifyPuzzle([3, 3, 8, 8])).toBe("hard");
    expect(classifyPuzzle([1, 5, 5, 5])).toBe("hard");
    expect(classifyPuzzle([1, 3, 4, 6])).toBe("hard");
  });

  it("rates a final multiplication of whole numbers, or a plain sum, as easy", () => {
    expect(classifyPuzzle([3, 4, 2, 6])).toBe("easy");
    expect(classifyPuzzle([8, 7, 4, 1])).toBe("easy");
    expect(classifyPuzzle([6, 6, 6, 6])).toBe("easy");
  });

  it("rates whole-number answers that never end in a multiplication as medium", () => {
    // (10 × 10 − 4) ÷ 4: whole numbers throughout, but the last step is a division.
    expect(classifyPuzzle([4, 4, 10, 10])).toBe("medium");
  });

  it("returns null for an unsolvable or malformed deal", () => {
    expect(classifyPuzzle([1, 1, 1, 1])).toBeNull();
    expect(classifyPuzzle([3, 8])).toBeNull();
  });
});

describe("listPuzzles and generatePuzzle", () => {
  it("knows the solvable deals of each deck", () => {
    expect(listPuzzles("1-9")).toHaveLength(404);
    expect(listPuzzles("1-13")).toHaveLength(1362);
  });

  it("deals only solvable cards at the asked tier and deck", () => {
    const random = seeded(7);
    for (const tier of ["easy", "medium", "hard"] as const) {
      for (let i = 0; i < 25; i += 1) {
        const puzzle = generatePuzzle(tier, { deck: "1-13", random });
        expect(puzzle.difficulty).toBe(tier);
        expect(puzzle.numbers).toHaveLength(4);
        expect(puzzle.numbers.every((n) => n >= 1 && n <= 13)).toBe(true);
        expect(solve24(puzzle.numbers).solvable).toBe(true);
        expect(classifyPuzzle(puzzle.numbers)).toBe(tier);
      }
    }
  });

  it("keeps 1-9 deals to single digits and never repeats the avoided deal", () => {
    const random = seeded(11);
    let previous: string | undefined;
    for (let i = 0; i < 50; i += 1) {
      const puzzle = generatePuzzle("all", { deck: "1-9", random, avoid: previous });
      expect(puzzle.numbers.every((n) => n >= 1 && n <= 9)).toBe(true);
      expect(puzzleKey(puzzle.numbers)).not.toBe(previous);
      previous = puzzleKey(puzzle.numbers);
    }
  });
});

describe("validateExpression", () => {
  const cards = [3, 4, 2, 6];

  it("accepts an exact answer, with × and ÷ written either way", () => {
    expect(validateExpression("3 * (6 + 4 - 2)", cards)).toMatchObject({
      valid: true,
      reason: "Exact match: 24!",
    });
    expect(validateExpression("8 ÷ (3 − 8 ÷ 3)", [3, 3, 8, 8]).valid).toBe(true);
    expect(validateExpression("(4 × 6) × (3 − 2)", cards).valid).toBe(true);
  });

  it("follows operator precedence", () => {
    // 2 + 3 × 6 − 4 = 16, not (2 + 3) × 6 − 4 = 26.
    expect(validateExpression("2 + 3 * 6 - 4", cards)).toMatchObject({
      valid: false,
      reason: "Evaluates to 16, not 24.",
    });
  });

  it("refuses cards joined into a bigger number", () => {
    const verdict = validateExpression("24 * 1", [2, 4, 1, 1]);
    expect(verdict.valid).toBe(false);
    expect(verdict.reason).toMatch(/can't be joined/);
  });

  it("refuses a card used twice", () => {
    const verdict = validateExpression("6 * 4 * (3 - 2) * 6", cards);
    expect(verdict.valid).toBe(false);
    expect(verdict.reason).toMatch(/Use each dealt number once/);
  });

  it("refuses a card left out", () => {
    const verdict = validateExpression("6 * 4", cards);
    expect(verdict.valid).toBe(false);
    expect(verdict.reason).toBe("Use each dealt number once: you left out 3.");
  });

  it("refuses a division by zero", () => {
    expect(validateExpression("3 / (2 - 2) + 1", [3, 2, 2, 1])).toMatchObject({
      valid: false,
      reason: "Division by zero: that step has no answer.",
    });
  });

  it("refuses characters that are not allowed", () => {
    for (const bad of ["3 ^ 2 + 4 + 6", "sqrt(4) * 6 * 3 * 2", "3.0 * 8", "3 x 8 * 2 * 6"]) {
      const verdict = validateExpression(bad, cards);
      expect(verdict.valid, bad).toBe(false);
      expect(verdict.reason, bad).toMatch(/isn't allowed/);
    }
  });

  it("refuses unary minus and malformed expressions", () => {
    expect(validateExpression("-3 + 4 * 6 + 2", cards).reason).toMatch(/Negative numbers/);
    expect(validateExpression("(3 + 4 * 6 - 2", cards).reason).toMatch(/never closed/);
    expect(validateExpression("3 + 4 * 6 -", cards).reason).toMatch(/unfinished/);
    expect(validateExpression("3 4 * 6 2", cards).reason).toMatch(/operator between/);
    expect(validateExpression("   ", cards).valid).toBe(false);
  });

  it("refuses a number that was never dealt", () => {
    expect(validateExpression("8 * 3 * (6 - 4 - 2 + 1)", cards).reason).toBe(
      "8 isn't one of the dealt cards.",
    );
  });

  it("reports a fractional value exactly", () => {
    expect(validateExpression("3 / 2 + 4 + 6", cards).reason).toBe("Evaluates to 23/2, not 24.");
  });
});

describe("previewExpression", () => {
  it("evaluates a complete draft and stays quiet on an incomplete one", () => {
    expect(previewExpression("8 / 3")).toEqual({ num: 8, den: 3 });
    expect(previewExpression("8 / (3 -")).toBeUndefined();
    expect(previewExpression("8 / 0")).toBeUndefined();
  });
});

describe("draft editing", () => {
  it("spaces tokens, but not inside brackets", () => {
    let draft = "";
    for (const token of ["8", "/", "(", "3", "-", "8", "/", "3", ")"]) {
      draft = appendToken(draft, token);
    }
    expect(draft).toBe("8 / (3 - 8 / 3)");
  });

  it("backspaces a whole number, then single characters", () => {
    expect(backspaceToken("3 * 12")).toBe("3 *");
    expect(backspaceToken("3 *")).toBe("3");
    expect(backspaceToken("(3)")).toBe("(3");
    expect(backspaceToken("")).toBe("");
  });

  it("marks the clicked instance of a duplicate card", () => {
    const deal = [8, 3, 8, 3];
    // The second 8 (index 2) was clicked, so it is the one marked used.
    expect(assignCards("8", deal, [2])).toEqual([false, false, true, false]);
    expect(assignCards("8 / (3 - 8 / 3)", deal, [2, 1, 0, 3])).toEqual([true, true, true, true]);
  });

  it("frees a card when its number leaves the draft", () => {
    const deal = [8, 3, 8, 3];
    expect(assignCards("8 /", deal, [0, 2])).toEqual([true, false, false, false]);
    expect(assignCards("", deal, [0, 2])).toEqual([false, false, false, false]);
  });

  it("marks typed numbers without any clicks, and ignores numbers not dealt", () => {
    expect(assignCards("3 * 8 + 9", [8, 3, 1, 1])).toEqual([true, true, false, false]);
  });
});

describe("getHint", () => {
  it("names a factor target on step 1 without the full answer", () => {
    const hint = getHint([3, 4, 2, 6], 1);
    expect(hint?.step).toBe(1);
    expect(hint?.text).toMatch(/× .* = 24/);
    expect(hint?.solution).toBeUndefined();
  });

  it("gives a full, valid answer on step 2", () => {
    const hint = getHint([3, 3, 8, 8], 2);
    expect(hint?.solution).toBeDefined();
    expect(validateExpression(hint?.solution ?? "", [3, 3, 8, 8]).valid).toBe(true);
  });

  it("warns that a hard deal needs a fraction", () => {
    expect(getHint([1, 5, 5, 5], 1)?.text).toMatch(/fraction/);
  });

  it("has nothing to say about an unsolvable deal", () => {
    expect(getHint([1, 1, 1, 1], 1)).toBeUndefined();
  });
});

describe("scoring and stats", () => {
  it("scores by tier, and nothing when assisted", () => {
    expect(scoreRound("easy", false)).toBe(1);
    expect(scoreRound("medium", false)).toBe(2);
    expect(scoreRound("hard", false)).toBe(3);
    expect(scoreRound("hard", true)).toBe(0);
  });

  it("counts a streak and ends it on a skip or an assisted solve", () => {
    let stats = recordRound(EMPTY_GAME24_STATS, { kind: "solved", difficulty: "hard", assisted: false });
    stats = recordRound(stats, { kind: "solved", difficulty: "easy", assisted: false });
    expect(stats).toMatchObject({ points: 4, solved: 2, streak: 2, bestStreak: 2 });
    expect(stats.solvedByDifficulty).toEqual({ easy: 1, medium: 0, hard: 1 });

    stats = recordRound(stats, { kind: "skipped" });
    expect(stats).toMatchObject({ streak: 0, bestStreak: 2 });
    stats = recordRound(stats, { kind: "solved", difficulty: "medium", assisted: true });
    expect(stats).toMatchObject({ points: 4, solved: 2, streak: 0 });
  });

  it("reads stored stats defensively", () => {
    expect(parseGame24Stats(null)).toEqual(EMPTY_GAME24_STATS);
    expect(parseGame24Stats("not json")).toEqual(EMPTY_GAME24_STATS);
    expect(parseGame24Stats('{"points":5,"streak":-2,"solvedByDifficulty":{"hard":"x"}}')).toEqual({
      ...EMPTY_GAME24_STATS,
      points: 5,
    });
    const round = recordRound(EMPTY_GAME24_STATS, { kind: "solved", difficulty: "easy", assisted: false });
    expect(parseGame24Stats(JSON.stringify(round))).toEqual(round);
  });

  it("counts down in whole seconds and stops at zero", () => {
    expect(secondsLeft(10_000, 0)).toBe(10);
    expect(secondsLeft(10_000, 9_001)).toBe(1);
    expect(secondsLeft(10_000, 12_000)).toBe(0);
  });
});

describe("buzz-in", () => {
  it("gives the first buzzer the floor and ignores the second", () => {
    const state = buzzIn(buzzIn(NEW_BUZZ_STATE, 1, 1_000), 0, 1_500);
    expect(state.answering).toBe(1);
    expect(state.answerEndsAt).toBe(1_000 + GAME24_BUZZ_SECONDS * 1000);
  });

  it("scores a right answer and ends the deal", () => {
    const state = buzzAnswer(buzzIn(NEW_BUZZ_STATE, 0, 0), true, 3);
    expect(state.scores).toEqual([3, 0]);
    expect(state.finished).toEqual({ winner: 0 });
    // Nobody can buzz on a finished deal.
    expect(buzzIn(state, 1, 10)).toBe(state);
  });

  it("locks out a wrong answer, and ends the deal when both are out", () => {
    let state = buzzAnswer(buzzIn(NEW_BUZZ_STATE, 0, 0), false, 2);
    expect(state.lockedOut).toEqual([true, false]);
    expect(state.finished).toBeNull();
    expect(buzzIn(state, 0, 10)).toBe(state);

    state = buzzIn(state, 1, 20);
    state = buzzTimeout(state, 20 + GAME24_BUZZ_SECONDS * 1000 - 1);
    expect(state.answering).toBe(1);
    state = buzzTimeout(state, 20 + GAME24_BUZZ_SECONDS * 1000);
    expect(state.lockedOut).toEqual([true, true]);
    expect(state.finished).toEqual({ winner: null });
  });

  it("keeps the scores into the next deal", () => {
    const won = buzzAnswer(buzzIn(NEW_BUZZ_STATE, 1, 0), true, 2);
    expect(nextBuzzDeal(won)).toEqual({ ...NEW_BUZZ_STATE, scores: [0, 2] });
  });
});
