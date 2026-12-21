/**
 * The 24 Game: four cards, + − × ÷ and brackets, make exactly 24.
 *
 * Everything the game decides lives here — the solver, the deal generator and its
 * difficulty rating, the answer checker, the hints, the scoring and the two-player
 * buzz-in rules. `game-24-view.tsx` only presents.
 *
 * ## Exact arithmetic
 *
 * Every value is a reduced fraction, never a float. `8 / (3 - 8 / 3)` passes through
 * 1/3, and in floating point that comes back as 23.999999999999996 — a correct answer
 * the game would mark wrong. Plain integers rather than BigInt: four cards of at most 13
 * can never push a numerator or denominator past a few hundred thousand, far inside the
 * safe-integer range, and plain numbers keep the generator fast enough to rate every
 * possible deal in the browser.
 *
 * ## What is allowed
 *
 * The four binary operations and brackets. No unary minus, no joining cards into a
 * bigger number (a 2 and a 4 are not 24), nothing else. The answer checker parses the
 * expression itself; nothing here calls `eval` or `new Function`.
 */

import type { Random } from "./game-2048";

/* ---------------------------------------------------------------------------------
   Constants.
--------------------------------------------------------------------------------- */

export const GAME24_TARGET = 24;

export const GAME24_DIFFICULTIES = ["easy", "medium", "hard"] as const;
export type Game24Difficulty = (typeof GAME24_DIFFICULTIES)[number];

/** What the difficulty picker can ask for: one tier, or any solvable deal. */
export type Game24DifficultyFilter = Game24Difficulty | "all";

/**
 * Which cards can be dealt. `1-13` is a full suit with the court cards counted as
 * 11–13 and the Ace as 1, which makes far more deals possible than digits alone.
 */
export const GAME24_DECKS = ["1-9", "1-13"] as const;
export type Game24Deck = (typeof GAME24_DECKS)[number];

/** Points per solved deal, by difficulty. An assisted solve scores nothing. */
export const GAME24_POINTS: Record<Game24Difficulty, number> = { easy: 1, medium: 2, hard: 3 };

/** A sprint's length. */
export const GAME24_SPRINT_SECONDS = 60;

/** How long a player who buzzes in has to answer. */
export const GAME24_BUZZ_SECONDS = 15;

/* ---------------------------------------------------------------------------------
   Exact fractions.
--------------------------------------------------------------------------------- */

/** A reduced fraction. `den` is always positive; zero is always `0/1`. */
export interface Fraction {
  readonly num: number;
  readonly den: number;
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    [x, y] = [y, x % y];
  }
  return x || 1;
}

/** Builds a reduced fraction. Throws on a zero denominator — callers guard first. */
export function fraction(num: number, den = 1): Fraction {
  if (den === 0) throw new RangeError("A fraction cannot have a zero denominator.");
  if (num === 0) return { num: 0, den: 1 };
  const sign = den < 0 ? -1 : 1;
  const divisor = gcd(num, den);
  return { num: (sign * num) / divisor, den: (sign * den) / divisor };
}

export function addFractions(a: Fraction, b: Fraction): Fraction {
  return fraction(a.num * b.den + b.num * a.den, a.den * b.den);
}

export function subtractFractions(a: Fraction, b: Fraction): Fraction {
  return fraction(a.num * b.den - b.num * a.den, a.den * b.den);
}

export function multiplyFractions(a: Fraction, b: Fraction): Fraction {
  return fraction(a.num * b.num, a.den * b.den);
}

/** `a / b`, or undefined when `b` is zero. */
export function divideFractions(a: Fraction, b: Fraction): Fraction | undefined {
  if (b.num === 0) return undefined;
  return fraction(a.num * b.den, a.den * b.num);
}

export function isWholeNumber(value: Fraction): boolean {
  return value.den === 1;
}

function isTarget(value: Fraction): boolean {
  return value.den === 1 && value.num === GAME24_TARGET;
}

/** `24`, `-5` or `23/2`. */
export function formatFraction(value: Fraction): string {
  return value.den === 1 ? `${value.num}` : `${value.num}/${value.den}`;
}

function fractionKey(value: Fraction): string {
  return `${value.num}/${value.den}`;
}

