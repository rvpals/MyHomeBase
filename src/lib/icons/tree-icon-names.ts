/**
 * Every concept `TreeIcon` can draw, as a value rather than only a type.
 *
 * **Why this exists as a list and not just `keyof typeof TREE_ICONS`.** The glyph table
 * lives in `src/components/tree-icons.tsx`, which imports React — so nothing under
 * `src/lib/` may import it (ARCHITECTURE.md). The icon-slot registry and its test both
 * need to *iterate* these names to prove that every slot's `defaultConcept` is a concept
 * some glyph table actually has, and a type can't be iterated.
 *
 * Before this file, the test kept its own hand-copied list with a comment asking whoever
 * touched the glyph table to update it. That drifted exactly once and cost a red gate:
 * `new-journal` was added with Journal's New Entry section and the copy wasn't updated,
 * so a registered slot pointed at a concept the test believed didn't exist.
 *
 * **The list and the table are now kept honest by the compiler, not by a comment.**
 * `tree-icons.tsx` declares `TREE_ICONS` as `satisfies Record<TreeIconName, ...>`, so a
 * glyph added there without a name here fails typecheck, and a name here with no glyph
 * fails too. Mirrors `MODULE_ICON_NAMES` in `src/lib/modules/icon-names.ts`, which the
 * module side has always done this way — and which is why the module side never drifted.
 *
 * Order follows the glyph table, which groups by where the concepts came from.
 */
