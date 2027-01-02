"use client";

import { useEffect, useState } from "react";
import { useStoredValue, writeStoredValue } from "@/components/use-stored-value";
import { Button } from "@/components/button";
import { Modal } from "@/components/modal";
import { SlotIcon } from "@/components/slot-icon";
import { ViewModeSwitch, type ViewModeOption } from "@/components/view-mode-switch";
import {
  formatScore,
  type ArrowDifficulty,
  type GameSummary,
  type PictionaryTier,
  type PictionaryWord,
} from "@/lib/games";
import { gameSlotId, getIconSlot } from "@/lib/icons";
import { GameRules, hasGameRules } from "./games-instructions";
import { Game2048View } from "./game-2048-view";
import { Game24View } from "./game-24-view";
import { GameBlackjackView } from "./game-blackjack-view";
import { GameBridgeView } from "./game-bridge-view";
import { GameArrowsView } from "./game-arrows-view";
import { GameBattleshipView } from "./game-battleship-view";
import { GameChessView } from "./game-chess-view";
import { GameMahjongMatchView } from "./game-mahjong-match-view";
import { GameMahjongView } from "./game-mahjong-view";
import { GameMinesweeperView } from "./game-minesweeper-view";
import { GamePacmanView } from "./game-pacman-view";
import { GamePictionaryView } from "./game-pictionary-view";
import { GameSudokuView } from "./game-sudoku-view";
import { GameTetrisView } from "./game-tetris-view";
import { GameWordWizardView } from "./game-word-wizard-view";

// The Arcade: the list of games, and the selected game played full-bleed over it.
//
// Play opens the game in a `Modal size="full"` rather than a card below the list.
// A board squeezed into the content column — beside the module rail, under the
// section panel and the instruction card — was the whole screen's least prominent
// element, which is backwards for the one thing the page exists to do. Full-bleed
// gives the board the viewport and drops the surrounding chrome while playing.
//
// A dialog rather than a route, deliberately. `modules.md` says anything a screen
// should survive a refresh or a bookmark on belongs in the URL — but a game in
// progress does NOT survive a refresh (the board is client state and is intentionally
// not persisted), so a route would be bookmarkable and would reopen an empty board,
// implying otherwise. `Modal` also brings Escape, the focus trap and the body-scroll
// lock, all of which a hand-rolled overlay would have to re-solve.

/**
 * The icon for one game, or nothing when the catalogue has an entry the registry
 * doesn't. Renders `null` rather than throwing: a missing glyph should cost a card its
 * decoration, not the whole Arcade — the name below it still carries the meaning.
 * `slots.test.ts` asserts the two lists agree, so this shouldn't fire in practice.
 */
function GameIcon({ gameKey, className }: { gameKey: string; className?: string }) {
  const slot = getIconSlot(gameSlotId(gameKey));
  if (!slot) return null;
  return <SlotIcon slot={slot} className={className} />;
}

/** The `id` the Rules button points `aria-controls` at. A constant because both the
 *  button and the panel need it and only one Bridge board is ever open. */
const RULES_PANEL_ID = "game-rules-panel";

/** Where the Cards/List choice is remembered, per device. */
const VIEW_MODE_KEY = "myhomebase:games-arcade-view";

type ArcadeViewMode = "cards" | "list";

const VIEW_MODE_OPTIONS: readonly ViewModeOption<ArcadeViewMode>[] = [
  { key: "cards", label: "Cards", hint: "A grid of square tiles" },
  { key: "list", label: "List", hint: "One compact row per game" },
];