/* ---------------------------------------------------------------------------------
   The solver.
--------------------------------------------------------------------------------- */

type Operator = "+" | "-" | "*" | "/";

/** One value built from some of the cards, with the expression that builds it. */
interface SolutionNode {
  value: Fraction;
  expr: string;
  /** The last operation applied, or null for a bare card. Drives bracketing. */
  op: Operator | null;
  /** True when every step on the way, including this one, is a whole number. */
  wholeSteps: boolean;
  left?: SolutionNode;
  right?: SolutionNode;
}

function leaf(card: number): SolutionNode {
  return { value: fraction(card), expr: `${card}`, op: null, wholeSteps: true };
}

function isAdditive(node: SolutionNode): boolean {
  return node.op === "+" || node.op === "-";
}

function bracket(node: SolutionNode, needed: boolean): string {
  return needed ? `(${node.expr})` : node.expr;
}

/**
 * The expression for `left op right` with only the brackets precedence needs:
 * `8 / (3 - 8 / 3)`, not `(8 / (3 - (8 / 3)))`.
 */
function joinExpression(left: SolutionNode, op: Operator, right: SolutionNode): string {
  switch (op) {
    case "+":
      return `${left.expr} + ${right.expr}`;
    case "-":
      return `${left.expr} - ${bracket(right, isAdditive(right))}`;
    case "*":
      return `${bracket(left, isAdditive(left))} * ${bracket(right, isAdditive(right))}`;
    case "/":
      return `${bracket(left, isAdditive(left))} / ${bracket(right, right.op !== null)}`;
  }
}

function makeNode(
  left: SolutionNode,
  op: Operator,
  right: SolutionNode,
  value: Fraction,
): SolutionNode {
  return {
    value,
    expr: joinExpression(left, op, right),
    op,
    wholeSteps: left.wholeSteps && right.wholeSteps && isWholeNumber(value),
    left,
    right,
  };
}

/**
 * Every value one step can make from `a` and `b`: a + b, a − b, b − a, a × b, a ÷ b
 * and b ÷ a, skipping a division by zero.
 *
 * The two commutative operations are written smaller-expression-first, so `3 * 8` and
 * `8 * 3` come out as one string and the de-duplication catches them.
 */
function combinePair(a: SolutionNode, b: SolutionNode): SolutionNode[] {
  const [first, second] = a.expr <= b.expr ? [a, b] : [b, a];
  const out: SolutionNode[] = [
    makeNode(first, "+", second, addFractions(a.value, b.value)),
    makeNode(first, "*", second, multiplyFractions(a.value, b.value)),
    makeNode(a, "-", b, subtractFractions(a.value, b.value)),
    makeNode(b, "-", a, subtractFractions(b.value, a.value)),
  ];
  const aOverB = divideFractions(a.value, b.value);
  if (aOverB) out.push(makeNode(a, "/", b, aOverB));
  const bOverA = divideFractions(b.value, a.value);
  if (bOverA) out.push(makeNode(b, "/", a, bOverA));
  return out;
}

function search(nodes: SolutionNode[], found: Map<string, SolutionNode>): void {
  if (nodes.length === 1) {
    if (isTarget(nodes[0].value) && !found.has(nodes[0].expr)) {
      found.set(nodes[0].expr, nodes[0]);
    }
    return;
  }
  for (let i = 0; i < nodes.length; i += 1) {
    for (let j = i + 1; j < nodes.length; j += 1) {
      const rest = nodes.filter((_, index) => index !== i && index !== j);
      for (const combined of combinePair(nodes[i], nodes[j])) {
        search([...rest, combined], found);
      }
    }
  }
}

/** Shortest first, then alphabetical, so the list reads simplest-answer-first. */
function bySimplicity(a: string, b: string): number {
  return a.length - b.length || a.localeCompare(b);
}

function solutionNodes(cards: readonly number[]): SolutionNode[] {
  const found = new Map<string, SolutionNode>();
  search(cards.map(leaf), found);
  return [...found.values()].sort((a, b) => bySimplicity(a.expr, b.expr));
}

export interface Game24Solution {
  solvable: boolean;
  /** Distinct answers, written with `*` and `/`, simplest first. */
  solutions: string[];
}

