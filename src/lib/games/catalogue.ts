import {
  ARROW_DIFFICULTIES,
  ARROW_DIFFICULTY_SETUP,
  type CatalogueGame,
} from "./types";

/**
 * The catalogue of games, in code rather than in a table.
 *
 * A game is only playable if the code that draws it exists, so a database row could
 * name a game this build cannot run — and an admin could "add" a game by inserting a
 * row and get a broken card. Same reasoning as `HOME_WIDGET_IDS` in
 * `src/lib/home-dashboard` and the symbol list in `src/lib/market-indexes`: a
 * catalogue of what the app can do is code; only what the user *did* is data.
 *
 * That is also why `gam_scores.game_key` is not a foreign key — it references a key
 * here. A score therefore outlives its game being retired from this list, which is
 * deliberate: deleting someone's high score because a game was withdrawn would be a
 * worse outcome than a scoreboard row whose game is no longer listed.
 *
 * `key` is stored, so treat it as permanent once any score exists.
 */
export const GAME_CATALOGUE: readonly CatalogueGame[] = [
  {
    key: "2048",
    name: "2048",
    description: "Slide the tiles, merge matching pairs, and reach 2048.",
    status: "available",
    scoreUnit: "points",
  },
  // One Arrow Clearing entry covering all three tiers, with the difficulty picked
  // inside the game — the same call Sudoku and Minesweeper make.
  //
  // It shipped as three *cards* (easy/medium/hard) and the two smaller boards were
  // withdrawn in migration 0077, because three cards for one game meant three
  // scoreboards. The tiers came back as a real ladder (longer, straighter arrows as it
  // climbs); the one-card shape is what stayed.
  //
  // Unlike Sudoku and Minesweeper, each tier still posts to **its own** `gameKey` — a
  // Nightmare clear is far more work than a Hard one and ranking them together would be
  // meaningless. Those keys live in `ARROW_DIFFICULTY_SETUP`, not here, because only
  // this entry is a *card*. The key below is the entry tier's and still says `-hard`
  // because it is stored in `gam_scores.game_key`: renaming it would orphan every score
  // already posted against it, exactly as renaming an icon slot id orphans an upload.
  {
    key: "arrow-clearing-hard",
    name: "Arrow Clearing",
    description:
      "A 50x50 maze of arrows. Clear every one off the board, in the right order.",
    status: "available",
    scoreUnit: "points",
  },
  {
    key: "tetris",
    name: "Tetris",
    description: "Stack the falling pieces, clear full lines, and outlast the speed.",
    status: "available",
    scoreUnit: "points",
  },
  // One Sudoku entry covering all three boards, with the difficulty chosen inside the
  // game rather than split into `sudoku-easy` / `-medium` / `-hard` keys. Three keys
  // would mean three Arcade cards and three separate scoreboards for one game, which
  // is the shape Arrow Clearing shipped with and had to withdraw in migration 0077.
  //
  // Points, not seconds, even though this is a timed game -- the shared board ranks
  // `score DESC`, so a time in seconds would crown the slowest player in the house.
  // `scoreGame` in `game-sudoku.ts` turns time into points; see `SUDOKU_TIME_PENALTY`.
  {
    key: "sudoku",
    name: "Sudoku",
    description: "Fill the grid so every row, column and box holds one to nine.",
    status: "available",
    scoreUnit: "points",
  },
  // Blackjack scores the chips a run banks, so `scoreUnit` is `"points"` and the
  // scoreboard reads "1,450 pts" for what the game calls chips. A `"chips"` unit would
  // be truer to the game but would mean a third unit for one entry; the mismatch is
  // confined to the scoreboard column, where every game's number is a score anyway.
  //
  // Only a cash-out scores — a run that goes broke records 0, the same rule Sudoku
  // applies to an abandoned board. See `scoreGame` in `game-blackjack.ts`.
  {
    key: "blackjack",
    name: "Blackjack",
    description: "Beat the dealer to twenty-one. Bank your chips before they go.",
    status: "available",
    scoreUnit: "points",
  },
  // One Minesweeper entry covering all three boards, with the difficulty chosen inside
  // the game — the same call Sudoku makes, and for the same reason: three keys would
  // mean three Arcade cards and three scoreboards for one game.
  //
  // Points, not seconds, even though this is the timed game people know by its clock.
  // The shared board ranks `score DESC`, so seconds would crown the slowest player in
  // the house; `scoreGame` in `game-minesweeper.ts` turns time into points. See
  // `MINESWEEPER_TIME_PENALTY`.
  {
    key: "minesweeper",
    name: "Minesweeper",
    description: "Uncover every safe square. The numbers tell you where the mines are.",
    status: "available",
    scoreUnit: "points",
  },
  // One Mahjong Match entry covering all three boards, the difficulty chosen inside the
  // game — the call Sudoku and Minesweeper both make, for the reason they record: three
  // keys would mean three Arcade cards and three scoreboards for one game.
  //
  // Points, not seconds, even though it is timed. The shared board ranks `score DESC`, so
  // seconds would crown the slowest player in the house; `scoreGame` in
  // `game-mahjong-match.ts` turns time into points and also charges for hints and
  // shuffles. See `MAHJONG_MATCH_TIME_PENALTY`.
  {
    key: "mahjong-match",
    name: "Mahjong Match",
    description: "Clear the turtle by matching free tiles, two at a time.",
    status: "available",
    scoreUnit: "points",
  },
  // The four-player tile game, against three bots. Distinct from Mahjong Match above,
  // which is the tile-matching solitaire — they share the 144-tile set from
  // `mahjong-tiles.ts` and nothing else, which is exactly the split that module exists
  // to allow.
  //
  // Points, from the winning hand's Hong Kong fan total: `scoreGame` in
  // `game-mahjong.ts` doubles per fan and caps at `MAHJONG_MAX_FAN`. A hand a bot won
  // records 0, the same rule Blackjack applies to a broke run.
  {
    key: "mahjong",
    name: "Mahjong",
    description: "The four-player tile game, Hong Kong rules. You against three opponents.",
    status: "available",
    scoreUnit: "points",
  },
  // The second card game, sharing the deck in `playing-cards.ts` with Blackjack — the
  // split that module documents exists so exactly this was cheap. One deal, bid and
  // played out: see the Bridge section of `types.ts` for why a hand rather than a rubber.
  //
  // Points, from the contract's own score. `scoreGame` in `game-bridge.ts` credits the
  // human for making a contract they declared *or* for beating one they defended, and
  // records 0 otherwise — the same rule Blackjack applies to a broke run and Mahjong to
  // a hand a bot won. A defeated contract the human declared cannot score a negative,
  // since the shared board ranks `score DESC`.
  // Pac-Man. The arcade's second real-time game after Tetris, and the first where the
  // *opponents* move on the clock rather than the board — which is why the ghosts'
  // targeting rules are in the library and tested, not improvised in the view.
  //
  // Points, straight from the run: unlike Sudoku, Minesweeper and Mahjong Match, this
  // game already scores in points, so `scoreGame` converts nothing. A run that is
  // caught immediately records 0, the same rule Blackjack applies to a broke run.
  {
    key: "pacman",
    name: "Pac-Man",
    description: "Clear the maze of pellets. Four ghosts would rather you did not.",
    status: "available",
    scoreUnit: "points",
  },
  {
    key: "bridge",
    name: "Bridge",
    description: "Bid a contract and play it out, with a partner and two opponents.",
    status: "available",
    scoreUnit: "points",
  },
  // Pictionary — the arcade's only pass-and-play game: one device, several people in
  // the same room, one of them drawing. Every other entry here is one player against a
  // board or against bots.
  //
  // **The only game that posts nothing to the shared board.** Its players are typed
  // names, not household accounts, because a party game is played by whoever is in the
  // room — and `gam_scores` identifies a player by `user_id` and reads the name from
  // `sys_users`, so there is nowhere for a guest's name to live. A session's scores
  // therefore last as long as its summary screen; see `PictionaryPlayer` in `types.ts`.
  //
  // It keeps a catalogue entry because the catalogue is what the Arcade draws cards
  // from, and the card is how the game is reached. `scoreUnit` is `"points"` for the
  // Rules dialog and the card's copy; nothing will ever format a stored score with it,
  // since no score is stored. The key is consequently NOT load-bearing the way every
  // other key here is — nothing in `gam_scores` references it — but it is left as
  // `pictionary` and should stay that way, since `gameSlotId` derives the icon slot id
  // from it and that id IS permanent once an upload exists.
  {
    key: "pictionary",
    name: "Pictionary",
    description: "Draw the word and pass the device. Everyone else guesses out loud.",
    status: "available",
    scoreUnit: "points",
  },
  // Word Wizard — the crossword tile game, and an original design in that genre: its own
  // bonus-square layout, letter values and tile counts (see the Word Wizard section of
  // `types.ts`). Two modes, picked at the start: one player against a bot, or 2–4 people
  // passing one device.
  //
  // Points, from the human's final total — but only for a bot game they **won**; a loss
  // or a tie records 0, the rule Bridge and Mahjong apply. Pass-and-play posts nothing,
  // for Pictionary's reason: its players are typed names, not accounts.
  {
    key: "word-wizard",
    name: "Word Wizard",
    description: "Build crossing words from seven letter tiles. Against a bot, or pass the device.",
    status: "available",
    scoreUnit: "points",
  },
  // Battleship against the computer. One card for all three levels, as Sudoku and
  // Minesweeper do; the level's multiplier in `BATTLESHIP_SETUP` keeps an Easy win from
  // ranking level with a Hard one on the single board. A loss scores 0.
  {
    key: "battleship",
    name: "Battleship",
    description: "Hide your fleet, hunt the computer's. First to sink all five ships wins.",
    status: "available",
    scoreUnit: "points",
  },
  // Chess against the computer. One card for all three levels, as Sudoku, Minesweeper
  // and Battleship do; the level's multiplier in `CHESS_LEVEL_SETUP` keeps a Beginner
  // win from ranking level with an Advanced one on the single board. A loss or a draw
  // scores 0, the rule Bridge and Mahjong apply.
  //
  // The first game with a real **save library**: Battleship and the rest are lost on
  // close, and Arrow Clearing keeps one resumable run. A chess game is long enough that
  // "come back to this one" is the point, so it has both an autosave and named saves —
  // see `chess-save.ts`.
  {
    key: "chess",
    name: "Chess",
    description: "The classic game against the computer, at three strengths. Save and resume.",
    status: "available",
    scoreUnit: "points",
  },
  // The 24 Game: four cards, + − × ÷ and brackets, make exactly 24. One card for every
  // tier and both deck ranges, picked inside the game, as Sudoku does.
  //
  // Only a finished **60-second sprint** posts to the shared board: the points it
  // banked (1, 2 or 3 per deal by difficulty, nothing for a revealed answer). Untimed
  // practice posts nothing, since a score with no clock has no ceiling, and the
  // two-player buzz-in posts nothing for Pictionary's reason — its players are not
  // accounts. Streaks and solved counts are kept per device; see `Game24Stats`.
  //
  // Key `24`, styled after `2048`. Permanent: it is stored in `gam_scores.game_key` and
  // `gameSlotId` derives the icon slot `games_card_24` from it.
  {
    key: "24",
    name: "24",
    description: "Four cards, + − × ÷ and brackets. Make exactly 24.",
    status: "available",
    scoreUnit: "points",
  },
];