export function GamesArcadeView({
  games,
  arrowBests,
  wordPool,
  seenWords,
  initialOpenKey,
}: {
  /**
   * A game to open on load, from `?game=<key>` — the home screen's Games card links
   * straight into a game. Honoured only when it names a playable game in `games`, so a
   * stale or crafted key just shows the Arcade.
   */
  initialOpenKey?: string;
  games: GameSummary[];
  /** Best score per Arrow Clearing tier. One card, three scoreboards — see below. */
  arrowBests: Record<ArrowDifficulty, number>;
  /**
   * Pictionary's prompts per tier — the built-in bank joined with whatever was imported
   * on the Configuration screen. Read on the server; see `games-section.tsx`.
   */
  wordPool: Record<PictionaryTier, readonly PictionaryWord[]>;
  /** Words the household has already been dealt, per tier. See `listSeenWords`. */
  seenWords: Record<PictionaryTier, readonly string[]>;
}) {
  const [openKey, setOpenKey] = useState<string | undefined>(() =>
    games.some((entry) => entry.game.key === initialOpenKey && entry.game.status === "available")
      ? initialOpenKey
      : undefined,
  );
  // Whether the Bridge board is showing its rules. Owned here rather than in
  // `GameBridgeView` because the button that toggles it lives in the `Modal` header,
  // which this component renders — pushing the state down would mean handing a callback
  // up through the board for no gain. Resets whenever a game is opened or closed, so
  // the panel never reappears over a fresh hand.
  const [isRulesOpen, setIsRulesOpen] = useState(false);
  const open = games.find((entry) => entry.game.key === openKey);

  // Cards is the default; the device's stored choice replaces it once known (the
  // server has no storage). Same as Clips' List/Board switch.
  const storedViewMode = useStoredValue(VIEW_MODE_KEY);
  const viewMode: ArcadeViewMode = storedViewMode === "list" ? "list" : "cards";

  function chooseViewMode(mode: ArcadeViewMode) {
    writeStoredValue(VIEW_MODE_KEY, mode);
  }

  /*
    While the rules are open, swallow the keys the games steer with.

    Every real-time board binds its controls to `window` (Tetris and Pac-Man both do),
    so without this a player reading the rules is still silently driving: arrows move
    the piece they cannot see, and Pac-Man's Space fires the bazooka they just looked
    up. Both games also `preventDefault` those keys, so Space would not even scroll
    the panel they are reading.

    A capture-phase listener on `window` is what reaches them first — the games' own
    handlers are bubble-phase on the same target, so nothing else can intercept. Only
    the gameplay keys are taken: Escape still closes the dialog, and Tab still moves
    through the panel, because swallowing those would trap the reader.

    This is deliberately NOT a pause. Pausing would mean threading a prop through all
    ten game views, and the two that keep a clock already offer their own Pause button
    a few pixels away — stopping the input is the part the player cannot do for
    themselves.
  */
  useEffect(() => {
    if (!isRulesOpen) return;

    const swallowed = new Set([
      "ArrowUp",
      "ArrowDown",
      "ArrowLeft",
      "ArrowRight",
      " ",
      "w",
      "a",
      "s",
      "d",
      "W",
      "A",
      "S",
      "D",
    ]);

    function onKeyDownCapture(event: KeyboardEvent) {
      if (!swallowed.has(event.key)) return;
      // Typing in a field inside the panel is not steering. No game here has one
      // today, but a rules panel that ate a reader's keystrokes would be a bizarre
      // bug to track down later.
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable='true']")) return;
      event.stopPropagation();
    }

    window.addEventListener("keydown", onKeyDownCapture, true);
    return () => window.removeEventListener("keydown", onKeyDownCapture, true);
  }, [isRulesOpen]);

  function openGame(key: string) {
    setIsRulesOpen(false);
    setOpenKey(key);
  }

  function closeGame() {
    setIsRulesOpen(false);
    setOpenKey(undefined);
    // Arrived through `?game=`: drop it, so a reload after closing shows the Arcade
    // rather than reopening the game. `replaceState`, not a router push — nothing on
    // the server depends on it, and Back should not step into the game again.
    const url = new URL(window.location.href);
    if (url.searchParams.has("game")) {
      url.searchParams.delete("game");
      window.history.replaceState(window.history.state, "", url);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {/*
        Square cards, so the column count rises with the width: three on a desktop,
        four on a wide one, two on a phone. `max-lg:` first, so the desktop classes
        are untouched and a wide screen cannot regress.

        One per row on a phone was right while the card was a wide strip; a square at
        full phone width is a 350px tile holding four short lines, so the catalogue
        scrolls for no reason. Two across keeps a square tile at a sensible size.
      */}
      {/* Two short labels, so the segments stay as a row on a phone too. */}
      <div className="flex justify-end">
        <ViewModeSwitch
          options={VIEW_MODE_OPTIONS}
          value={viewMode}
          onChange={chooseViewMode}
          label="View"
          compact="segments"
        />
      </div>

      {viewMode === "cards" ? (
        <ul className="grid grid-cols-3 gap-4 xl:grid-cols-4 max-lg:grid-cols-2">
          {games.map((entry) => (
            <li key={entry.game.key}>
              <GameCard summary={entry} onOpen={() => openGame(entry.game.key)} />
            </li>
          ))}
        </ul>
      ) : (
        <ul className="flex flex-col gap-2">
          {games.map((entry) => (
            <li key={entry.game.key}>
              <GameRow summary={entry} onOpen={() => openGame(entry.game.key)} />
            </li>
          ))}
        </ul>
      )}

      {open && (
        <Modal
          title={open.game.name}
          titleIcon={<GameIcon gameKey={open.game.key} className="h-5 w-5 text-brass-dark" />}
          description={open.game.description}
          onClose={closeGame}
          size="full"
          // Every game carries a Rules button, showing that game's own rules.
          //
          // This began as Bridge's alone, on the reasoning that its rules are the ones
          // you need *during* a hand rather than before one. That was true of Bridge
          // and wrong as a rule: the instruction card on the section page is the only
          // other copy, and reaching it means closing the game — so a player who
          // forgets what Clyde does, or which key fires the bazooka, has to abandon the
          // board to find out. The text is the same components the card composes (see
          // `RULES_BY_GAME`), so there is one copy of each game's rules and this is a
          // second way in rather than a second version.
          //
          // Gated on `hasGameRules` rather than offered unconditionally: a button that
          // opened an empty panel would be worse than no button.
          titleAction={
            hasGameRules(open.game.key) ? (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setIsRulesOpen((shown) => !shown)}
                ariaExpanded={isRulesOpen}
                ariaControls={RULES_PANEL_ID}
              >
                Rules
              </Button>
            ) : undefined
          }
          // No `footer`, deliberately: `Modal` omits the whole bottom bar when it is
          // absent, which gives a full-bleed game the extra ~50px and drops a row of
          // chrome from under the board. Leaving the game is still three ways available
          // — the header's ✕, Escape, and an overlay click — so a dedicated "back"
          // button was a second copy of an exit that was never missing.
        >
          {/*
            Centred in the dialog body, which is `flex-1 overflow-auto`. `min-h-full`
            with `justify-center` rather than a fixed height: the board centres in the
            space available on a desktop, and on a short phone the controls stay
            reachable by scrolling instead of being clipped.
          */}
          <div className="relative flex min-h-full flex-col items-center justify-center">
            {/*
              The rules, over the board rather than beside it. A nested `Modal` was the
              obvious call and is the wrong one — two stacked dialogs share Escape and
              the focus trap, and both would restore `body.overflow` on close, which is
              the same reason the Bridge board's own result panel is a plain div. This
              is `absolute` within the scrolling body, so it covers the board without
              moving it: a panel that pushed the board down would reflow the very game
              you are reading the rules *about* — and on a timed game like Tetris or
              Pac-Man, which keep ticking, that reflow lands mid-move.

              Desktop: a right-hand column, so the board stays visible beside it.
              `max-lg:` makes it full-width, because a board at 390px has no room to
              give half its width away.
            */}
            {isRulesOpen && (
              <div
                id={RULES_PANEL_ID}
                className="absolute inset-y-0 right-0 z-10 w-full max-w-md overflow-auto border-l border-line bg-paper-raised px-4 py-3 card-raised max-lg:max-w-none max-lg:border-l-0"
              >
                <div className="mb-2 flex items-center justify-between gap-3">
                  <h4 className="font-display text-base text-ink">Rules</h4>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => setIsRulesOpen(false)}
                    ariaLabel="Close the rules"
                  >
                    Close
                  </Button>
                </div>
                <GameRules gameKey={open.game.key} />
              </div>
            )}
            {/*
              Most boards are happiest in a readable column, but a couple want the
              room: chess draws a square board *and* a side panel, so at 3xl the board
              itself comes out around 450px on any monitor. Opting one game into a
              wider container is a smaller change than giving every game a width prop,
              and it leaves the other thirteen exactly as they were.
            */}
            <div className={open.game.key === "chess" ? "w-full max-w-6xl" : "w-full max-w-3xl"}>
              {/* One branch per playable game. A new game adds a case here and an
                  entry to GAME_CATALOGUE — no schema change, no nav change. */}
              {open.game.key === "2048" && <Game2048View bestScore={open.best?.score ?? 0} />}
              {/* One key for all three Arrow Clearing boards, as with Sudoku and
                  Minesweeper — the tier is picked inside the game. Unlike those, each
                  tier keeps its own scoreboard, so the bests are handed in per tier
                  rather than read from this card's single `best`. */}
              {open.game.key === "arrow-clearing-hard" && (
                <GameArrowsView difficulty="hard" arrowBests={arrowBests} />
              )}
              {open.game.key === "tetris" && (
                <GameTetrisView bestScore={open.best?.score ?? 0} />
              )}
              {/* One key for all three Sudoku boards -- the difficulty is picked inside
                  the game, so unlike Arrow Clearing there is no key to map back here. */}
              {open.game.key === "sudoku" && (
                <GameSudokuView bestScore={open.best?.score ?? 0} />
              )}
              {open.game.key === "blackjack" && (
                <GameBlackjackView bestScore={open.best?.score ?? 0} />
              )}
              {/* One key for all three Minesweeper boards, as with Sudoku -- the
                  difficulty is picked inside the game. */}
              {open.game.key === "minesweeper" && (
                <GameMinesweeperView bestScore={open.best?.score ?? 0} />
              )}
              {/* One key for all three Mahjong Match boards, as with Sudoku and
                  Minesweeper — the difficulty is picked inside the game. */}
              {open.game.key === "mahjong-match" && (
                <GameMahjongMatchView bestScore={open.best?.score ?? 0} />
              )}
              {/* The four-player game against three bots, distinct from Mahjong Match
                  above — they share the tile set and nothing else. */}
              {open.game.key === "mahjong" && (
                <GameMahjongView bestScore={open.best?.score ?? 0} />
              )}
              {/* The second card game, sharing the deck in `playing-cards.ts` with
                  Blackjack above — the split that module documents made this cheap. */}
              {open.game.key === "bridge" && <GameBridgeView bestScore={open.best?.score ?? 0} />}
              {/* The maze game. The arcade's second real-time one after Tetris, and
                  the first where the opponents move on the clock as well. */}
              {open.game.key === "pacman" && <GamePacmanView bestScore={open.best?.score ?? 0} />}
              {/* The only pass-and-play game: several people round one device, playing
                  under typed names. It takes no `bestScore` because it posts nothing to
                  the shared board — see the catalogue entry for why. */}
              {open.game.key === "pictionary" && <GamePictionaryView wordPool={wordPool} seenWords={seenWords} />}
              {/* The crossword tile game: against a bot (a win posts a score) or
                  pass-and-play (posts nothing, like Pictionary). The mode is picked
                  inside the game. */}
              {open.game.key === "word-wizard" && (
                <GameWordWizardView bestScore={open.best?.score ?? 0} />
              )}
              {/* Battleship against the computer. One key for all three levels, as
                  with Sudoku and Minesweeper — the level is picked inside the game. */}
              {open.game.key === "battleship" && (
                <GameBattleshipView bestScore={open.best?.score ?? 0} />
              )}
              {/* Chess against the computer. One key for all three levels, as with
                  Sudoku and Minesweeper — the level is picked inside the game, along
                  with which colour you play. The only game with a save library. */}
              {open.game.key === "chess" && <GameChessView bestScore={open.best?.score ?? 0} />}
              {/* 24. One key for every tier and both deck ranges — picked inside the
                  game. Only a finished sprint posts to the board. */}
              {open.game.key === "24" && <Game24View bestScore={open.best?.score ?? 0} />}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

/**
 * One game as a row. Wide: name + description on the left, stats and Play on the right.
 * `max-lg:` stacks it — the stats and Play drop under the text so a 390px row never
 * has to squeeze a description beside a button.
 */
function GameRow({ summary, onOpen }: { summary: GameSummary; onOpen: () => void }) {
  const { game, best, played } = summary;
  const playable = game.status === "available";

  return (
    <article className="flex items-center gap-4 rounded-xl border border-line bg-paper-raised px-4 py-3 max-lg:flex-col max-lg:items-stretch max-lg:gap-2">
      <div className="min-w-0 flex-1">
        <h3 className="flex items-center gap-2 font-display text-base text-ink">
          <GameIcon gameKey={game.key} className="h-4 w-4 shrink-0 text-brass-dark" />
          {game.name}
          {!playable && (
            <span className="rounded bg-brass-soft px-1.5 py-0.5 text-[0.65rem] uppercase tracking-wide text-brass-dark">
              Soon
            </span>
          )}
        </h3>
        <p className="mt-0.5 text-sm text-muted">{game.description}</p>
      </div>

      <dl className="flex shrink-0 gap-4 text-xs text-muted">
        <div className="min-w-24">
          <dt className="uppercase tracking-wide">Record</dt>
          <dd className="mt-0.5 font-display text-sm tabular-nums text-ink">
            {best ? formatScore(game.key, best.score) : "—"}
          </dd>
          {best && <p className="mt-0.5 max-w-40 truncate">Held by {best.userName}</p>}
        </div>
        <div>
          <dt className="uppercase tracking-wide">Played</dt>
          <dd className="mt-0.5 font-display text-sm tabular-nums text-ink">{played}</dd>
        </div>
      </dl>

      {playable && (
        <Button onClick={onOpen} size="sm" className="shrink-0 lg:w-20">
          Play
        </Button>
      )}
    </article>
  );
}

function GameCard({ summary, onOpen }: { summary: GameSummary; onOpen: () => void }) {
  const { game, best, played } = summary;
  const playable = game.status === "available";

  return (
    /*
      Square, so a row of games reads as a grid of tiles rather than a stack of
      strips. `aspect-square` over a fixed height: the tile then tracks the column
      width at every breakpoint instead of needing a height per breakpoint.

      The description is the one part that can overflow a fixed box, so it is the
      part that gives — `min-h-0` on the top block plus `overflow-hidden` on the
      text clips a long one rather than pushing the Record/Played row and the Play
      button out of the bottom of the tile.
    */
    <article className="flex aspect-square h-full flex-col justify-between overflow-hidden rounded-xl border border-line bg-paper-raised p-4">
      <div className="min-h-0">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="flex items-center gap-2 font-display text-base text-ink">
            {/* `shrink-0` so a long game name wraps rather than squashing the glyph. */}
            <GameIcon gameKey={game.key} className="h-4 w-4 shrink-0 text-brass-dark" />
            {game.name}
          </h3>
          {!playable && (
            <span className="rounded bg-brass-soft px-1.5 py-0.5 text-[0.65rem] uppercase tracking-wide text-brass-dark">
              Soon
            </span>
          )}
        </div>
        <p className="mt-1 overflow-hidden text-sm text-muted">{game.description}</p>
      </div>

      <div className="mt-3 shrink-0">
        <dl className="flex gap-4 text-xs text-muted">
          <div>
            <dt className="uppercase tracking-wide">Record</dt>
            <dd className="mt-0.5 font-display text-sm tabular-nums text-ink">
              {/* A never-played game shows an em dash rather than "0 pts", which
                  would read as somebody having scored nothing. */}
              {best ? formatScore(game.key, best.score) : "—"}
            </dd>
          </div>
          <div>
            <dt className="uppercase tracking-wide">Played</dt>
            <dd className="mt-0.5 font-display text-sm tabular-nums text-ink">{played}</dd>
          </div>
        </dl>

        {best && <p className="mt-2 truncate text-xs text-muted">Held by {best.userName}</p>}

        {playable && (
          <Button onClick={onOpen} size="sm" className="mt-2 w-full">
            Play
          </Button>
        )}
      </div>
    </article>
  );
}