export const TREE_ICON_NAMES = [
  // The original nav and row-action set.
  "flash",
  "note",
  "calendar",
  "clipboard",
  "clip",
  "shield",
  "refresh",
  "pencil",
  "trash",
  "sliders",
  "gear",
  "classroom",
  "list",
  "newspaper",
  "plus",
  "chart",
  "upload",
  "quote",
  // A quill pen — Journal's New Entry section. Deliberately not `plus` (which says
  // "add" without saying what) and not `quote`, a book *with* a quill (Report's).
  // The key stays `new-journal` though the drawing is now a pen: it is a
  // `defaultConcept` in slots.ts and renaming it would strand that reference.
  "new-journal",
  "stock-quote",
  "grid",
  "window",
  "palette",
  "info",
  // The message queue's button in the utility header. A place — the one icon in
  // this pair that gets a slot (`chrome_header_messages`).
  "bell",
  // The marker beside a ticker whose monitor has fired. A *state* glyph, so it
  // has no slot and sits in `ALWAYS_CLASSIC`: its job is to read as a warning,
  // which a themed set's decorative "alert" artwork would undo.
  "warning",
  "history",
  "users",
  "database",
  // A document with a table ruled into it — Tools' CSV File Browser. Deliberately
  // not `database` (the SQLite browser's, and the two sections sit adjacent in the
  // same panel) and not `list` (rows of anything, which loses "this is a file").
  "csv-file",
  "shapes",
  // Three linked nodes — Journal's Topics section, which draws exactly that.
  // Deliberately not `shapes` (Meta Data's, and the two sections both concern
  // tags, so sharing a glyph would blur them), not `chart` (Report's) and not
  // `search`: a topic lookup starts with a search box but the section is about
  // the relationships it finds, not the finding.
  "network",
  "search",
  "magic",
  // Two sparkles — "ask a language model about this". Next to the favourite star in
  // the ticker viewer, so it is deliberately not a star of its own.
  "ai-spark",
  "player",
  // Favourites, filled and unfilled, for the two things that can be kept.
  "star",
  "star-filled",
  "heart",
  "heart-filled",
  // Picture Gallery.
  "photo-stack",
  "photo",
  "photo-folder",
  // Tools → File Center: a plain folder, "files on disk".
  "folder",
  "album",
  // Music Library view tabs. A vinyl record for Albums and a bewigged composer's bust
  // for Artists -- hand-drawn in every icon set (no themed set ships either).
  "vinyl",
  "musician",
  // The Arcade game cards.
  "game-2048",
  "game-arrows",
  "game-tetris",
  "game-sudoku",
  "game-blackjack",
  "game-minesweeper",
  "game-mahjong",
  "game-pacman",
  // Pictionary. A pencil mid-stroke over the line it is drawing — the drawing game,
  // not a note being written, which is what the plain pencil glyph would say.
  "game-pictionary",
  // Word Wizard. Three letter tiles in a stepped row — a word being laid down.
  "game-word-wizard",
  // Battleship. A hull on the waterline with a funnel, over a wave.
  "game-battleship",
  // Chess. A knight in profile on its base — the piece that says "chess" at 16px when
  // a board does not: an 8x8 grid shrinks into the same grey square as Sudoku's and
  // Minesweeper's, which sit a few cards away in the very same list.
  "game-chess",
  // The 24 Game. The four operation signs in a 2x2 — the arithmetic, not the deal:
  // two overlapping cards is already Blackjack's mark, a few cards away in the list.
  "game-24",
  // Journal's Location Manager. A map pin — the mark for a single saved place.
  // Deliberately not `flash`/`plus`: this says *where*, not *do something*.
  "pin",
  // Journal's Location Map — a folded paper map, i.e. several places at once.
  // Distinct from `pin` on purpose: the two sit adjacent in the same panel, and
  // one place vs many is exactly the difference the reader is picking between.
  "map",
  // Household. A chef's hat for the recipe box, and a till slip for the paperwork.
  // `recipe` is deliberately neither `note` nor `list` — both are already in use in
  // adjacent navs, and a recipe box is a place, not a page of text or a set of rows.
  // `receipt` arrives with `recipe` rather than after it: receipts are named in the
  // module's own description, so the second consumer is already on the roadmap.
  "recipe",
  "receipt",
  // The "expenses around this date" buttons the Journal's entry viewer and its
  // calendar draw — a dollar sign in a coin.
  //
  // Deliberately NOT `wallet`: that is a MODULE icon concept (Expense's own), and
  // these slots resolve against this list, so naming it would render nothing at
  // all. Also not `receipt`, which Household's HSA paperwork already wears two
  // navs away — a till slip says "the paper that proves it", and these buttons
  // say "the money itself", which is the distinction a reader needs when the
  // glyph sits beside a journal entry rather than inside a filing screen.
  "money",
  // The "launch module" button on the home screen's cards — opens the module the card's
  // numbers belong to, at its landing page. A button, so it is in `ALWAYS_CLASSIC` and
  // no icon slot points at it.
  "rocket",
  // Journal's locked-entry marker. A padlock rather than reusing `shield`: the
  // shield reads as "protected by something", the padlock as "fastened shut by
  // you", and the lock is a toggle the reader sets by hand. A *state* glyph, so
  // it is in `ALWAYS_CLASSIC` and no icon slot points at it.
  "lock",
  // Journal's pinned-entry toggle. A thumbtack seen side-on, filled and unfilled,
  // exactly as `star` and `heart` are.
  //
  // Deliberately NOT `pin`: that is a map pin, the mark for a saved *place*, and it
  // already appears on the very same entry form in the location picker. One glyph
  // meaning both "this entry is kept" and "this is where it happened", on one screen,
  // is the collision this pair exists to avoid. Also not `star`/`heart`: both are
  // taken by favourites elsewhere, and the stored column, the filter (`pinned = yes`)
  // and the button all say *pinned*.
  //
  // A clothespin was drawn first and rejected — at 16px a peg collapses into an "H",
  // and filled it becomes a solid block. See the glyph comment in `tree-icons.tsx`.
  //
  // A *state* glyph carried by outline vs solid, so both are in `ALWAYS_CLASSIC` and
  // no icon slot points at either.
  "pushpin",
  "pushpin-filled",
  // Journal's Clone button — two offset sheets, the long-standing "duplicate"
  // drawing. Deliberately not `note` (a single page, already the nav's "a page
  // of text"), not `clip` (attachment), and not `plus`, which says "add" without
  // saying what is being added. Nothing else in this list means *duplicate*, and
  // a clone's whole claim is that the new thing starts as a copy of an old one.
  "copy",
  // Journal's "Show interesting person info" button in the entry viewer — one
  // round face. Deliberately not `users` (two people: Admin's user management)
  // and not `musician` (a bust, already Music's Artists tab).
  "face",
  // The phone entry form's Weather chip (`journal_group_weather`). A cloud, the
  // one shape that says "weather" at 16px whatever the sky is doing — a sun would
  // read as "light mode", a raindrop as "water". Hand-drawn; no themed set ships it,
  // so every set falls back to this drawing.
  "cloud",
  // Household's Home Products group heading. A cardboard box seen three-quarter on,
  // the one shape that says "a thing that was bought" rather than a document. Not
  // `shapes` (Admin's), not `receipt` (the HSA's paperwork) and not `clipboard`.
  // Hand-drawn only, like `cloud`: themed sets fall back to this drawing.
  "box",
] as const;

/** One concept `TreeIcon` can draw. */
export type TreeIconConcept = (typeof TREE_ICON_NAMES)[number];