/**
 * Every way to make 24 from `cards`, each card used once.
 *
 * Combines every unordered pair with all six operations and recurses on the shorter
 * list, so every bracketing is reached. Answers that differ only by the order of a sum
 * or a product are collapsed; ones that differ in grouping are kept, since they are
 * different ways to think about the deal.
 */
export function solve24(cards: readonly number[]): Game24Solution {
  const solutions = solutionNodes(cards).map((node) => node.expr);
  return { solvable: solutions.length > 0, solutions };
}

/** `8 / (3 - 8 / 3)` as `8 ÷ (3 − 8 ÷ 3)`, for showing an answer to a person. */
export function prettyExpression(expr: string): string {
  return expr.replace(/\*/g, "×").replace(/\//g, "÷").replace(/-/g, "−");
}

/* ---------------------------------------------------------------------------------
   Difficulty.
--------------------------------------------------------------------------------- */

/**
 * Everything a set of cards can make, and whether each value can be reached with whole
 * numbers at every step. The generator rates every deal in a deck, so this is the fast
 * path: values only, no expression strings, memoised by the sorted cards.
 */
type Reach = Map<string, { value: Fraction; wholeSteps: boolean }>;

const reachMemo = new Map<string, Reach>();

function sixResults(a: Fraction, b: Fraction): { op: Operator; value: Fraction }[] {
  const out: { op: Operator; value: Fraction }[] = [
    { op: "+", value: addFractions(a, b) },
    { op: "*", value: multiplyFractions(a, b) },
    { op: "-", value: subtractFractions(a, b) },
    { op: "-", value: subtractFractions(b, a) },
  ];
  const aOverB = divideFractions(a, b);
  if (aOverB) out.push({ op: "/", value: aOverB });
  const bOverA = divideFractions(b, a);
  if (bOverA) out.push({ op: "/", value: bOverA });
  return out;
}

/**
 * The ways to split `cards` into two non-empty groups, each unordered split once.
 * Every expression tree's last operation splits the cards this way, so searching the
 * splits recursively reaches every tree.
 */
function splits(cards: readonly number[]): [number[], number[]][] {
  const out: [number[], number[]][] = [];
  const full = (1 << cards.length) - 1;
  // Only masks containing card 0, so {A | B} and {B | A} are not both visited.
  for (let mask = 1; mask < full; mask += 2) {
    const left: number[] = [];
    const right: number[] = [];
    cards.forEach((card, index) => ((mask >> index) & 1 ? left : right).push(card));
    out.push([left, right]);
  }
  return out;
}

function reach(cards: readonly number[]): Reach {
  const sorted = [...cards].sort((a, b) => a - b);
  const key = sorted.join(",");
  const cached = reachMemo.get(key);
  if (cached) return cached;

  const result: Reach = new Map();
  if (sorted.length === 1) {
    const value = fraction(sorted[0]);
    result.set(fractionKey(value), { value, wholeSteps: true });
  } else {
    for (const [leftCards, rightCards] of splits(sorted)) {
      for (const l of reach(leftCards).values()) {
        for (const r of reach(rightCards).values()) {
          for (const { value } of sixResults(l.value, r.value)) {
            const whole = l.wholeSteps && r.wholeSteps && isWholeNumber(value);
            const valueKey = fractionKey(value);
            const existing = result.get(valueKey);
            if (!existing) result.set(valueKey, { value, wholeSteps: whole });
            else if (whole && !existing.wholeSteps) existing.wholeSteps = true;
          }
        }
      }
    }
  }
  reachMemo.set(key, result);
  return result;
}

/**
 * How hard a deal is, or null when it has no answer.
 *
 * - **Easy**: a whole-number answer whose last step is a multiplication — "make 3 and
 *   8, multiply", "keep the 6 aside and make 4" — or one that is just the four cards
 *   added up.
 * - **Medium**: whole-number answers exist, but none ends in a multiplication, so the
 *   player has to find a subtraction or division route (`(10 × 10 − 4) ÷ 4`).
 * - **Hard**: every answer passes through a fraction, like `8 ÷ (3 − 8 ÷ 3)`.
 */
export function classifyPuzzle(cards: readonly number[]): Game24Difficulty | null {
  if (cards.length !== 4) return null;
  let solvable = false;
  let wholeAnswer = false;
  let easy = cards.reduce((sum, card) => sum + card, 0) === GAME24_TARGET;

  for (const [leftCards, rightCards] of splits(cards)) {
    for (const l of reach(leftCards).values()) {
      for (const r of reach(rightCards).values()) {
        for (const { op, value } of sixResults(l.value, r.value)) {
          if (!isTarget(value)) continue;
          solvable = true;
          if (l.wholeSteps && r.wholeSteps) {
            wholeAnswer = true;
            if (op === "*") easy = true;
          }
        }
      }
    }
  }

  if (!solvable) return null;
  if (easy) return "easy";
  return wholeAnswer ? "medium" : "hard";
}

/* ---------------------------------------------------------------------------------
   Dealing.
--------------------------------------------------------------------------------- */

export interface Game24Puzzle {
  /** The four cards, in the order they are dealt onto the table. */
  numbers: number[];
  difficulty: Game24Difficulty;
}

function deckTop(deck: Game24Deck): number {
  return deck === "1-13" ? 13 : 9;
}

/** Every distinct deal as sorted cards, built once per deck and kept. */
const puzzleMemo = new Map<Game24Deck, readonly Game24Puzzle[]>();

/**
 * Every solvable deal in `deck`, with its rating: 404 of the 495 possible for 1–9.
 * Each multiset of four cards appears once, sorted ascending.
 */
export function listPuzzles(deck: Game24Deck): readonly Game24Puzzle[] {
  const cached = puzzleMemo.get(deck);
  if (cached) return cached;

  const top = deckTop(deck);
  const out: Game24Puzzle[] = [];
  for (let a = 1; a <= top; a += 1) {
    for (let b = a; b <= top; b += 1) {
      for (let c = b; c <= top; c += 1) {
        for (let d = c; d <= top; d += 1) {
          const numbers = [a, b, c, d];
          const difficulty = classifyPuzzle(numbers);
          if (difficulty) out.push({ numbers, difficulty });
        }
      }
    }
  }
  puzzleMemo.set(deck, out);
  return out;
}

/** A stable key for a deal regardless of card order, for "don't repeat the last one". */
export function puzzleKey(numbers: readonly number[]): string {
  return [...numbers].sort((a, b) => a - b).join(",");
}

function shuffled(numbers: readonly number[], random: Random): number[] {
  const out = [...numbers];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * A random deal that is guaranteed to have an answer, at the asked difficulty.
 *
 * Drawn from the full list of solvable deals rather than by dealing at random and
 * retrying, so a rare tier (Hard is under a tenth of the 1–9 deck) costs the same as a
 * common one. `avoid` is the previous deal's `puzzleKey`, so Skip never re-deals the
 * same four cards.
 */
export function generatePuzzle(
  difficulty: Game24DifficultyFilter,
  options: { deck?: Game24Deck; random?: Random; avoid?: string } = {},
): Game24Puzzle {
  const { deck = "1-9", random = Math.random, avoid } = options;
  const all = listPuzzles(deck);
  const tier = difficulty === "all" ? all : all.filter((p) => p.difficulty === difficulty);
  const fresh = tier.filter((p) => puzzleKey(p.numbers) !== avoid);
  const pool = fresh.length > 0 ? fresh : tier;
  const picked = pool[Math.floor(random() * pool.length)];
  return { numbers: shuffled(picked.numbers, random), difficulty: picked.difficulty };
}

/* ---------------------------------------------------------------------------------
   Reading an answer.
--------------------------------------------------------------------------------- */

type Token =
  | { kind: "number"; value: number; text: string }
  | { kind: "op"; op: Operator }
  | { kind: "open" }
  | { kind: "close" };

type Ast =
  | { kind: "number"; value: number }
  | { kind: "binary"; op: Operator; left: Ast; right: Ast };

/** × → *, ÷ → /, and the typographic minus → -. Nothing else is rewritten. */
export function normalizeExpression(text: string): string {
  return text.replace(/×/g, "*").replace(/÷/g, "/").replace(/−/g, "-");
}

const ALLOWED = /^[0-9+\-*/()\s]$/;

function tokenize(text: string): Token[] | { error: string } {
  const tokens: Token[] = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (!ALLOWED.test(ch)) {
      return { error: `"${ch}" isn't allowed. Use only the cards, + − × ÷ and brackets.` };
    }
    if (/\s/.test(ch)) {
      i += 1;
    } else if (/[0-9]/.test(ch)) {
      let end = i;
      while (end < text.length && /[0-9]/.test(text[end])) end += 1;
      const digits = text.slice(i, end);
      tokens.push({ kind: "number", value: Number(digits), text: digits });
      i = end;
    } else if (ch === "(") {
      tokens.push({ kind: "open" });
      i += 1;
    } else if (ch === ")") {
      tokens.push({ kind: "close" });
      i += 1;
    } else {
      tokens.push({ kind: "op", op: ch as Operator });
      i += 1;
    }
  }
  return tokens;
}

class ParseError extends Error {}

/**
 * Recursive descent with the usual precedence: × and ÷ bind tighter than + and −,
 * brackets override, and equal precedence groups left to right.
 *
 *   expression := term (("+" | "-") term)*
 *   term       := factor (("*" | "/") factor)*
 *   factor     := number | "(" expression ")"
 */
function parse(tokens: Token[]): Ast {
  let position = 0;
  const peek = (): Token | undefined => tokens[position];

  function expression(): Ast {
    let node = term();
    for (let next = peek(); next?.kind === "op" && (next.op === "+" || next.op === "-"); next = peek()) {
      position += 1;
      node = { kind: "binary", op: next.op, left: node, right: term() };
    }
    return node;
  }

  function term(): Ast {
    let node = factor();
    for (let next = peek(); next?.kind === "op" && (next.op === "*" || next.op === "/"); next = peek()) {
      position += 1;
      node = { kind: "binary", op: next.op, left: node, right: factor() };
    }
    return node;
  }

  function factor(): Ast {
    const token = peek();
    if (!token) throw new ParseError("The expression is unfinished.");
    if (token.kind === "number") {
      position += 1;
      return { kind: "number", value: token.value };
    }
    if (token.kind === "open") {
      position += 1;
      const inner = expression();
      if (peek()?.kind !== "close") throw new ParseError("A bracket is opened but never closed.");
      position += 1;
      return inner;
    }
    if (token.kind === "close") throw new ParseError("There's a closing bracket with nothing before it.");
    if (token.op === "-") {
      throw new ParseError("Negative numbers aren't allowed. Subtract one card from another instead.");
    }
    throw new ParseError(`A number is missing before "${prettyExpression(token.op)}".`);
  }

  const tree = expression();
  const extra = peek();
  if (extra) {
    if (extra.kind === "close") throw new ParseError("There's a closing bracket with no opening one.");
    throw new ParseError("Two values are next to each other. Put an operator between them.");
  }
  return tree;
}

function evaluate(node: Ast): Fraction | "division-by-zero" {
  if (node.kind === "number") return fraction(node.value);
  const left = evaluate(node.left);
  if (left === "division-by-zero") return left;
  const right = evaluate(node.right);
  if (right === "division-by-zero") return right;
  switch (node.op) {
    case "+":
      return addFractions(left, right);
    case "-":
      return subtractFractions(left, right);
    case "*":
      return multiplyFractions(left, right);
    case "/":
      return divideFractions(left, right) ?? "division-by-zero";
  }
}

function parseExpression(text: string): { ast: Ast; tokens: Token[] } | { error: string } {
  const normalized = normalizeExpression(text);
  if (normalized.trim() === "") return { error: "Build an expression first." };
  const tokens = tokenize(normalized);
  if ("error" in tokens) return tokens;
  try {
    return { ast: parse(tokens), tokens };
  } catch (error) {
    if (error instanceof ParseError) return { error: error.message };
    throw error;
  }
}

export interface Game24Verdict {
  valid: boolean;
  /** What the expression came to, when it could be worked out. */
  value?: Fraction;
  /** One sentence for the player: why it failed, or "Exact match: 24!". */
  reason: string;
}

function countValues(values: readonly number[]): Map<number, number> {
  const counts = new Map<number, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return counts;
}

/**
 * Checks a player's answer against the dealt cards.
 *
 * In order: only allowed characters; a well-formed expression; every number is one of
 * the dealt cards (so a 2 and a 4 typed together as 24 is refused); each card used
 * exactly once, none skipped; no division by zero; and the value is exactly 24.
 */
export function validateExpression(expr: string, targetNums: readonly number[]): Game24Verdict {
  const parsed = parseExpression(expr);
  if ("error" in parsed) return { valid: false, reason: parsed.error };

  const dealt = countValues(targetNums);
  const literals = parsed.tokens.flatMap((token) => (token.kind === "number" ? [token] : []));

  for (const literal of literals) {
    if (dealt.has(literal.value)) continue;
    const joined =
      literal.text.length > 1 && [...literal.text].every((digit) => dealt.has(Number(digit)));
    return {
      valid: false,
      reason: joined
        ? `Cards can't be joined into bigger numbers: ${literal.text} isn't a dealt card.`
        : `${literal.text} isn't one of the dealt cards.`,
    };
  }

  const used = countValues(literals.map((literal) => literal.value));
  for (const [card, available] of dealt) {
    const count = used.get(card) ?? 0;
    if (count > available) {
      return {
        valid: false,
        reason:
          available === 1
            ? `Use each dealt number once: ${card} is used ${count} times.`
            : `Use each dealt number once: there are only ${available} ${card}s.`,
      };
    }
    if (count < available) {
      return { valid: false, reason: `Use each dealt number once: you left out ${card}.` };
    }
  }

  const value = evaluate(parsed.ast);
  if (value === "division-by-zero") {
    return { valid: false, reason: "Division by zero: that step has no answer." };
  }
  if (!isTarget(value)) {
    return { valid: false, value, reason: `Evaluates to ${formatFraction(value)}, not 24.` };
  }
  return { valid: true, value, reason: "Exact match: 24!" };
}

/**
 * What a draft comes to so far, for the live preview, or undefined while it is not yet
 * a complete expression. Card use is not checked here — that is `validateExpression`'s
 * job, on submit.
 */
export function previewExpression(expr: string): Fraction | undefined {
  const parsed = parseExpression(expr);
  if ("error" in parsed) return undefined;
  const value = evaluate(parsed.ast);
  return value === "division-by-zero" ? undefined : value;
}

/* ---------------------------------------------------------------------------------
   Editing a draft with the on-screen buttons.
--------------------------------------------------------------------------------- */

/** The numbers in a draft, in the order they appear, even before it is complete. */
export function extractNumbers(draft: string): number[] {
  return (normalizeExpression(draft).match(/[0-9]+/g) ?? []).map(Number);
}

/**
 * Appends a card or an operator. Spaced like the solver writes, except straight after
 * an opening bracket and straight before a closing one: `(3 - 8 / 3)`.
 */
export function appendToken(draft: string, token: string): string {
  const trimmed = draft.trimEnd();
  if (trimmed === "") return token;
  if (trimmed.endsWith("(") || token === ")") return `${trimmed}${token}`;
  return `${trimmed} ${token}`;
}

/** Removes the last whole number, or else the last character. */
export function backspaceToken(draft: string): string {
  const trimmed = draft.trimEnd();
  const withoutNumber = trimmed.replace(/[0-9]+$/, "");
  const next = withoutNumber !== trimmed ? withoutNumber : trimmed.slice(0, -1);
  return next.trimEnd();
}

/**
 * Which card on the table each number in the draft belongs to, as one flag per card.
 *
 * Worked out from the draft text, so typing, Backspace and Clear all keep the cards
 * right without a separate record to fall out of step. `clickOrder` is the card indices
 * in the order they were clicked: with two 8s on the table, the 8 that was actually
 * clicked lights up rather than whichever comes first. A typed number with no matching
 * free card marks nothing; the answer check reports it on submit.
 */
export function assignCards(
  draft: string,
  deal: readonly number[],
  clickOrder: readonly number[] = [],
): boolean[] {
  const used = deal.map(() => false);
  const preference = [
    ...new Set([...clickOrder.filter((i) => i >= 0 && i < deal.length), ...deal.keys()]),
  ];
  for (const value of extractNumbers(draft)) {
    const index = preference.find((i) => !used[i] && deal[i] === value);
    if (index !== undefined) used[index] = true;
  }
  return used;
}

/* ---------------------------------------------------------------------------------
   Hints.
--------------------------------------------------------------------------------- */

export interface Game24Hint {
  step: 1 | 2;
  text: string;
  /** Step 2 only: a full answer, written with `*` and `/`. */
  solution?: string;
}

/**
 * The answer a hint is built from: a whole-number one ending in a multiplication if
 * there is one (the "3 × 8" kind, easiest to describe), then any whole-number one,
 * then anything. Simplest first within each.
 */
function hintSolution(cards: readonly number[]): SolutionNode | undefined {
  const nodes = solutionNodes(cards);
  return (
    nodes.find((n) => n.wholeSteps && n.op === "*") ??
    nodes.find((n) => n.wholeSteps) ??
    nodes[0]
  );
}

const OPERATION_WORDS: Record<Operator, { verb: string; symbol: string }> = {
  "+": { verb: "add them", symbol: "+" },
  "-": { verb: "subtract", symbol: "−" },
  "*": { verb: "multiply", symbol: "×" },
  "/": { verb: "divide", symbol: "÷" },
};

/**
 * A hint for the deal, or undefined when it has no answer.
 *
 * Step 1 names the last step of one answer without the rest — "Build 3 and 8, then
 * multiply: 3 × 8 = 24", or "Keep the 6 aside and build 4 from the other three cards"
 * when one side is a single card. Step 2 gives the full equation; the view marks the
 * round assisted when it is asked for.
 */
export function getHint(cards: readonly number[], step: 1 | 2 = 1): Game24Hint | undefined {
  const node = hintSolution(cards);
  if (!node || !node.left || !node.right || !node.op) return undefined;

  if (step === 2) {
    return { step, text: `One answer: ${prettyExpression(node.expr)} = 24`, solution: node.expr };
  }

  const a = formatFraction(node.left.value);
  const b = formatFraction(node.right.value);
  const { verb, symbol } = OPERATION_WORDS[node.op];
  const fractionNote = node.wholeSteps ? "" : "This one needs a fraction along the way. ";

  const single = node.left.op === null ? node.left : node.right.op === null ? node.right : null;
  if (single && node.op === "*") {
    const other = single === node.left ? b : a;
    return {
      step,
      text: `${fractionNote}Keep the ${single.expr} aside and build ${other} from the other three cards, then multiply: ${single.expr} × ${other} = 24.`,
    };
  }
  return { step, text: `${fractionNote}Build ${a} and ${b}, then ${verb}: ${a} ${symbol} ${b} = 24.` };
}

/* ---------------------------------------------------------------------------------
   Scoring and the personal scoreboard.
--------------------------------------------------------------------------------- */

/** What one deal is worth: its tier's points, or nothing if the answer was revealed. */
export function scoreRound(difficulty: Game24Difficulty, assisted: boolean): number {
  return assisted ? 0 : GAME24_POINTS[difficulty];
}

/** Whole seconds left before `endsAt`, never negative. */
export function secondsLeft(endsAt: number, now: number): number {
  return Math.max(0, Math.ceil((endsAt - now) / 1000));
}

/**
 * The personal tally kept on this device. The household board only gets finished
 * sprints; this counts every deal, practice included.
 */
export interface Game24Stats {
  points: number;
  solved: number;
  streak: number;
  bestStreak: number;
  solvedByDifficulty: Record<Game24Difficulty, number>;
}

export const EMPTY_GAME24_STATS: Game24Stats = {
  points: 0,
  solved: 0,
  streak: 0,
  bestStreak: 0,
  solvedByDifficulty: { easy: 0, medium: 0, hard: 0 },
};

export type Game24RoundOutcome =
  | { kind: "solved"; difficulty: Game24Difficulty; assisted: boolean }
  | { kind: "skipped" };

/**
 * The tally after one deal. An unassisted solve scores and extends the streak; an
 * assisted solve scores nothing and, like a skip, ends the streak.
 */
export function recordRound(stats: Game24Stats, outcome: Game24RoundOutcome): Game24Stats {
  if (outcome.kind === "skipped" || outcome.assisted) return { ...stats, streak: 0 };
  const streak = stats.streak + 1;
  return {
    points: stats.points + scoreRound(outcome.difficulty, false),
    solved: stats.solved + 1,
    streak,
    bestStreak: Math.max(stats.bestStreak, streak),
    solvedByDifficulty: {
      ...stats.solvedByDifficulty,
      [outcome.difficulty]: stats.solvedByDifficulty[outcome.difficulty] + 1,
    },
  };
}

function count(value: unknown): number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? value : 0;
}