/** The catalogue entry for `key`, or undefined when nothing matches. */
export function findGame(key: string): CatalogueGame | undefined {
  return GAME_CATALOGUE.find((game) => game.key === key);
}

/**
 * Whether `key` names a game in the catalogue.
 *
 * Used to validate a score before it is written, so a crafted request cannot fill the
 * scoreboard with rows for a game that does not exist.
 */
export function isKnownGame(key: string): boolean {
  if (GAME_CATALOGUE.some((game) => game.key === key)) return true;

  /*
    Arrow Clearing's tiers are scoreboard keys without a catalogue entry of their own —
    one card, three leaderboards. They are legitimate score keys and must pass here, or
    `recordScoreSchema` rejects every Harder and Nightmare result.

    Enumerated from `ARROW_DIFFICULTY_SETUP` rather than matched as a prefix: a prefix
    test (`key.startsWith("arrow-clearing-")`) would let a crafted request invent
    `arrow-clearing-trivial` and open a leaderboard nobody can play, which is the exact
    thing this function exists to prevent.
  */
  return ARROW_DIFFICULTIES.some(
    (tier) => ARROW_DIFFICULTY_SETUP[tier].gameKey === key,
  );
}

/** Only the games that can actually be played, for the Arcade list. */
export function listPlayableGames(): readonly CatalogueGame[] {
  return GAME_CATALOGUE.filter((game) => game.status === "available");
}
