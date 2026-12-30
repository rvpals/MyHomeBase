"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/button";
import { useWinCelebration, WinCelebration, type CheerPool } from "@/components/win-celebration";
import { useStoredValue, writeStoredValue } from "@/components/use-stored-value";
import { useIsCompact } from "@/components/viewport-context";
import { ViewModeSwitch, type ViewModeOption } from "@/components/view-mode-switch";
import {
  GAME24_POINTS,
  GAME24_SPRINT_SECONDS,
  NEW_BUZZ_STATE,
  appendToken,
  assignCards,
  backspaceToken,
  buzzAnswer,
  buzzIn,
  buzzTimeout,
  formatFraction,
  generate24Puzzle,
  get24Hint,
  nextBuzzDeal,
  parseGame24Stats,
  previewExpression,
  puzzleKey,
  record24Round,
  score24Round,
  secondsLeft,
  validate24Expression,
  type BuzzPlayer,
  type BuzzState,
  type Game24Deck,
  type Game24DifficultyFilter,
  type Game24Hint,
  type Game24Puzzle,
} from "@/lib/games";
import { saveScoreAction } from "./games-actions";

// The 24 Game. A client component that owns only presentation state: dealing, checking
// an answer, hints, scoring and the buzz-in rules all come from @/lib/games
// (src/lib/games/game-24.ts).
//
// Narrow screens restyle rather than swap components: the four cards stay four across
// at a smaller size, and the operator buttons become a 4-column keypad. The buzz-in keys
// (A / L) have tap buttons too, since a phone has no keyboard to buzz with.

const GAME_KEY = "24";

/** The per-device tally. The shared board only ever gets finished sprints. */
const STATS_KEY = "myhomebase:game24-stats";

type Mode = "practice" | "sprint" | "duel";

const MODE_OPTIONS: readonly ViewModeOption<Mode>[] = [
  { key: "practice", label: "Practice", hint: "Untimed, at your own pace" },
  { key: "sprint", label: "Sprint", hint: "60 seconds; the total goes on the board" },
  { key: "duel", label: "2 players", hint: "Buzz in with A or L, then answer in 15 seconds" },
];

const DIFFICULTY_OPTIONS: readonly ViewModeOption<Game24DifficultyFilter>[] = [
  { key: "all", label: "All" },
  { key: "easy", label: "Easy", hint: "Ends in a whole-number multiplication. 1 point" },
  { key: "medium", label: "Medium", hint: "Needs a subtraction or division route. 2 points" },
  { key: "hard", label: "Hard", hint: "Passes through a fraction. 3 points" },
];

const DECK_OPTIONS: readonly ViewModeOption<Game24Deck>[] = [
  { key: "1-9", label: "1–9", hint: "Digits only" },
  { key: "1-13", label: "1–13", hint: "A full suit: Ace 1, Jack 11, Queen 12, King 13" },
];

const DIFFICULTY_LABELS = { easy: "Easy", medium: "Medium", hard: "Hard" } as const;

/** The court-card letter shown in a card's corner on the 1–13 deck. */
const FACE_LETTERS: Record<number, string> = { 1: "A", 11: "J", 12: "Q", 13: "K" };

const OPERATORS: readonly { token: string; ariaLabel: string }[] = [
  { token: "+", ariaLabel: "Plus" },
  { token: "−", ariaLabel: "Minus" },
  { token: "×", ariaLabel: "Times" },
  { token: "÷", ariaLabel: "Divided by" },
  { token: "(", ariaLabel: "Open bracket" },
  { token: ")", ariaLabel: "Close bracket" },
];

const PLAYERS: readonly { name: string; key: string }[] = [
  { name: "Player 1", key: "A" },
  { name: "Player 2", key: "L" },
];

type Feedback = { tone: "good" | "bad"; text: string } | null;

function pointsWord(points: number): string {
  return points === 1 ? "1 point" : `${points} points`;
}