/**
 * The stored tally, read defensively: storage is user-editable and survives app
 * versions, so anything missing or malformed falls back to zero rather than throwing.
 */
export function parseGame24Stats(raw: string | null): Game24Stats {
  if (!raw) return EMPTY_GAME24_STATS;
  let data: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return EMPTY_GAME24_STATS;
    data = parsed as Record<string, unknown>;
  } catch {
    return EMPTY_GAME24_STATS;
  }
  const byTier = (data.solvedByDifficulty ?? {}) as Record<string, unknown>;
  return {
    points: count(data.points),
    solved: count(data.solved),
    streak: count(data.streak),
    bestStreak: count(data.bestStreak),
    solvedByDifficulty: {
      easy: count(byTier.easy),
      medium: count(byTier.medium),
      hard: count(byTier.hard),
    },
  };
}

/* ---------------------------------------------------------------------------------
   Two-player buzz-in.
--------------------------------------------------------------------------------- */

export type BuzzPlayer = 0 | 1;

/**
 * One deal of pass-and-play. Either player buzzes; the first to do so gets
 * `GAME24_BUZZ_SECONDS` to answer while the other waits. A wrong answer or a timeout
 * locks that player out of this deal and opens it to the other. The deal ends on a
 * right answer or when both are locked out.
 */
export interface BuzzState {
  scores: [number, number];
  /** Who is answering, or null while the deal is open. */
  answering: BuzzPlayer | null;
  /** When the answering player's time runs out, in ms since the epoch. */
  answerEndsAt: number | null;
  lockedOut: [boolean, boolean];
  /** Set when the deal is over: who won it, or null when nobody did. */
  finished: { winner: BuzzPlayer | null } | null;
}

export const NEW_BUZZ_STATE: BuzzState = {
  scores: [0, 0],
  answering: null,
  answerEndsAt: null,
  lockedOut: [false, false],
  finished: null,
};

/** A fresh deal, keeping the running scores. */
export function nextBuzzDeal(state: BuzzState): BuzzState {
  return { ...NEW_BUZZ_STATE, scores: state.scores };
}

/** `player` buzzes in. Ignored while someone is answering, after the deal, or if locked out. */
export function buzzIn(state: BuzzState, player: BuzzPlayer, now: number): BuzzState {
  if (state.finished || state.answering !== null || state.lockedOut[player]) return state;
  return { ...state, answering: player, answerEndsAt: now + GAME24_BUZZ_SECONDS * 1000 };
}

function lockOut(state: BuzzState, player: BuzzPlayer): BuzzState {
  const lockedOut: [boolean, boolean] = [...state.lockedOut];
  lockedOut[player] = true;
  const bothOut = lockedOut[0] && lockedOut[1];
  return {
    ...state,
    answering: null,
    answerEndsAt: null,
    lockedOut,
    finished: bothOut ? { winner: null } : null,
  };
}

/** The answering player submits. `points` is what the deal is worth if they are right. */
export function buzzAnswer(state: BuzzState, correct: boolean, points: number): BuzzState {
  const player = state.answering;
  if (player === null || state.finished) return state;
  if (!correct) return lockOut(state, player);
  const scores: [number, number] = [...state.scores];
  scores[player] += points;
  return { ...state, scores, answering: null, answerEndsAt: null, finished: { winner: player } };
}

/** The answering player's time has run out by `now`: lock them out. Otherwise unchanged. */
export function buzzTimeout(state: BuzzState, now: number): BuzzState {
  if (state.answering === null || state.answerEndsAt === null || now < state.answerEndsAt) {
    return state;
  }
  return lockOut(state, state.answering);
}