export function Game24View({ bestScore }: { bestScore: number }) {
  const compact = useIsCompact();

  const [mode, setMode] = useState<Mode>("practice");
  const [difficulty, setDifficulty] = useState<Game24DifficultyFilter>("all");
  const [deck, setDeck] = useState<Game24Deck>("1-9");
  // The view only ever renders inside the Arcade's dialog, after a click, so dealing in
  // the initializer cannot disagree with a server render.
  const [puzzle, setPuzzle] = useState<Game24Puzzle>(() =>
    generate24Puzzle("all", { deck: "1-9" }),
  );

  const [draft, setDraft] = useState("");
  const [clickOrder, setClickOrder] = useState<number[]>([]);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [hint, setHint] = useState<Game24Hint | null>(null);
  const [dealSolved, setDealSolved] = useState(false);

  const [sprintEndsAt, setSprintEndsAt] = useState<number | null>(null);
  const [sprintPoints, setSprintPoints] = useState(0);
  const [sprintSolved, setSprintSolved] = useState(0);
  const [saveNote, setSaveNote] = useState<string | null>(null);
  const savedRef = useRef(false);

  const [duel, setDuel] = useState<BuzzState>(NEW_BUZZ_STATE);

  /** The clock, ticked only while a sprint or a buzz-in answer is running. */
  const [now, setNow] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);

  const storedStats = useStoredValue(STATS_KEY);
  const stats = useMemo(() => parseGame24Stats(storedStats), [storedStats]);

  const used = useMemo(
    () => assignCards(draft, puzzle.numbers, clickOrder),
    [draft, puzzle.numbers, clickOrder],
  );
  const preview = useMemo(() => previewExpression(draft), [draft]);
  const assisted = hint?.step === 2;

  const sprintStarted = sprintEndsAt !== null;
  const sprintRunning = mode === "sprint" && sprintStarted && now < sprintEndsAt;
  const sprintOver = mode === "sprint" && sprintStarted && now >= sprintEndsAt;

  const canEdit =
    (mode === "practice" && !dealSolved) ||
    (mode === "sprint" && sprintRunning) ||
    (mode === "duel" && duel.answering !== null);

  const clockActive = sprintRunning || (mode === "duel" && duel.answering !== null);

  useEffect(() => {
    if (!clockActive) return;
    const id = window.setInterval(() => {
      const t = Date.now();
      setNow(t);
      setDuel((state) => buzzTimeout(state, t));
    }, 200);
    return () => window.clearInterval(id);
  }, [clockActive]);

  /*
    The party at the end of a sprint — only one that solved something. A sprint that
    beats the record shown when the game opened gets the record lines and the stars.
  */
  const { cheer, showing: partying, celebrate, dismiss: dismissParty } = useWinCelebration();

  // Post the sprint once, when the clock runs out. In an effect because "over" is only
  // known once the clock tick has landed.
  useEffect(() => {
    if (!sprintOver || savedRef.current) return;
    savedRef.current = true;
    if (sprintSolved > 0) {
      const record = sprintPoints > bestScore;
      celebrate(record ? SPRINT_CHEERS.record : SPRINT_CHEERS.done, record);
    }
    void saveScoreAction(GAME_KEY, sprintPoints, sprintSolved).then((result) => {
      if (!result.ok) setSaveNote(result.error);
      else setSaveNote(result.best ? "New record — saved to the board." : "Score saved.");
    });
  }, [bestScore, celebrate, sprintOver, sprintPoints, sprintSolved]);

  function clearTable() {
    setDraft("");
    setClickOrder([]);
    setFeedback(null);
    setHint(null);
    setDealSolved(false);
  }

  function dealNew(next: { difficulty?: Game24DifficultyFilter; deck?: Game24Deck } = {}) {
    setPuzzle(
      generate24Puzzle(next.difficulty ?? difficulty, {
        deck: next.deck ?? deck,
        avoid: puzzleKey(puzzle.numbers),
      }),
    );
    clearTable();
  }

  function resetSprint() {
    setSprintEndsAt(null);
    setSprintPoints(0);
    setSprintSolved(0);
    setSaveNote(null);
    savedRef.current = false;
  }

  function changeMode(next: Mode) {
    setMode(next);
    resetSprint();
    setDuel(NEW_BUZZ_STATE);
    dealNew();
  }

  /** A new difficulty or deck deals at once; a sprint in progress goes back to Start. */
  function changeSettings(next: { difficulty?: Game24DifficultyFilter; deck?: Game24Deck }) {
    if (next.difficulty) setDifficulty(next.difficulty);
    if (next.deck) setDeck(next.deck);
    if (mode === "sprint") resetSprint();
    if (mode === "duel") setDuel(nextBuzzDeal);
    dealNew(next);
  }

  function startSprint() {
    const t = Date.now();
    resetSprint();
    setNow(t);
    setSprintEndsAt(t + GAME24_SPRINT_SECONDS * 1000);
    dealNew();
  }

  function recordStats(outcome: Parameters<typeof record24Round>[1]) {
    writeStoredValue(STATS_KEY, JSON.stringify(record24Round(stats, outcome)));
  }

  function insertCard(index: number) {
    if (!canEdit || used[index]) return;
    setDraft((current) => appendToken(current, String(puzzle.numbers[index])));
    setClickOrder((order) => [...order.filter((i) => i !== index), index]);
    setFeedback(null);
  }

  function insertOperator(token: string) {
    if (!canEdit) return;
    setDraft((current) => appendToken(current, token));
    setFeedback(null);
  }

  function submit() {
    if (!canEdit) return;
    const verdict = validate24Expression(draft, puzzle.numbers);

    if (mode === "duel") {
      const player = duel.answering;
      if (player === null) return;
      const points = GAME24_POINTS[puzzle.difficulty];
      setDuel(buzzAnswer(duel, verdict.valid, points));
      if (verdict.valid) {
        setFeedback({
          tone: "good",
          text: `${verdict.reason} ${PLAYERS[player].name} scores ${pointsWord(points)}.`,
        });
      } else {
        // Cleared so the other player starts from a blank expression.
        setDraft("");
        setClickOrder([]);
        setFeedback({
          tone: "bad",
          text: `${PLAYERS[player].name}: ${verdict.reason} Locked out of this deal.`,
        });
      }
      return;
    }

    if (!verdict.valid) {
      // The draft stays as it was, so the player can fix it rather than start over.
      setFeedback({ tone: "bad", text: verdict.reason });
      return;
    }

    const points = score24Round(puzzle.difficulty, assisted);
    recordStats({ kind: "solved", difficulty: puzzle.difficulty, assisted });
    const text = points
      ? `${verdict.reason} +${pointsWord(points)}.`
      : `${verdict.reason} No points: the answer was revealed.`;

    if (mode === "sprint") {
      setSprintPoints((total) => total + points);
      setSprintSolved((count) => count + 1);
      dealNew();
      setFeedback({ tone: "good", text });
      return;
    }
    setDealSolved(true);
    setFeedback({ tone: "good", text });
  }

  function skip() {
    if (mode === "duel") {
      setDuel(nextBuzzDeal);
      dealNew();
      return;
    }
    if (mode === "sprint" && !sprintRunning) return;
    if (!dealSolved) recordStats({ kind: "skipped" });
    dealNew();
  }

  function showHint() {
    const step = hint ? 2 : 1;
    const next = get24Hint(puzzle.numbers, step);
    if (next) setHint(next);
  }

  const buzz = useCallback(
    (player: BuzzPlayer) => {
      const t = Date.now();
      const next = buzzIn(duel, player, t);
      if (next === duel) return;
      setNow(t);
      setDuel(next);
      setDraft("");
      setClickOrder([]);
      setFeedback(null);
    },
    [duel],
  );

  // A and L buzz in. Only while nobody is answering, so typing into the expression is
  // never mistaken for a buzz.
  useEffect(() => {
    if (mode !== "duel" || duel.answering !== null) return;
    function onKeyDown(event: KeyboardEvent) {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key !== "a" && key !== "l") return;
      event.preventDefault();
      buzz(key === "a" ? 0 : 1);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mode, duel.answering, buzz]);

  // Whoever buzzes in on a keyboard can type at once. Not on a phone, where focusing
  // would throw up the on-screen keyboard over the cards they want to tap.
  useEffect(() => {
    if (mode === "duel" && duel.answering !== null && !compact) inputRef.current?.focus();
  }, [mode, duel.answering, compact]);

  const nobodyWonAnswer = useMemo(
    () =>
      mode === "duel" && duel.finished && duel.finished.winner === null
        ? get24Hint(puzzle.numbers, 2)?.text
        : undefined,
    [mode, duel.finished, puzzle.numbers],
  );

  const showNext = (mode === "practice" && dealSolved) || (mode === "duel" && duel.finished !== null);
  const dealPoints = GAME24_POINTS[puzzle.difficulty];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-x-5 gap-y-3 max-lg:flex-col max-lg:items-stretch">
        <ViewModeSwitch label="Mode" options={MODE_OPTIONS} value={mode} onChange={changeMode} />
        <ViewModeSwitch
          label="Difficulty"
          options={DIFFICULTY_OPTIONS}
          value={difficulty}
          onChange={(value) => changeSettings({ difficulty: value })}
        />
        <ViewModeSwitch
          label="Deck"
          options={DECK_OPTIONS}
          value={deck}
          onChange={(value) => changeSettings({ deck: value })}
          compact="segments"
        />
      </div>

      <div className="flex flex-wrap gap-3">
        {mode === "practice" && (
          <>
            <Stat label="Points" value={stats.points} />
            <Stat label="Solved" value={stats.solved} />
            <Stat label="Streak" value={stats.streak} />
            <Stat label="Best streak" value={stats.bestStreak} />
          </>
        )}
        {mode === "sprint" && (
          <>
            <Stat
              label="Time"
              value={`${sprintStarted ? secondsLeft(sprintEndsAt, now) : GAME24_SPRINT_SECONDS}s`}
            />
            <Stat label="Points" value={sprintPoints} />
            <Stat label="Solved" value={sprintSolved} />
            <Stat label="Record" value={Math.max(bestScore, sprintOver ? sprintPoints : 0)} />
          </>
        )}
        {mode === "duel" && (
          <>
            <Stat label={PLAYERS[0].name} value={duel.scores[0]} />
            <Stat label={PLAYERS[1].name} value={duel.scores[1]} />
          </>
        )}
      </div>

      {mode === "sprint" && !sprintStarted && (
        <Panel>
          <p className="text-sm text-muted">
            {GAME24_SPRINT_SECONDS} seconds. Solve as many deals as you can, for 1, 2 or 3 points
            each by difficulty. Your total goes on the household board.
          </p>
          <Button className="mt-4" onClick={startSprint}>
            Start sprint
          </Button>
        </Panel>
      )}

      {sprintOver && (
        <Panel
          className={
            sprintSolved > 0
              ? "animate-celebration-glow relative min-h-[18rem] overflow-hidden border-brass"
              : ""
          }
        >
          {partying && cheer && <WinCelebration cheer={cheer} onDismiss={dismissParty} />}
          {sprintSolved > 0 && cheer && (
            <p className="font-display text-xl text-ink">{cheer.title}</p>
          )}
          {sprintSolved > 0 && cheer && <p className="text-sm text-ink">{cheer.line}</p>}
          <h3 className="font-display text-2xl text-ink">Time&rsquo;s up</h3>
          <p className="mt-1 text-sm text-muted">
            {pointsWord(sprintPoints)} from {sprintSolved} {sprintSolved === 1 ? "deal" : "deals"}.
          </p>
          {saveNote && <p className="mt-1 text-sm text-muted">{saveNote}</p>}
          <Button className="mt-4" onClick={startSprint}>
            Sprint again
          </Button>
        </Panel>
      )}

      {(mode !== "sprint" || sprintRunning) && (
        <div className="flex flex-col gap-4">
          <p className="text-center text-xs uppercase tracking-wide text-muted">
            {DIFFICULTY_LABELS[puzzle.difficulty]}{" "}
            <span aria-hidden className="text-brass">
              {"●".repeat(dealPoints)}
              {"○".repeat(3 - dealPoints)}
            </span>{" "}
            · {pointsWord(dealPoints)}
          </p>

          <div className="mx-auto grid w-full max-w-md grid-cols-4 gap-3 max-lg:gap-2">
            {puzzle.numbers.map((card, index) => (
              <button
                // Card position is the identity: two 8s are two different cards.
                key={index}
                type="button"
                onClick={() => insertCard(index)}
                disabled={!canEdit || used[index]}
                aria-label={`Card ${card}${used[index] ? ", used" : ""}`}
                className={`relative flex aspect-[3/4] items-center justify-center rounded-xl border-2 font-display text-5xl tabular-nums transition-colors max-lg:text-4xl motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass ${
                  used[index]
                    ? "border-line bg-paper text-muted opacity-40"
                    : "border-brass/60 bg-paper-raised text-ink enabled:hover:border-brass enabled:hover:bg-brass-soft"
                } disabled:cursor-not-allowed`}
              >
                {FACE_LETTERS[card] && deck === "1-13" && (
                  <span className="absolute left-2 top-1.5 text-sm text-muted">
                    {FACE_LETTERS[card]}
                  </span>
                )}
                {card}
              </button>
            ))}
          </div>

          {mode === "duel" && (
            <div className="grid grid-cols-2 gap-3">
              {PLAYERS.map((player, index) => {
                const seat = index as BuzzPlayer;
                const answering = duel.answering === seat;
                const status = answering
                  ? `Answering · ${duel.answerEndsAt ? secondsLeft(duel.answerEndsAt, now) : 0}s`
                  : duel.finished?.winner === seat
                    ? "Got it"
                    : duel.lockedOut[seat]
                      ? "Locked out"
                      : "Buzz in";
                return (
                  <button
                    key={player.name}
                    type="button"
                    onClick={() => buzz(seat)}
                    disabled={duel.answering !== null || duel.lockedOut[seat] || duel.finished !== null}
                    className={`rounded-xl border-2 px-4 py-4 text-center transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass max-lg:py-5 ${
                      answering ? "border-brass bg-brass-soft" : "border-line bg-paper-raised"
                    } disabled:cursor-not-allowed ${answering ? "" : "disabled:opacity-60"}`}
                  >
                    <span className="block font-display text-lg text-ink">{player.name}</span>
                    <span className="block text-xs text-muted">
                      {status}
                      {status === "Buzz in" && (
                        <span className="max-lg:hidden"> · key {player.key}</span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="mx-auto flex w-full max-w-xl flex-col gap-1">
            <input
              ref={inputRef}
              value={draft}
              onChange={(event) => {
                setDraft(event.target.value);
                setFeedback(null);
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  submit();
                }
              }}
              disabled={!canEdit}
              aria-label="Your expression"
              placeholder="Tap the cards or type, e.g. 8 ÷ (3 − 8 ÷ 3)"
              autoComplete="off"
              spellCheck={false}
              className="w-full rounded-lg border border-line bg-paper px-3 py-2.5 font-mono text-lg text-ink placeholder:text-sm placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brass disabled:opacity-60"
            />
            <p className="min-h-5 text-right font-mono text-sm text-muted" aria-live="polite">
              {preview ? `= ${formatFraction(preview)}` : ""}
            </p>
          </div>

          <div className="mx-auto flex flex-wrap justify-center gap-2 max-lg:grid max-lg:w-full max-lg:grid-cols-4">
            {OPERATORS.map((op) => (
              <Button
                key={op.token}
                variant="secondary"
                onClick={() => insertOperator(op.token)}
                disabled={!canEdit}
                ariaLabel={op.ariaLabel}
                className="min-w-12 justify-center text-lg"
              >
                {op.token}
              </Button>
            ))}
            <Button
              variant="secondary"
              onClick={() => setDraft(backspaceToken)}
              disabled={!canEdit}
              ariaLabel="Backspace"
              title="Backspace"
              className="min-w-12 justify-center text-lg"
            >
              ⌫
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                setDraft("");
                setClickOrder([]);
                setFeedback(null);
              }}
              disabled={!canEdit}
              className="justify-center"
            >
              Clear
            </Button>
          </div>

          <div className="flex flex-wrap justify-center gap-2">
            {showNext ? (
              <Button onClick={skip}>Next deal</Button>
            ) : (
              <Button onClick={submit} disabled={!canEdit}>
                Submit
              </Button>
            )}
            {mode !== "duel" && (
              <Button
                variant="secondary"
                onClick={showHint}
                disabled={!canEdit || assisted}
                ariaExpanded={hint !== null}
              >
                {hint ? "Show an answer" : "Hint"}
              </Button>
            )}
            {!showNext && (
              <Button variant="secondary" onClick={skip}>
                {mode === "duel" ? "New deal" : "Skip"}
              </Button>
            )}
          </div>

          <div aria-live="polite" className="min-h-6 text-center text-sm">
            {feedback && (
              <span className={feedback.tone === "good" ? "text-emerald-400" : "text-red-400"}>
                {feedback.text}
              </span>
            )}
          </div>

          {hint && (
            <p className="mx-auto w-full max-w-xl rounded-lg border border-brass/40 bg-brass-soft/40 px-3 py-2 text-sm text-ink">
              {hint.text}
              {hint.step === 2 && (
                <span className="mt-0.5 block text-xs text-muted">
                  Assisted: this deal scores nothing and ends your streak.
                </span>
              )}
            </p>
          )}

          {nobodyWonAnswer && (
            <p className="text-center text-sm text-muted">Nobody got it. {nobodyWonAnswer}</p>
          )}

          {mode === "duel" && duel.answering === null && !duel.finished && (
            <p className="text-center text-xs text-muted max-lg:hidden">
              Press <kbd className="rounded border border-line px-1 font-mono">A</kbd> or{" "}
              <kbd className="rounded border border-line px-1 font-mono">L</kbd> to buzz in.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function Panel({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-xl border border-line bg-paper-raised p-6 text-center ${className}`}>
      {children}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-lg border border-line bg-paper-raised px-3 py-1.5 text-center">
      <div className="text-[0.65rem] uppercase tracking-wide text-muted">{label}</div>
      <div className="font-display text-lg tabular-nums text-ink">
        {typeof value === "number" ? value.toLocaleString() : value}
      </div>
    </div>
  );
}

/** What the end of a sprint shouts: a new record, or a sprint well run. */
const SPRINT_CHEERS = {
  record: {
    titles: ["NEW RECORD!", "LIGHTNING!", "UNSTOPPABLE!", "MATHS MACHINE!"],
    lines: [
      "Faster than ever. The household board has a new leader.",
      "Twenty-four, twenty-four, twenty-four. Record smashed.",
      "Those numbers never stood a chance.",
      "A personal best, against the clock.",
    ],
  },
  done: {
    titles: ["SPRINT DONE!", "NICELY CRUNCHED!", "TIME! WELL RUN!", "NUMBER CRUNCHER!"],
    lines: [
      "Every deal you cracked counts.",
      "Quick fingers, quicker arithmetic.",
      "The clock ran out before you did.",
      "Four numbers in, twenty-four out.",
    ],
  },
} as const satisfies Record<string, CheerPool>;
