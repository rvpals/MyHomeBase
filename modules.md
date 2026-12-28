# Modules

The registry of MyHomeBase's feature modules, and the recipe for adding another
one consistently.

This complements — does not replace — `ARCHITECTURE.md` (layering and the
module boundary rules), `coding-guide.md` (table prefixes and migrations),
`components.md` (reusable UI), and `design.md` (styling). Read this one before
creating a module or changing what a module *is*; read those for how to write the
code inside it.

## What a module is here

Two senses of the word, and they must not be confused:

- **A registered feature module** — a row in `sys_modules`. It has a slug, names,
  a description, a sequence, an icon, and optional carousel artwork. It appears
  on the home grid and the app bar, is grantable per-user, and is reachable at
  `/modules/<slug>`. That's what this document registers.
- **A library module** — a folder under `src/lib/`, used only via its `index.ts`
  (`ARCHITECTURE.md` → *Modules*). A feature module owns one or more of these;
  plenty of library modules (`auth`, `weather`, `settings`) back no feature
  module at all.

## The registry

Field names below are the domain type's (`Module` in
[src/lib/modules/types.ts](src/lib/modules/types.ts)); the `sys_modules` columns
are the `snake_case` equivalents.

| Slug | Short name | Long name | Description | Seq | Icon | Prefix |
|---|---|---|---|---|---|---|
| `investments` | Investments | Investments | Manage stock, ETF and fund investments. | 2 | `chart` | `inv_` |
| `journal` | Journal | My Journal | A place to keep a journal with daily recordings. | 3 | `journal` | `jrn_` |
| `csv-analysis` | CSV Analysis | CSV Data Analysis | Import a CSV file for analytics. | 4 | `folder` | `csv_` |
| `expense` | Expense | Expense Tracker | Track credit-card spending by category. | 5 | `wallet` | `exp_` |
| `classroom` | Classroom | Classroom | Attendance registers and exams. | 6 | `roster` | `cls_` |
| `music-library` | Music Library | My Music Library | Browse and stream your music collection. | 7 | `music` | `mus_` |
| `games` | Games | Games & Puzzles | Play a quick game and keep a high-score board. | 8 | `game` | `gam_` |
| `picture-gallery` | Picture Gallery | My Picture Gallery | Browse the photo archive and the pictures you have kept. | 9 | `photo` | `pho_` |
| `tools` | Tools | Tools & Utilities | This module list all the utilities and tools | 10 | `tool` | `tol_` |
| `household` | Household | Household | Recipes, receipts, the HSA and home products — the household's paperwork. | 11 | `household` | `hsh_` |
| `clips` | Clips | Clips | Rich-text notes with tags and pasted images, linkable to a journal entry. | 12 | `folder` | `clp_` |
| `documents` | Documents | Document Library | Filed documents with categories, tags and their attachment files. | 13 | `folder` | `doc_` |
| `code-library` | Code Library | Code Library | Reusable code snippets, filed by language and kept as plain text. | 14 | `book` | `cod_` |
| `video-library` | Video Library | My Video Library | Catalogue the videos on the NAS: file new ones from the intake folder, then browse and play. | 15 | `video` | `vid_` |

Sequence 1 is deliberately vacant: it belonged to the Real Estate module, retired
in `migrations/0026_drop_real_estate_module`. Its `rei_` prefix is retired with
it and must not be reused.

`sys_` is the platform prefix — settings, users, sessions, module registration
itself. It is not a feature module and never appears in the table above.

Picture Gallery gained the `pho_` prefix in migration 0087, with Albums — its first
tables. Everything else it shows still belongs to other modules; see its entry under
*Per-module detail*.

Short name is what the UI shows (home grid, app bar, nav badge). Long name is the
fuller title for admin screens. Both are **admin-editable at runtime**, so no
component may hardcode either — read them from the module row, as
[classroom-section.tsx](src/app/(protected)/modules/[slug]/classroom-section.tsx)
does before badging the nav.

### Per-module detail

**Investments** (`investments`) — the largest module. Brokerage accounts,
positions, transactions, watch lists, a daily-glance dashboard, ticker detail
with news and risk, and CSV import from broker statements. Backed by several
library modules (`stock-positions`, `stock-analytics`, `stock-watchlist`,
`stock-daily-snapshot`, `tax-lots`, `investment-accounts`, `market-data`,
`market-indexes`, `ticker-*`) that all share the one `inv_` table prefix — though
several of the newest (`stock-simulation`, `market-indexes`, `ticker-heatmap`) own no
table at all. The **Heat Map** section (`ticker-heatmap`) fetches on open and stores
nothing; its ticker list is held positions plus every watch-list row plus favorites.

The **Tax Lots** section scores each *purchase* rather than the blended position,
because tax is assessed per lot: two buys of one stock can sit on opposite sides of
the one-year long-term line. It owns `inv_tax_lots` (migration 0083) and the
`src/lib/tax-lots` library module. Four choices worth knowing:

- **Split normalization is the feature.** A lot is entered as the confirmation
  printed it, and every split effective *strictly after* the buy date is applied —
  strictly, because shares bought on an effective date already trade post-split.
  Cost basis is invariant across the adjustment, which is the identity the tests
  assert.
- **The split table is hand-maintained code**, in `src/lib/tax-lots/splits.ts`, not
  fetched. The market-data client can report split events, but an analyzer whose
  cost basis silently changes when a provider revises its history is worse than one
  you update deliberately.
- **`is_split_adjusted` decides whether that table is applied at all**, since a
  modern broker export is usually already restated. It defaults to "not adjusted":
  over-applying is loud and obvious (400 shares becoming 16,000), under-applying is
  quiet and looks plausible.
- **XIRR reads "—", never 0%, when there is no answer** — a single purchase date, or
  everything bought today. A zero there would be indistinguishable from a genuinely
  flat return.

The section runs in three modes, all through the same `analyzePortfolio` maths so
they can never report different figures for the same lots:

- **Stored** (`?ticker=NVDA`) — the recorded lots for one position, editable.
- **Ad-hoc** (`?lots=…`) — transactions passed in on the URL, scored and **not
  saved**. The URL is the state, which is what makes an analysis bookmarkable when
  nothing is persisted; an unusable payload falls back to the stored view rather
  than 404ing. "Save these as my lots" writes them through `createTaxLot`, skipping
  any already recorded on `(buyDate, shares, pricePerShareCents)` — that duplicate
  check is what makes the button safe to press twice, since the set usually arrives
  seeded from the ledger it was derived from.
- **Multi-ticker** (`?tickers=…` or `?seedTickers=NVDA,AAPL`) — several symbols,
  each with its own divider-separated section, plus a grand total. What the
  **Add by tickers** picker emits. `?seedTickers=` carries only the symbols, so a
  link stays short and always reflects the *current* ledger; `?tickers=` carries a
  full edited payload so a refresh reproduces exactly what was on screen.

Two entry points seed a set from the recorded trades, both via `lotsFromTrades`:
the ticker viewer's **Calculate Tax Lots** button (Our data tab → Transactions
card) and the **Add by tickers** picker. Both keep only **buys** and report how
many sells were skipped — a tax lot is a purchase, and which lots a sale consumed
is a decision the ledger doesn't record. Seeded rows are flagged
`isSplitAdjusted: true`, because a broker reports today's shares; re-applying the
split table would report 40× a 2019 NVDA position.

The multi-ticker total deliberately omits a **blended cost basis** and any share
count: dollars per share across different symbols is not a unit, and a
plausible-looking nonsense number is worse than an absent one. The combined
**XIRR** *is* reported, solved once over every purchase in the selection rather
than averaged from the per-ticker rates — an average weights a $500 position the
same as a $50,000 one.

Reachable from the CLI as `npm run cli -- tax-lots --ticker NVDA`, plus
`--normalize` (restate one ad-hoc lot), `--adhoc --lot date:shares:price` (repeatable,
storing nothing unless `--save`), `--from-trades --ticker NVDA` (seed from the
ledger) and `--tickers NVDA,AAPL,MSFT` (the multi-ticker roll-up).

The **T-Bill** section (migration 0186) tracks US Treasury Bill purchases, which are
neither positions nor tax lots and get their own table, `inv_tbill_purchases`, and
library module, `src/lib/treasury-bills`. Four things worth knowing:

- **A bill is recorded whole, on the day it is bought.** It is purchased at a discount
  and redeemed at face value on a date fixed at purchase, so the payout date and
  payout amount are **required**, not filled in at maturity. There is no pending state
  to model, which is why every row can compute its gain and yield immediately.
- **Four figures are not columns.** Gain Amount, Gain %, # of Days to Maturity and
  Yield are recomputed on every read, so an edited row can never disagree with its own
  derived values. Gain % and Yield read **"—", never 0%**, when there is nothing to
  divide by — the same rule the Tax Lots XIRR follows, and for the same reason.
- **Purchase Price is a quoted rate, not money**, so it is `REAL` rather than cents: a
  Treasury price is per **$100 of face value** and carries six decimals, and rounding
  to cents moves the computed yield. The schema caps it at 100, because the yield
  formula is only meaningful below par. `amount_spent_cents` and
  `payout_amount_cents` *are* money and stay integer cents.
- **Amount Spent is stored, not derived.** It could be shares × price, and the form
  auto-fills it that way, but the broker's settled figure includes rounding the
  formula does not reproduce — and the gain is measured against what actually left
  the account.

The **T-Bill Stats** card carries five totals (invested, gained, total return, average
yield, average gain) and a **total gain over time** line. Both averages are plain
unweighted means of their column, as specified, so a $500 bill counts as much as a
$50,000 one; the average yield is taken over the rows that *have* a yield rather than
over all rows, so a "—" does not drag it toward zero. The chart's axis is each bill's
**payout** date, not its purchase date: the money arrives when the bill matures, and
crediting it at purchase would make the line climb ahead of the account.

CSV files load through the module's existing **CSV Import** section as a fourth import
type beside Positions, Transactions and Account Performance — that screen was always
"one screen for all import types", so a separate T-Bill import screen would have been a
second one in the same module's nav. It adds **no migration**: saved mappings live in
the shared `csv_named_mappings` table under `import_type = 'TBill'`. The importer
matches on **symbol + purchase date**, reads the stored keys once before the run so a
file's second genuine buy of one bill on one day is not mistaken for a duplicate, and
**refuses** a row whose date it cannot read rather than defaulting it to today the way
the shared `parseDateToIso` would — a misread date changes the term, and the term
divides into the yield.

Reachable from the CLI as `npm run cli -- t-bills`, plus `--stats`, `--chart`, `--add`,
`--edit`, `--delete`, and `npm run cli -- import-tbills-csv --file <path>` with an
optional `--dry-run`.

The **Export for AI Analysis** section packages the portfolio as a prompt to paste
into any LLM. It **adds no table and no migration** — everything is derived from
the positions and accounts already stored, recomputed per request. Its library
module, `src/lib/portfolio-export`, aggregates holdings **by ticker across
accounts** (so a symbol held in two accounts is one row carrying both), renders
Markdown or JSON, and prepends an analyst brief that states the data dictionary,
the caveats and the requested output shape.

Two decisions worth knowing:

- **Account type is inferred from the account's name**, not stored — `inferAccountKind`
  reads "ROTH", "401K", "VOYA", "Health Savings" and falls back to `Taxable`. There is no
  `account_type` column, so adding one would have meant a migration plus a field to
  maintain by hand. Only `Taxable` and the IRAs export by default; employer plans and the
  HSA are listed as deliberately excluded, because they hold a balance but no positions
  and an opaque number helps no analysis.
- **Account names never leave the machine.** They carry an institution and sometimes an
  employer, so the payload replaces each with its tax treatment (`Taxable Account 1`,
  `Roth IRA`). Security *names* are untouched — "JP Morgan Chase & Co." is a holding,
  not an account, and a blanket scrub would corrupt it.

Expense ratios are reported as `null` everywhere: nothing in the app tracks one, and the
prompt tells the model to supply its own and flag them as unverified rather than letting
it silently invent figures.

A fourth focus, **Diversification & Alternatives** (2026-09-14), adds the measured
correlation work: the most- and least-correlated pairs with their combined weight, each
holding's correlation to SPY, and the GICS sectors held at nothing or almost nothing. It
**reads the existing `inv_stock_correlation_cache`** rather than computing — the preview
regenerates on every tick, and a fresh matrix is one provider call per holding — with a
**Refresh correlations** button for an explicit recompute. That cache is shared with
Chart & Analysis, so refreshing in either place serves both. Candidate tickers come from
the model, not from a stored universe: the export supplies the gaps and the reference
correlations, and the prompt requires every suggested ticker to be marked unverified and
sized. When no matrix exists the section is omitted and the prompt says so.

Reachable from the CLI as `npm run cli -- export-portfolio`, plus `--format json`,
`--focus fees,tax`, `--focus diversification`, `--kinds "Roth IRA"` and
`--refresh-correlations`. Piping to a file is the point — the same text the modal
copies, available to a script. See `export_for_AI_Analysis.md` for the full feature
write-up.

The **Simulation** section answers "had I bought this then?" — one ticker, a share count,
and any of ten windows (1 Week through MAX) ticked at once. It **adds no table and no
migration**: nothing is saved, because a run is a question rather than a position, and
every price is fetched live from the chart feed already wired for the rest of the module.
Its own library module, `src/lib/stock-simulation`, holds the arithmetic; it depends on
`src/lib/market-data` through that module's `index.ts` and needs no repository at all.
Four choices worth knowing:

- **A range is a hypothetical *entry date*, not a holding period going forward.** "6 M"
  buys at the close six months ago and holds to today, so every row shares one current
  price and differs only in what it assumes you paid — which is what makes ticking
  several at once the point of the screen. The alternative reading (buy today, hold six
  months) would need a price forecast, and there isn't one.
- **The results are one `DataGrid`, not a card per range.** Every range reports the same
  five figures, so a table lets them be compared down a column, which is the reason to
  tick several at once. It cost nothing to get right: the grid is the app's mandated
  table, and below 1024px it delegates to `DataGridCompact`, turning each range back into
  a card where eight columns wouldn't fit.
- **The Price Overlay is normalized on both axes** — x is progress through each window
  (0–100%), y is percent change from that window's own buy price. Plotted as real dates
  and real dollars, a ten-year line would squash a one-week line into a few pixels at the
  right edge; normalizing is what lets them share an axis. Every line starts at 0%.
- **A range that fails is reported, not thrown.** Windows are fetched in parallel and
  settled independently, so a symbol younger than its ten-year window is listed under the
  table as unavailable while the rest still report. A fresh listing legitimately fails
  everything but the shortest.
- **`1wk` and `2wk` are fetched as `1mo` and trimmed.** Yahoo has no two-week range, and
  its one-week range only pairs with intraday intervals — asking for `1wk`/`1d` returns
  about five bars with the first often missing, and that first bar *is* the buy price.
  Trimming measures back from the series' own last bar, not from now, so a run on a Sunday
  can't lose Friday's close.

Gain/loss is **price return only** — dividends, fees and taxes aren't counted, and the
screen says so beside the Run Sim button.

The dashboard opens on an **Indexes** card — the major benchmarks, above your own
portfolio, because "how did the market do?" is the question that frames every number
below it. `src/lib/market-indexes` holds the catalogue (eleven symbols in four groups:
the S&P, NASDAQ, Dow, Russell and VIX; gold, silver and WTI; the 10-year yield and the
dollar index; bitcoin) and the one fetch over it. It adds **no table and no migration** —
nothing is stored, because a market level is a reading rather than a record, and every
quote comes from the chart feed already wired for the rest of the module. Four choices
worth knowing:

- **Nothing is fetched on page load.** Eleven calls to an unauthenticated provider on
  every visit to the dashboard would make the module's landing screen pay for a card that
  may be collapsed, so the card ships empty with a **Refresh all** button in its header
  (`CollapsibleCard`'s `headerAction` slot, which sits outside the toggle) that fetches
  the whole board on demand. The result lives in the card's own state until the next press.
- **A level carries its unit.** `^GSPC` is a point level, `GC=F` is dollars an ounce, and
  `^TNX` is a percentage already — so `IndexUnit` travels with every row and the view
  formats by it. Printing all three as currency was the obvious bug to avoid: the S&P is
  not worth $7,675.
- **A dead symbol is reported, not thrown.** Symbols are fetched in parallel and settled
  independently, so one 429 leaves the other ten on screen and names the missing one
  underneath. A card that blanked because gold timed out would be worse than one that
  says so.
- **It is the first widget, and existing layouts get it first too.** Shipping a widget at
  the top of `DASHBOARD_WIDGET_IDS` exposed a flaw in `resolveDashboardWidgets`: it
  *appended* unknown-but-new widgets, so every user with a saved layout would have found
  the new card at the bottom. It now inserts a new widget before its nearest already-known
  catalogue successor, which puts Indexes first for a default layout and beside its
  neighbours for a reordered one — without overriding any ordering the user chose.

The dashboard heading carries a **ticker search** — a magnifier that suggests symbols
the system already knows, partial-matched. `src/lib/ticker-search` owns the matching:
it merges the three places a symbol can already be known from (positions, watch-list
items, cached profiles), keeping the strongest per symbol, and ranks prefix hits above
substring ones. It adds **no table** — every source already exists. Free text is
allowed, and which tab the viewer opens on depends on the answer: a symbol we hold or
watch opens on *Our data*, one we've never seen opens on the *Yahoo* tab, because its
own-data cards would all be empty. Matching is on the **symbol only** — no company
name is stored anywhere (`inv_ticker_profiles` holds sector and industry, not a name),
so matching one would have meant a migration for a search box.

Beside it sits a **favorites** star — a short hand-picked jump list for the symbols you
open every morning, which is the want a search box does *not* serve. `inv_ticker_favorites`
(`migrations/0058`) holds one row per symbol, keyed by the ticker itself since a favorite
has no identity beyond it. Starring happens in **one place** — the ticker viewer's header —
because every ticker in the app already opens that dialog, so one control covers the
positions grid, the transaction list, a watch list, a mover row and both dashboard
dropdowns. Favorites are **shared and independent of watch lists**: a favorite carries
nothing but the symbol, where a watch-list item carries shares, an add-price and a
reminder. `0058` records why that isn't unified, and why nothing prunes a favorite whose
position was sold.

**Journal** (`journal`) — dated entries with categories, tags, locations (with a
map), and images; saved filters; CSV and calendar (`.ics`) import; a Log tab under
**Entries** for logged activities. Saved places live under Administration → Locations,
not here. A filter
query travels in the URL (`?filter=`) so a filtered list is linkable. Libraries:
`src/lib/journal` (saved places: `src/lib/sys-locations`).

**New Journal Entry** (`new-entry`) is the entry form, on a route of its own. It was a
`New Journal` card on the home screen, revealed by a quill button in the title row; that
button is gone, and the section panel is the one way in. It **adds no table and no
migration** — it renders `JournalEntryEditor` (`mode="new"`) against the same
`createEntry` use-case, so nothing about how an entry is written changed. Two choices
worth knowing:

- **The toggle machinery went with it.** Revealing a card from the title row meant sharing
  open/closed state across a server boundary (the header rendered the already-loaded
  section body as `children`), which needed a `JournalNewEntryContext`. A route needs
  none of that, so the context is deleted and the home screen's header is a plain sibling
  of its body again.
- **The slug is `new-entry`, and stays that way.** It is both the route and the
  `journal_section_new_entry` icon-slot id; renaming either would orphan an uploaded icon
  override. The label above it is free to change, the slug isn't — the same rule that
  keeps `import` named `import` while showing "CSV Import".

The section's nav glyph is `new-journal`, a notebook with a plus in the page, hand-drawn
in `tree-icons.tsx`: no Iconify set in `TREE_ICON_GLYPHS` covers the concept, and the two
nearest keys were both taken — `quote` (a book and quill) is Report's, and `plus` says
"add" without saying what.

The form itself is `JournalEntryEditor`, **one component for New and Edit** (`mode`),
with **three tabs over one state** (mock: `docs/mocks/journal-entry-mock.html`):

- **Main** carries Date, Time, Title, Categories, Tags and Content (plus the prefill
  template picker in New). **Location & Weather** carries the weather buttons and
  reading, Place name and the locations picker with its map — the GPS button writes to
  the locations list *and* Place name, so the control and everything it fills sit on one
  screen. **Misc** carries, in Edit, the clips (attached/detached immediately) and the
  read-only entry details; in New it is empty.
- **A sticky strip** at the bottom holds Save and Close (and Clear in New). Close asks
  before discarding unsaved changes. In New, Lock / Pin / Encrypt sit in the header; in
  Edit only Pin does.
- **The state stays in `JournalEntryEditor`, above the tabs.** `Tabs` unmounts the panel it
  isn't showing, so a Misc field owning its own state would lose what was typed the
  moment the writer flipped to Main and back. Save, Clear and the error line also live
  outside the strip: a Save button that vanishes on one of two tabs is a trap, and an
  error raised by a Misc action has to stay readable from Main.
- **Date *and* time are seeded from the browser's clock**, and re-seeded by `reset()` so
  the second entry of a sitting is stamped when it is written rather than when the page
  loaded. Browser-side for the reason recorded under Prefill templates below: the clock
  that matters is the writer's, not the server's.
- **Content gets its own card** with two controls in its `headerAction`, so they stay
  reachable when the card is shut. **Full screen** mounts `FullscreenStage` — the real
  Fullscreen API, gated on `canGoFullscreen()` because iPhone Safari has no element
  fullscreen and a dead button is worse than none. **Handwriting** restyles the *same*
  textarea in `font-script-journal` on a `.paper-texture` sheet rather than swapping in a
  preview, so the writer keeps typing in cursive instead of leaving the mode to edit. Both
  compose: fullscreen + handwriting is a full-screen cursive sheet. **The face is an admin
  setting** — Administration → Display Settings → Script Fonts — and is this module's own,
  separate from the Daily Quote's. See `design.md` → *The two exceptions: `font-script` and
  `font-script-journal`* for why 20px is a floor here, why this mode does not step down on
  a phone, and why the size is not rescaled when the face changes.

**Handwriting font size** is a preference (Preferences → *Handwriting font size*),
stored as the `handwriting_size` module setting. Four named steps — Small 20px, Medium
24px, Large 30px, X-Large 36px — offered from one table, `HANDWRITING_SIZE_OPTIONS` in
`src/lib/journal/preferences.ts`, which the dropdown and the field both read. It **adds
no table and no migration**: journal preferences are `sys_module_settings` key/value
rows, which is why `photo_root` and `temperature_unit` needed none either, and an
install with no row resolves to Small. Four choices worth knowing:

- **The stored value is the Tailwind suffix (`xl`, `2xl`, …), not a pixel count.**
  Tailwind compiles classes ahead of time, so an arbitrary number can't become one at the
  call site — `text-[${n}px]` emits no CSS at all. Storing the suffix keeps every
  representable value a class that provably exists, and the options table holds all four
  as literals so the scanner finds them.
- **The floor lives in the type, not in a check.** `JournalHandwritingSize` has no member
  below `xl`, and `resolveJournalPreferences` clamps an unrecognised stored value back to
  it, so a hand-edited settings row can't render the field below the 20px script
  minimum or with no size class at all.
- **It sizes cursive only.** With Handwriting off the field stays the standard form-field
  size, so it still matches Title and Place name; a 36px plain textarea beside them would
  look like a mistake. The hint under the dropdown says so where the choice is made.
- **It is per module, not per user** — one setting for everyone on a shared install,
  exactly like Temperature unit and Photo folder. It also **travels in the metadata
  backup** and is applied on restore, unlike `photo_root`, which is skipped: a NAS volume
  path means nothing on another machine, while a type size is a reading preference that
  belongs with the journal. A bundle written before the preference existed parses fine and
  restores the floor, via the schema's default.

The **Calendar** section shows those entries as a grid, in one of four ranges —
week, `weeks` (the rolling **5 Weeks**: the anchor's week plus four, stepping one week
at a time, the 1st of each month labelled "Nov" in place of "1"), month or year — with
the range, the period and the clicked day all in the URL
(`?scope=&anchor=&date=`), so a particular month with a day open is a bookmark. The
scope strings are permanent. It **adds no table of its own**: every cell is drawn from
`jrn_entries` rows that already exist, read by one `listEntriesInDateRange` call bounded
by the visible period rather than by filtering the whole table in memory.

Each title in a cell starts with a **dot** coloured by the entry's first category (in the
entry's own order) that has a colour; `jrn_categories.color` (migration 0172) holds a key
from the shared tint palette `src/lib/shared/tint.ts` — the one Clips cards use — never a
hex, and is set in Categories → Edit with `TintPicker` or by
`journal-taxonomy category --set-color`. No coloured category means the theme accent.
Cells also mark pinned and locked entries. **Display** (desktop) puts the grid on a
`FullscreenStage`, read-only, refreshing every 15 minutes. The year view has a legend, and
its shade levels come from `calendarHeatLevel` in the library.

The **Saved Locations** section lists the application-wide location library
(`sys_locations`, migration 0140) with a count of how many entries were written at each
place, and links each count to `/modules/journal/saved-locations/<id>` — a real route, not
a dialog, because "every entry at the playground" is worth bookmarking. It **adds no
table**: the places are Admin → Locations' to own and this screen creates, edits and
deletes nothing.

The link it counts is `jrn_entry_locations.saved_location_id` (migration 0151), written
only when a pin is picked from the library. An entry still stores its **own copy** of the
coordinates, name and street address, exactly as before — the id sits beside that copy and
changes nothing about what an entry displays. Three consequences worth knowing:

- **Counts start at 0 for everything** the day 0151 runs. Nothing is backfilled, so only
  entries written afterwards link, and the screen says so until the first one appears.
- **A map-dropped pin, a CSV import and an .ics import all link nothing**, correctly —
  none of them resolves against the library.
- **Deleting a saved place leaves its entries pointing at a row that is gone.** There is no
  foreign key on purpose (the module must not be blocked by a platform table), so the
  drill-down treats a missing place as ordinary and lists the entries under a heading that
  says so rather than 404ing them.

The counting is a **journal-side** query (`src/lib/journal/entry-locations.ts`), not a
subquery in `lib/sys-locations`: the journal may read the library, but the library may name
no module's table. `SavedLocationWithUsage.usageCount` is therefore still always 0 and is
not what this screen shows.

The **Topics** section takes a subject — a tag, a category, or any word — and shows the
entries about it three ways: a timeline of episodes, a force-directed graph, and the tags
and categories that keep it company. It **adds no table and no migration**, and there is
no LLM anywhere in it.

**Before a term is picked, the section shows the journal's map** — a graph whose nodes
are the *tags and categories themselves*, joined wherever two appear on the same entry,
each sized by how many entries carry it and coloured by whether it is a tag or a
category. Clicking a node opens it as the topic. This is the counterpart to the Graph
tab, and the difference is what each one's nodes are: the Map is every subject in the
journal (the whole shape), the Graph is the entries about one of them (one answer's
shape).

It needs no new component and no migration. `buildTopicMap` in
`src/lib/journal-topics/map.ts` counts the pairings in one pure pass over
`listEntries()` — the counts cannot come from `listTopTags`/`listTopCategories`, which
group by name and so never know which names shared an entry. `topicMapSubjects` then
feeds them to the same `buildTaxonomyGraph` the entry graph uses, by a trick worth
knowing: **each node's `tags` array is set to the pair tokens it takes part in**, so the
builder's "join wherever two subjects share a name" rule reproduces the map's own edges
exactly, with the physics untouched.

Two thresholds keep it legible, both defaulting to 2 and both in the library rather than
the view: a name on fewer entries than `minEntryCount` is dropped entirely, and a pairing
seen on fewer entries than `minSharedEntries` draws no edge. The second matters more —
spare nodes merely crowd a map, while a spurious edge actively misleads by pulling
unrelated subjects into one cluster. The view reports how many names were hidden, so the
threshold is something to reason about rather than a mystery. The chip list stays below
the map as the keyboard path and the narrow fallback.

**A topic is a term, not a stored row.** `/modules/journal/topics?topic=HSA` is the entire
state of the screen, which is what makes every tag chip elsewhere in the app a one-line
link into it and makes a lookup bookmarkable and sendable. A blank or unmatched `?topic=`
renders the picker rather than 404ing, the same forgiving rule `?tab=` follows. Nothing
persists, so nothing has to be curated, deleted, or kept in step with the taxonomy.

The matching lives in `src/lib/journal-topics/` as pure functions over entries. Five
choices worth knowing:

- **Fuzzy matching is deliberately conservative.** Trigram similarity at a 0.5 threshold,
  with exact and acronym rules above it, and terms of three characters or fewer skip
  trigrams entirely. `HSA` therefore finds the tag `H.S.A.` and the category
  `Health Savings Account`, and does *not* find "Shasta" or "has a". Short acronyms share
  trigrams with a surprising number of ordinary words, and a graph full of false edges is
  the one failure that makes the whole screen useless.
- **Title and body are matched by whole words, not by similarity.** A 400-word entry
  shares few trigrams with a 3-letter term however prominently it features, and a
  substring search for `art` would hit "start", "party" and "heart".
- **Body matching is off by default**, behind the `topic_match_body` preference. Tags are
  deliberate; a word buried in a long entry usually is not. The screen always reports how
  many entries the setting is hiding and links to Preferences — a setting that silently
  shrinks results is worse than no setting.
- **Encrypted entries appear, with their text sealed.** Their tags and categories are
  plaintext, so they genuinely belong to the topic; their title and body are never read.
  They show as "Encrypted entry" and are counted separately in the summary, because a
  graph that quietly omitted them would understate what the journal holds.
- **The episode gap is a preference** (`topic_episode_gap_days`, 14 by default, clamped
  1–365). Twelve entries tagged `HSA` across three years are three or four separate
  dealings with the same subject, and this is the gap that separates them.

The graph is drawn by [`TaxonomyGraphView`](./components.md#taxonomygraphview) over
`src/lib/shared/taxonomy-graph.ts` — **the same simulation the Location Manager uses**.
That module was lifted out of `lib/sys-locations/location-graph.ts` for this feature:
nothing in the physics was ever location-specific, so the generic constraint narrowed from
`SavedLocation` (which demanded latitude and longitude) to `GraphSubject` (`id`, `name`,
`categories`, `tags`), which a journal entry already satisfies. The location module is now
a thin face over it and the Location Manager is untouched.

Every way into a topic — the search button, the picker chips, the Related links —
goes through one `useTransition` and shows a [`BusyOverlay`](./components.md#busyoverlay)
while it runs. The lookup is a `router.push` to a server-rendered route that matches the
term against every entry, so without it the page sits unchanged for the whole wait and
reads as a click that didn't land. `NavPending` cannot cover this: `useLinkStatus` only
works inside a `<Link>`, and this is a programmatic navigation.

**Narrow:** the Timeline, Related and Entries tabs work as-is. The Graph tab shows the
Related list instead — a force graph at phone width is a hairball nobody can tap, which is
a genuinely different component rather than a restyled one and so reads `useIsCompact()`
rather than a `max-lg:` variant.

The date arithmetic lives in `src/lib/journal/calendar.ts` as pure functions over ISO
strings — grid shape and padding, the ‹ › stepping, the 30-character title elision, the
year view's heat scale, and parsing a typed date. Nothing about a calendar is computed in
the view, which is why `journal-calendar` can print the same grid in a terminal. Four
choices worth knowing:

- **UTC arithmetic on "YYYY-MM-DD" strings, never a local `Date`.** An entry's date is a
  calendar day the writer chose, not an instant, so building a local-time `Date` from it
  would shift the day west of UTC and file an entry under the wrong cell. "Today" is the
  one exception: it comes from `todayIsoLocal()` on the *server*, because read on the
  client it would be the device's clock and a phone in another timezone would highlight a
  different day than the entries were saved against.
- **A month grid is always 6 rows**, padded from the neighbouring months. A 5-row
  February beside a 6-row March would shift everything below the calendar while paging
  through a year. Padding days show their titles (so a day never looks empty in one month
  and populated in the next) but don't count toward the month's total.
- **Month and year steps clamp the day rather than rolling over** — Jan 31 back a month is
  Feb 28, not Mar 3 — so ‹ then › returns you where you started.
- **The Jump box takes an explicit format**, defaulting to `MM/DD/YYYY` and remembered in
  `localStorage`. `01/02/2026` is a real date in two formats and only the reader knows
  which was meant, so the format is a choice, not a guess; a native picker sits beside the
  box for when typing isn't wanted. Separators are lenient (`/`, `-`, `.`) since those
  never change the meaning — the *field order* never budges.

**Prefill templates** (`migrations/0062`) let a named set of field values start a new
entry. Configuration → **Templates** builds them; the New Entry form grows a dropdown
that fills the fields you left blank. Four choices worth knowing, all recorded in that
migration:

- **The values are JSON on one row**, not a child table — a template is read and written
  whole every time, exactly like `jrn_saved_filters.filter_json` (0043) in the same module.
- **A field carries a `mode`, not just a string.** A stored literal date would pin every
  new entry to a fixed day in the past, so `date` and `time` can be *current date* /
  *current time*, resolved at apply-time. `mode` is a real column rather than a sentinel
  like `@now`, which would be indistinguishable from someone typing that into a title.
- **Resolution happens in the browser**, for the same reason `todayIsoLocal()` does — an
  entry's date is the writer's calendar day, not the server's instant.
- **Applying fills blanks only.** A field already typed into is never overwritten, so the
  control needs no confirmation and no undo.
- **A template can carry an icon** (`migrations/0176`), optional, uploaded in the same
  dialog that names it. It shows beside the name on the Templates screen and in the New
  Entry picker — which is why that picker is an `IconSelect` and not a native `<select>`:
  neither `<select>` nor `<datalist>` can render an image in an option. The icon is keyed
  by the template's **id**, not its name, because the name is editable.

Locations and weather are deliberately not templatable: the entry form already resolves
both live from GPS, and a stored copy would be staler than one button press.

**Taxonomy combos** (`migrations/0177`) are the other half of that idea, and deliberately
*not* the same feature. A combo is a named pairing of categories and tags, managed on
Configuration → Meta Data → **Prefill Tags & Category Combo**, and applied from the
**Prefill Category/Tags Combo** button inside the Categories & Tags group box of **both**
entry editors. Three differences from a template, each load-bearing:

- **A combo replaces; a template fills blanks.** That is the whole point — a combo is the
  tool for fixing an entry that is already tagged wrongly, which a fill-only-blanks
  template cannot do. The editor confirms first, but only when there is something to lose.
- **A combo works on an existing entry.** A template is offered on New Entry only, because
  an entry written months ago has nothing for a template to seed.
- **An empty list is a real value.** A combo whose tags are `[]` *clears* the entry's tags.

Like the templates and the saved filters, a combo stores taxonomy **names as JSON**, so a
category or tag merge has to rewrite it — `taxonomy-merge.ts` now follows a merge into
three places, and the merge plan names the affected combos before anything is written.

**Both travel in the metadata backup.** The Meta Data screen's backup/restore bundle
carries the combos and the template icons alongside what it already held. The format
version stays at 1: every new field is optional or defaulted, so an older bundle still
restores and an older reader still ignores what it doesn't know.

**Persons** (`migrations/0189`, tables `jrn_persons` and `jrn_entry_persons`) are the
people an entry is about: a name, a birthday, a note and a headshot. They're managed on
Configuration → Meta Data → **Person**, which also has a *Map existing tag → person*
tool that links every entry carrying a tag to a person in one go. Entries pick their
people in the editor's Misc tab, and the viewer lists them under Misc Info. Choices
worth knowing:

- **Links are not part of the entry aggregate.** They have their own use-case
  (`setEntryPersons`) and stay put while an entry sits in the recycle bin, the same
  arrangement clip links use (0155). Every list and count joins `jrn_entries`, so a
  binned entry's links stay hidden until it's restored.
- **The display name is unique (`NOCASE`).** The pickers list it and the metadata
  backup matches on it.
- **Headshots are BLOBs served by `/api/journal/persons/[id]/photo`**, never base64 in a
  column. They are left out of the metadata backup to keep it small. A person's entry
  links travel as id plus date, and restore re-attaches a link only where that id is a
  live entry on the same date.
- **A clone copies its source's people too.**
- CLI: `journal-persons list | add | delete | map`.

**CSV import lives in its own section** — *CSV Import*, now the first child of the
**Data Management** group in the section panel. It used to be an "Import from CSV" card at
the bottom of the home screen; importing is an occasional, deliberate act, and the mapping
table wants the full page width. Its route is still `/import` and its icon slot is still
`journal_section_import`; only the label narrowed when Calendar Import joined it under the
group heading.

**It is a single screen, with no tabs.** It carried an *Import* / *Correct* pair until the
Correct tab — the duplicate finder and the recycle bin — moved out into sections of their
own; a one-tab tab strip is chrome that says nothing, so it came out with it. The
`correctSlot` prop that passed the server-rendered panel into the client view went too.

**CSV import is idempotent** (`migrations/0072`). Re-importing a file you have already
imported adds nothing; each repeated row is reported as *"Duplicate of an existing
entry"* in the same summary that reports a bad row. The Import screen has a **Skip
entries that already exist** checkbox, ticked by default, and the CLI has the matching
`--allow-duplicates`. Four choices worth knowing:

- **An entry is the same entry when its date, time and title match.** Content is
  deliberately excluded — a re-export whose body text was reflowed or lightly edited is
  still the same entry, and including it would import a second copy on every such edit.
- **The check counts rather than answers yes/no.** `entry_time` and `title` both default
  to `''`, so a bulk export can legitimately hold several untimed, untitled rows on one
  day. The importer compares how many copies the *file* holds against how many were
  *stored before the run began* and inserts the shortfall; a boolean would collapse them
  all into one entry. Same reasoning as `countMatchingTransactions` in `stock-positions`.
- **A match is declined by default, and overwritten only on request.** The plain import
  never updates an existing entry, so an edit you made in the app can't be clobbered by a
  stale CSV. The **Overwrite database from file** toggle (CLI: `--overwrite`) opts into the
  opposite and takes precedence over the skip checkbox — the two would otherwise disagree
  about what a duplicate means. It replaces the whole entry, so a blank cell clears that
  field, and it refuses a **locked** entry rather than unlocking it.
- **Overwrite confirms against a dry run.** `planJournalImport` walks the file and returns
  what each row *would* do without writing; the screen lists the entries about to be
  replaced and waits for Confirm or Cancel. Plan and import share one decision function
  (`walkJournalCsv`), so the list can't drift from what the import then does. Nothing locks
  the table between the two passes — in a single-user app the window is however long the
  dialog stays open, and the real run re-resolves each row anyway.
- **There is no `UNIQUE` index behind this.** `jrn_entries` still allows duplicates by
  design (0027), because typing the same title twice on one day by hand is the writer's
  business — uniqueness is an *import policy*, which is what lets the checkbox exist.
  0072 adds a plain index on `(entry_date, entry_time, title)` to make the count cheap.

**Calendar import** reads a Google Calendar `.ics` export (`migrations/0088`). Data
Management → **Calendar Import** takes an unzipped `.ics`, narrows it by date range and
title text, applies a set of fields to every entry it creates, and lets you tick which
events to keep. Parsing is `src/lib/journal/ics-parse.ts`; the use-case is `ics-import.ts`.
Five choices worth knowing:

- **No Google API, no OAuth, no key, no network call.** It reads a file the reader
  exported by hand (Settings → Import & export → Export). That was the whole appeal over
  the Calendar API, which would need a Cloud project and a stored refresh token to read
  data the reader can already download. The `.ics` parser is ~150 lines of
  line-unfolding, escaping and three date-time shapes — tested rather than depended on.
- **Matched on the `VEVENT`'s `UID`, not on date+time+title.** The CSV importer's key is
  right for a CSV, which has no stable identity, and wrong here: rename an event in Google
  or move its time and the `UID` survives, so a date+time+title match would import a
  second copy of every event the reader ever edited. `jrn_entries.source` /
  `external_id` hold the provenance, and re-importing **refreshes** a matched entry in
  place rather than duplicating it. A locked entry is refused, as with CSV overwrite —
  though protecting a *note* no longer needs a lock, since 0089's option does that by
  default.
- **A repeating event imports as one entry — its first occurrence.** A series exports as
  a single `VEVENT` with an `RRULE`, and expanding it was declined as more machinery than
  the feature needs. The parser flags `isRecurring` so the screen says "first only" out
  loud in the row rather than leaving the reader to wonder where the other 51 went.
- **Wall-clock time is taken at face value; only a `Z` value is converted.** A
  `TZID`-qualified `DTSTART` is the time the reader wrote on their calendar, and
  converting it into the server's zone is how a 6pm practice becomes a 22:00 entry. An
  explicitly-UTC value is the one case where the file says the reading is *not* local.
- **Four cards, not a stepper.** Adjusting a filter and immediately seeing what it caught
  is the loop the screen exists for, and a wizard that hides step 2 while showing step 4
  fights it. The event list is a `DataGrid` — its selection, search, filters and compact
  layout are why no new table component was written.
- **A refresh keeps what you wrote** (`migrations/0089`). *Keep my own notes and edits
  when refreshing an event*, ticked by default, means a re-import updates the calendar's
  fields (title, date, time, place) but leaves your half of the note, your pin, your map
  points, and any tag you added by hand — categories and tags **merge** with the presets
  rather than replacing them. `jrn_entries.external_content` remembers the DESCRIPTION the
  importer last wrote, so "yours" is what's left after subtracting it, rather than a
  marker line in your prose. Where that subtraction can't be trusted — an entry imported
  before 0089, or one whose calendar half you rewrote — the text is kept **verbatim** and
  only the calendar's other fields update. Untick it (CLI: `--replace`) for the old
  replace-the-whole-entry behaviour.

**Entries** is four tabs. **Unlocked Entries** comes first — the filter dropdown and the
entries it narrows, with a server-side `isLocked is false` condition (`withLockedCondition`,
its own AND group so an OR-joined filter can't leak a locked row); **Substantial Entries**
narrows the same screen to bodies over the Preferences "Substantial entry" word count
(`substantial_min_words`, default ten — shared with the home Random Journal card;
`body-length.ts`, which also excludes
encrypted entries — a sealed body can't be measured); **All Entries** is the same screen
with no narrowing, and sits last of the grids; **Log** lists every entry carrying the
`Log` category — logged activities rather than written entries, which is where calendar
imports land. **Unlocked Entries** is the tab the screen opens on (`defaultActiveKey`,
not tab order). A fifth, **Search Results**, appears only with `?search=`.

**All four are the same component**, `EntriesTab`, rendered four times with a
different `lockScope` / `bodyScope` / `logScope`. So they share one column set, one
grid `storageKey`, one Filtering card, one set of bulk actions (edit, overwrite,
lock, unlock, encrypt, merge, delete — delete moves rows to the **recycle bin**, 0079,
rather than destroying them) and one row click, which opens
`/modules/journal/entries/[id]`, the only place an entry can be edited.

Log was its own section at `/modules/journal/log` until the tabs arrived, and was
moved in whole as its own component. That left it with its own columns, its own
storage key, bulk actions missing Lock/Unlock/Encrypt and a read-only viewer modal
with no route to the editor — four grids that read as four screens over one table.
Folding it into `EntriesTab` is what fixed that. **Adding a tab means adding a scope,
not a second component.** Four choices worth knowing:

- **The split is decided on the server, not in the browser.** `withLogCondition` ANDs
  "carries / does not carry Log" onto the reader's filter as a **separate group**, and
  `findJournalEntriesAction` re-applies it on every re-query. A saved filter joining its
  own conditions with OR would otherwise swallow the test and leak logged activities
  onto Main.
- **`journal_section_log` kept its id.** The slot moved from the section panel to the
  tab label rather than being retired, because the id is persisted in
  `ico_slot_overrides` — see *Ids are permanent* in `coding-guide.md`.

- **`Log` is a seeded category, not a column or a new kind of record.** An activity log
  *is* a journal entry with most fields blank — a date, a title, a time, a place, and an
  optional note are all fields `jrn_entries` already had (0027). A parallel table would
  have duplicated the entry shape and then needed its own viewer, calendar, filters and
  recycle bin, plus a merge step for "what happened on this date".
- **The category is excluded from Today in History and nowhere else.** An imported
  calendar can hold hundreds of routine events on one date, which would crowd out the
  written entries that card exists to resurface. `listTodayInHistory` filters it in the
  use-case (a one-line `.filter()`, since entries already carry their categories), so
  Entries, Calendar and search still show log entries — they are visible and filterable,
  not hidden.

**Encrypted entries** (migration 0131) seal one entry's **title and content** behind a
password that entry owns alone. The same password may be reused across entries, but there
is no vault and no master key — each entry opens only with its own.

There are **two ways in**, and they differ in whether plaintext ever touches the disk:

- **New Entry → "Save entry encrypted"** creates the entry already sealed, in one write.
  Not save-then-encrypt: two calls would write the plaintext first, and a failure between
  them would leave an entry the writer believes is encrypted and isn't.
- **An existing entry → "Encrypt"** on its own page seals it in place, blanking the
  plaintext columns in the same write that stores the ciphertext.

Both open the same dialog (`EncryptionPrompt`), so the warning wording and the
confirm-password rule cannot drift between them.

- **Everything that is not the entry's text stays plaintext**: date, time, place, weather,
  categories, tags, locations and photos. That is what the Entries list, the Calendar and
  the filters are built from, so sealing them would cost the module most of its navigation
  for no gain — the words the reader wrote are the secret, not the fact that a Tuesday has
  an entry.
- **There is no recovery.** No admin override, no reset. `src/lib/journal/encryption.ts`
  stores nothing derived from the password except the ciphertext, and the AES-GCM
  authentication tag *is* the password check — so a forgotten password ends that entry.
  The encrypt prompt says this and asks for the password twice.
- **`is_locked` is unrelated and untouched.** It guards *editing* and has never encrypted
  anything. An entry can be locked, encrypted, both or neither.
- **Encrypted entries are excluded from four derived views** that would otherwise read a
  blanked column as real text: search, Top 10 Words, duplicate detection, and the
  importer's date+time+title match key (so a CSV or calendar re-import can never target
  one). Merging on the Same Date screen refuses them outright rather than skipping them —
  a merge deletes its sources, and silently dropping an entry nobody can read would
  destroy it.
- **The hint is stored in the clear**, which is what lets it be read before anything is
  decrypted. The form that collects it says so.

**Duplicate entries** is the third child of Data Management. It is the screen that finds
entries sharing a date and a title, and it was the **Correct** tab of CSV Import until it
got a name of its own — a tab inside an importer is not where a reader looks for the
duplicates already in their journal, and it was two levels from anywhere a duplicate is
made. The grouping rule is in `src/lib/journal/duplicates.ts` and is worth stating exactly:

- **Two entries match on date + trimmed, lowercased title.** Nothing else. Time is
  ignored on purpose — 09:00 and 21:00 on one day under one title is precisely what the
  screen exists to surface — which makes it *looser* than the importer's date + time +
  title key. Content, tags, categories and location are not compared at all.
- **Untitled and encrypted entries are skipped.** Both have a blank title column
  (migration 0131 for the encrypted ones), so three of either on one date would present
  as a duplicate set on the strength of having no readable title. That is noise, not a
  finding — and the opposite choice from Review Data below, for the reason given there.
- **It finds candidates and never decides.** The delete path takes the ticked ids without
  re-checking that they were duplicates at all, and it recycles rather than destroying.

It renders the same `JournalCorrectView` the Recycle Bin does, with `show="duplicates"`
instead of `show="recycled"` — one card each. The view keeps its `"both"` mode, which is
what the Correct tab passed; no call site uses it now, but the shared state machine below
is written for the two-card arrangement and unpicking that would buy nothing. Each mode
skips the other's read: the duplicates screen never lists the bin, so it doesn't query it,
and the bin never groups the journal.

**Review Data** is the fourth child of Data Management, and it answers a different
question from **Duplicate entries** above it. That one groups entries by **date + title**
and calls the result a duplicate; Review Data groups by **date alone** and calls the result
nothing — several entries on one day are perfectly normal, and the screen only lists them
so a reader can decide. Four choices worth knowing:

- **A small "L" badge marks a logged activity in the list.** `isLog` is resolved in the
  library and travels on the row, because the view only receives the trimmed
  `SameDateEntry` fields — `categories` is not among them, so a client-side `isLogEntry`
  call would have nothing to read. It uses the same predicate the `logOnly` option filters
  on, so the badge and the toggle can never disagree. The badge sits on the title rather
  than in a column of its own (a column for one character would cost width on every row to
  say nothing about most of them) and is kept out of the column's sort/search `value`,
  since it is a property of the row and not part of its name.
- **"Review only Log entries" narrows the population before grouping, not after.** The
  card's title-bar toggle re-reads the list with `findSameDateGroups`'s `logOnly`, which
  filters to Log entries *first* — so a date qualifies only when it holds **two or more
  logged activities**, and a single Log entry beside two written ones disappears rather
  than showing as "1 of 1". Filtering the rows client-side after the grouping would answer
  a different question ("dates with several entries, some of them logs") and would strand
  those one-member dates on screen. The flag therefore travels on every read *and* on
  every mutation's refresh — a delete made while the toggle is on must not silently come
  back under the wider lens. Log-ness is `isLogEntry` (the Log *category*, matched
  case-insensitively), deliberately the in-memory predicate rather than the exact-match
  SQL path: the screen already holds every entry in memory to group it, so `listLogEntries`
  would be a second read of the same rows.
- **Untitled entries are kept**, which is the opposite of `findDuplicateGroups`. The
  title-keyed grouping has to skip them, or a day with three untitled entries would
  present as a duplicate set on the strength of having no title at all. Grouping by date
  carries no such false signal, and an untitled entry on a crowded day is the single best
  merge candidate on the screen — dropping it would hide the reason to visit.
- **Merge writes before it deletes, never the other way round.** `mergeEntryDraft` builds
  a *proposal* — date and time from the earliest source, titles joined with `/`, each
  source's content under a `— HH:MM · Title` provenance line, categories and tags unioned
  — and the reader edits it in the ordinary `JournalEntryEditor` (`mode="new"`) before saving. Saving
  creates one new entry and leaves every source in place; **only then** does a second
  dialog ask *"would you like to delete the original n entries?"*, with **Keep them** as
  the non-destructive way out. So a merge abandoned, or a save that fails, cannot lose any
  writing — which a merge-and-delete in one step could. If the cleanup itself fails the
  message says the merge succeeded and only the delete didn't, because a bare error there
  would read as having lost the new entry too.
- **The cleanup offer names the entries the merge actually read**, not everything that was
  ticked. `buildJournalMergeDraftAction` skips an id that has since disappeared, so it
  returns `mergedIds` alongside `mergedCount` and the prompt scopes the delete to those —
  reusing the raw selection could bin an entry whose content never made it into the merged
  entry. The delete itself is the same `recycleJournalSameDateEntriesAction` the Delete
  button calls, so there is one delete path on this screen rather than a second, quieter
  kind that happens to be final.
- **Locations and weather are not carried into a merge.** Both belong to a specific moment
  in a specific entry, and an entry covering four moments of a day has no single one of
  either. The form lets the reader add them, resolved live, which is the same argument the
  prefill templates make for not storing them.
- **Reading and editing reuse the single-entry screen's own components.** The row
  click opens `JournalViewer` in a modal and its built-in `onEdit` swaps in
  `JournalEntryEditor` (`mode="edit"`) — the same pair `/entries/[id]` renders, so an entry is read
  and written identically from either route, and the locked-entry guard comes along
  for free (the button disables itself, because `updateEntry` would reject one). A
  saved edit re-reads both the entry *and* the grouping, since changing an entry's
  date moves it to another group or out of the list altogether.
- **Delete routes through the existing recycle bin** (migration 0079) rather than
  destroying rows, and there is deliberately **no second bin screen here**. The **Recycle
  Bin** section below owns that list; a second view of it could disagree with the first
  about what is in it, so this screen's confirmation dialog points the reader there.

**Recycle Bin** is the last child of Data Management, and it exists for one reason:
deleting an entry has always moved it somewhere, but the only way back in was CSV Import →
Correct — a path whose name promises nothing about deleted entries, two levels from where
the delete happened. The bin was reachable, not discoverable.

- **It renders the same `JournalCorrectView` Duplicate entries does**, with a `show` prop
  (`"both" | "duplicates" | "recycled"`) choosing which card. Not a second component: the two cards
  deliberately share one state machine, because a delete moves an entry from one to the
  other and every action replaces both lists wholesale. Splitting the recycle card out
  would have meant a second copy of all five action handlers, each of which would then
  have to be kept in step with the first.
- **There is one way in, not two.** The Correct tab kept a second copy of this card while
  it existed, so nobody who knew the old path lost it; the tab is gone now and the bin has
  a single entry point. The two screens still cannot drift, being the same component.
- **The standalone section skips the whole-journal read.** `findDuplicateGroups(listEntries(…))`
  is unbounded by design — it must see every entry to find a 2019 duplicate — but the
  Recycle Bin never renders that card, so the panel passes `[]` instead of paying for it.
  The bin alone is a cheap, bounded query.
- **It needed no migration and no new action.** The section list is TypeScript, not seeded
  rows, and `journal-correct-actions.ts` already had all five (recycle, restore, delete
  forever, empty, count). The one new registry entry is the nav row's icon slot,
  `journal_section_recycle_bin` — the card keeps its own `journal_card_recycled_entries`,
  which is a different place and so a different slot.

The whole thing added **no table and no column** — it is a new section over reads the
module already had, plus one pure library file (`src/lib/journal/same-date.ts`) and its
test.

This is also the module that made **Configuration a nav group**, and now **Data
Management** too. `SectionPanel` renders a node with children as an accordion heading and
drops it from the compact sheet, so a parent cannot also be a page — the long-standing
`/configuration` route therefore stayed put and became the group's first child, relabelled
*Preferences*, with *Templates* alongside it. Data Management followed the same shape when
Calendar Import arrived: the existing `/import` route **kept its slug and its
`journal_section_import` icon slot** (renaming either would orphan an uploaded icon) and
became the group's first child, relabelled *CSV Import*, with the group heading carrying
the wider name.

### Saved locations — an application-wide library, not a Journal one

The Journal used to carry its own saved-location library (a **Locations** group of three
sections over `src/lib/journal-locations`, migrations 0101/0105). **That is gone**:
migration 0140 created the application-wide replacement and 0141 dropped the journal's
five `jrn_location*` tables, the `saved_location_id` column, the CLI command and the
three sections. The journal's saved places were deleted, not migrated; the category and
tag lists (icons included) were copied across by 0140.

The library now lives in `src/lib/sys-locations` over five `sys_` tables, and is managed
under **Administration → Locations** (Location Manager, Location Meta Data —
`/admin/locations/{manager,metadata}`, admin-only; the former Location Map folded into the
Manager as a Map size control). It is `sys_` rather than
`jrn_` because the places belong to no module and are meant to be picked from several.
It is deliberately ignorant of any module's tables: no importer, no "which entries use
this?" list, and `usageCount` is a constant 0 until a module starts referencing places.

**An entry keeps a copy, and no link.** A `jrn_entry_locations` row holds `latitude`,
`longitude`, `location_name` and a nullable `street_address` (migration 0139) — the
entry's own record of where it was. Nothing points from an entry back to a library row,
so editing or deleting a saved place can never move or alter an entry.

Two flows connect the entry form to the library, both in the entry's location picker:

- **"+" on a pin** copies that pin (coordinates, name, street address) out into
  `sys_locations`. It does not deduplicate: coordinates alone cannot tell "the same place
  twice" from "two shops at one address", so the Location Manager's Merging & Dedup
  dialog is where that call is made.
- **Add from the location database** searches `sys_locations` by name, description or
  address, narrowed by category and tag chips, and copies the pick — coordinates, name
  and address — onto the entry.

**Location categories and tags are their own lists**, not the entry ones: an entry's say
what the *writing* is about, a location's say what the *place* is.

**Merging & Dedup** (`src/lib/sys-locations/dedup.ts`) finds near-duplicate places —
both signals must agree (same ~110m coordinate cell *and* a Sørensen–Dice bigram name
score at or above the threshold), grouping is transitive (union-find), and merge unions
the losers' category and tag links onto the survivor in one transaction.

Admin icon slots: `admin_section_locations` (heading), `admin_section_locations_manager`,
`..._map`, `..._metadata`. They are deliberately **not** the retired
`journal_section_location*` ids, so an icon uploaded for the old sections does not
reappear under the new screens.

Week start is **hardcoded to Sunday**, in one place: `startOfWeek` in
`calendar.ts`, which every grid builder goes through. Making it a journal preference
later means giving that function (and the builders that call it) a `weekStartsOn`
parameter and adding a `sys_module_settings` key — a contained change, but not a
free one, since `WEEKDAY_LABELS` would need rotating too.

**CSV Analysis** (`csv-analysis`) — import an arbitrary CSV, which creates a
per-entry table (`csv_<name>`, from `buildTableName`), then chart and analyse it.
Sections: Dashboard (the whole import/chart UI), **Import Files** (pooling several CSVs
into one dataset), **Compare** (per-source statistics), Custom Views (the view builder)
and Configuration (a placeholder until there is a setting worth persisting). Library:
`src/lib/csv-analytics`, `src/lib/csv-import`.

**Pooled imports** (migration 0104) are how several devices of *one kind* — every
humidity meter, say — become a single dataset. Drop N same-shaped CSVs at once; each
row is tagged with the file it came from (`_source_file`) plus up to three labels the
reader typed for that file ("Room" → "Bathroom"). **Compare** then groups by one of
those columns for combined and per-source statistics, ranked highest-first, with every
source overlaid on one chart. Driveable as `import-csv-files`
([src/cli/import-csv-files.ts](src/cli/import-csv-files.ts)) — `plan | create | append`
— and `csv-source-stats` ([src/cli/csv-source-stats.ts](src/cli/csv-source-stats.ts)).

**The Dashboard chart can split by source too.** A "Split by" picker appears on a
pooled dataset (and only there — a single-file entry has nothing to split by), turning
each distinct value of a source column into its own series: Bathroom and Basement as
two lines rather than one. It defaults to the first source column, because a pooled
dataset drawn *unsplit* is the actively misleading view — every device's readings
alternate along a single line, which reads as violent oscillation rather than several
steady rooms. The pivot is pure (`buildSplitChartData`,
[source-stats.ts](src/lib/csv-analytics/source-stats.ts)); rows sharing an x value
share a record, so two devices reporting the same timestamp align on the axis, and a
device missing that x leaves a gap rather than a zero. Two constraints fall out of it:
**scatter is withdrawn while splitting** (the pivot's x is the shared category the
sources align on, not the numeric axis scatter promises), and past twelve series the
screen says the legend has stopped being readable rather than refusing to draw it.
The choice is saved with a chart preset; an older preset has no `splitColumn` and
loads unsplit, which is what it drew.

**Chart functions** are reader-composed aggregates on the Dashboard chart: click **+
Add**, pick a function (average, minimum, maximum, sum, count, distinct), pick a column,
and optionally toggle **Chart it**. **Calculate** evaluates them and prints each figure
beside its row; the toggled ones are drawn as dashed reference lines across the plot.
Several can be defined at once and removed individually. They persist with a saved chart
as `chart_functions`. Four rules, in `src/lib/csv-analytics/aggregates.ts`:

- **The column picker is filtered by the function.** Average/min/max/sum need a numeric
  column; count and distinct do not — "how many different rooms reported" has to stay
  answerable. Switching to a numeric-only function while a text column is selected
  re-points the row at a column the new function can take, rather than leaving a pair
  that silently computes nothing.
- **Figures describe what is on screen.** They are computed over the rows the chart
  actually fetched, so "Rows to include" moves the number. The alternative — always the
  whole table — is stabler but can disagree with the chart the reader is looking at.
- **Splitting splits the aggregate too.** With "Split by" on, each function also yields
  one figure (and one reference line) per source, so Bathroom's average sits against
  Bathroom's line rather than a pooled benchmark that describes neither room.
- **A saved function whose column was dropped is skipped, not thrown** — the same
  read-time forgiveness a custom view gives, and for the same reason: these are saved
  with a preset and the dataset can change underneath them.

Five decisions worth knowing, because each was a trap:

- **Source columns are REAL columns on the entry's table**, and
  `source_columns_json` only records which ones they are. Custom views, charts, bulk
  edit and grid export all read the entry's columns, so the source works in all of them
  for free; a join table would have meant reworking `view-query.ts` and the read path.
  The cost is that a source column can be dropped — so `groupableSourceColumns` filters
  the recorded list against the real columns at read time, degrading to grouping by
  filename rather than throwing.
- **Headers must match exactly across the batch, and a mismatch is refused.** The
  reader has declared these files the same kind of data, so a differing header is a
  *wrong file*, not a schema to merge. Importing it as a column of NULLs would quietly
  corrupt every per-source statistic computed afterwards. The screen shows which file
  and which column.
- **A pooled table always uses the surrogate `_row_id` key**, and `appendPooledRows`
  uses a plain `INSERT` — deliberately unlike `appendRows`, which uses
  `INSERT OR IGNORE`. Several devices legitimately report the same timestamp, so OR
  IGNORE would silently skip one device's readings while reporting success.
- **Type inference samples 1000 rows, not 5.** `previewCsvFile` used to infer from the
  same five rows it *displays*, which is how a mostly-fractional humidity column gets
  suggested as `integer` off five whole numbers — after which every fractional value
  coerces to NULL on import. Pooling made this worse (one file decided the type for all
  of them), so both paths now sample far more than they show.
- **A naive timestamp is stored as written, not as an instant.** `coerceCellValue` used
  to do `new Date(x).toISOString()`, reading "2025-03-13 14:08:00" as *local* time and
  storing `18:08Z` — so a twice-daily sensor log lost the very time-of-day pattern it
  existed to record, by a shift that wasn't even constant across a DST boundary. A
  device export carries no timezone and none is knowable, so the wall-clock time is
  kept verbatim. Existing rows were **not** migrated; only new imports are correct.

A **custom view** (`csv_custom_views`, migration 0081) is a named saved query over
**one** dataset: the columns to show, criteria ANDed together, an ordered order-by
list, and a records-per-page. It can be disabled — which keeps it on the Custom Views
screen but drops it from the Dashboard dropdown — or deleted. Three things worth
knowing before changing it:

- **A view belongs to one dataset and cannot be moved.** Its criteria name that
  dataset's columns, and a column name only means something inside one schema. So
  the dataset is chosen *before* the builder opens, and `updateCsvCustomViewSchema`
  has no `entryId` at all.
- **The SQL is compiled in a pure function**, `compileViewQuery`
  ([src/lib/csv-analytics/view-query.ts](src/lib/csv-analytics/view-query.ts)) — the
  same injection-risk surface as `sql-builder.ts` and it follows the same rules:
  identifiers are validated against the entry's real column list *and* quoted,
  literals are always bound parameters. The repository only binds and pages.
- **Read time forgives what save time refuses.** An empty `selectedColumns` means
  "every column, whatever they are now", and a criterion naming a since-dropped
  column is skipped rather than throwing — a view must survive its dataset gaining
  or losing a column. The save path is strict instead (`findUnknownColumns`,
  `findIncompleteCriteria`), because that is where the user can still fix it.

Driveable from the terminal as `csv-views` ([src/cli/csv-views.ts](src/cli/csv-views.ts)):
`list | show | create | update | enable | disable | delete | read | operators`, where
`read` prints a page and is how the compiled SQL is exercised without a browser.

**Bulk edit** on the Dashboard's Data card: tick rows, then apply one value per column
to all of them (`bulkEditRows`, [csv-analytics.ts](src/lib/csv-analytics/csv-analytics.ts)).
Four things decided here, because each one is a trap:

- **Rows are addressed by SQLite `rowid`, not by position.** `readTableData` returns
  anonymous value arrays, so before this there was nothing to name a row with — and
  array position is not identity, since it changes with sort order and doesn't survive
  a re-read. The read now carries `rowIds` parallel to `rows`
  ([types.ts](src/lib/csv-analytics/types.ts)), *parallel* rather than prepended so
  every existing chart/export/cell lookup that indexes by column position is untouched.
  A rowid exists whichever shape `buildCreateTableSql` gave the table: with no
  `primaryKeyFields` the surrogate `_row_id INTEGER PRIMARY KEY AUTOINCREMENT` **is**
  the rowid, and a composite-PK table still has the implicit one. That's why this works
  without a migration.
- **Primary-key columns are refused, not just hidden.** A bulk edit writes the *same*
  value to every selected row, so setting a PK column collides the key the moment two
  rows are selected. `nonEditableColumns` states the rule in the lib and the dialog
  reads it to disable those fields — the UI is not the enforcement.
- **Values are coerced through `coerceCellValue`, the import path.** So a bulk edit can
  never write a value an import wouldn't, and an unparseable one becomes NULL exactly
  as it would on import. `null` or an empty string clears the column, which is what
  makes "ticked and left blank clears it" work without a special case.
- **An unknown column throws; a view's missing column doesn't.** The opposite of the
  read-time forgiveness above, and deliberately: a *view* was saved before the schema
  changed, so it tolerates a dropped column, but a bulk edit is composed against the
  schema as it is right now — an unknown name means the caller is confused, and writing
  the other columns anyway would half-apply the edit.

**Custom-view rows are read-only.** A view's compiled SELECT carries no rowid and can
project a subset of columns, so its rows aren't addressable; the panel says so and asks
you to clear the view to edit. Selection is also scoped to what the panel *fetched* —
the Data card's row limit (5000/10000/40000/ALL) bounds what "select all" can mean.

The selection is chunked at 400 rowids per `UPDATE` to stay under SQLite's 999
host-parameter ceiling, but every chunk runs in one transaction, so a chunked edit is
still all-or-nothing. Driveable as `csv-bulk-edit`
([src/cli/csv-bulk-edit.ts](src/cli/csv-bulk-edit.ts)): `columns | rows | apply`, where
`rows` prints each row with the rowid that `apply --rows` takes, and `--all` covers the
whole table.

**Expense** (`expense`) — credit-card transactions imported from CSV, categorised
by post-import rules, with a dashboard and charts. Library: `src/lib/expense`.

The **Analysis** section (`/modules/expense/analysis`, `?tab=` timeframe `1M`/`3M`/`6M`/
`12M`/`YTD`, `?anchor=` month) is a deterministic digest over the same rows: top categories
and merchants against their trailing 3- and 6-month averages, per-category trend slopes
(lifestyle creep), z-score spikes and large single charges, and recurring-charge detection
with price-increase flags, all mapped to ranked plain-English `Insight`s. Entry point
`analyzeExpenses` in `src/lib/expense/analysis.ts`; the steps are the `analysis-*.ts` files
beside it. No LLM, no cache table — one read of `exp_transactions` per page load, like
Charts. Also driveable as `expense-analysis` (CLI_registry.md). It opens on the **last
complete month**, because the current one is nearly always part-imported.

The **Transactions** section is one grid under a `ViewModeSwitch`: **All**, or grouped by
**Account**, **Billing cycle**, **Vendor** or **Category**. Every grouping expands to the
*same* grid — identical columns, row actions, selection, bulk edit and export — because it
is one table looked at differently, not five screens. The rollup itself is pure
(`src/lib/expense/grouping.ts`), so the view only presents it. Four choices worth knowing:

- **It is a control in the page body, not a nav tier.** `design.md` puts a control that acts
  on the current page in the page body, so Transactions stays one section rather than
  sprouting four.
- **One group open at a time.** Several expanded grids on one page each carry their own
  toolbar, paging and footer total, at which point nothing reads as a summary any more.
- **A billing cycle belongs to a card, so cycles nest inside accounts.** Two cards closing
  on different days have different Augusts; pooling "August" across cards would put one
  label on several date ranges. `statement_close_day` therefore lives on the account
  (`migrations/0070`) and the cycle is *derived* at read time — nothing about a period is
  stored, so correcting a close day re-groups the history, which is what you want.
- **The close day is on the statement, and clamps in short months.** A card closing on the
  28th bills 29 Jul – 28 Aug; the 31st becomes 28 Feb (29th in a leap year), as every issuer
  resolves it. A card still on `0` — never told a day — is flagged in Meta Data and grouped
  on the default (28) rather than collapsing into one pile. The arithmetic is
  `src/lib/expense/billing-cycle.ts`, which never constructs a `Date`: dates here are
  `YYYY-MM-DD` strings, and `new Date(...)` would reinterpret them in the runtime's
  timezone.

Cycles are measured by **posting date, falling back to transaction date** — a statement is
assembled from posting dates, but plenty of card exports omit the column.

**Classroom** (`classroom`) — students, classes, enrollment, daily
registers, and (not yet built) exams.

Renamed from **Attendance** in migration 0143, which folded Attendance into it as
one of two **section groups**; the other is Exam. The driver was data sharing: an
exam is graded against the same roster and classes attendance is taken for, so
`cls_students` / `cls_classes` / `cls_class_enrollments` belong to both. As two
sibling modules, Exam would have had to reach across a module boundary for its most
basic input.

Attendance is a group rather than a nested module because the nav tree has no level
between a module and a section — `TreeSection.group` is a flat string that `NavTree`
*renders* as a nested box. Household (Recipes + HSA Tracker) is the same shape, and
0143's log records the whole reasoning. The files are still named `attendance-*`
(views, actions, instructions) and the library module is still `src/lib/attendance`:
migration 0108 set that precedent by renaming Stocks & ETFs to Investments while
leaving its `stock-*` files alone, because renaming the module is not renaming its
code.

**Attendance** (the group) — students, classes, enrollment, and daily
registers with a printable report. A class may be registered several times a day;
each save is its own timestamped session. A teacher-editable catalog of **student
actions** (Late, Extra Credit, …) is recorded per student per session and printed
on the report — the actions carry their own small glyph set
(`ATTENDANCE_ACTION_ICONS`), deliberately outside the user-selectable icon sets;
`migrations/0051_create_attendance_student_actions.md` records why. Library:
`src/lib/attendance` — still under that name, since 0143 renamed the module and not
its code.

**Edit records** is where a day already taken gets corrected. Editing was almost
entirely already there: `saveAttendance` has updated a day's record in place
since migration 0092, and the register panel has always seeded itself from the
saved marks -- what was missing was a way to reach a date other than today,
since the home screen hardcodes `todayIsoLocal()`. So the section is a class
picker, a grid of that class's registers, and `RegisterPanel` exported from
[attendance-home-view.tsx](src/app/(protected)/modules/[slug]/attendance-home-view.tsx)
rather than a second copy of the tap list.

It only ever offers days that **already have a register** -- taking a new day
stays the home screen's job, and a `?date=` naming a day with none resolves to
no editor rather than seeding a blank one, so a stale URL can't create a
register as a side effect. Nothing opens for editing until a day is picked: the
list is the resting state, because landing straight in an editor would put a
saved register one keystroke from being rewritten. When the date on screen isn't
today the panel says so in brass -- a branch that existed but was unreachable
until this section, the home screen having only ever passed today.

**Deleting a register is the one thing in the module that destroys one**, and it
is deliberately not the same act as marking everybody absent: an absent register
says the class met and nobody came, a deleted one says it never met, and
`AttendanceDetailCell.status` keeps `undefined` and `absent` apart precisely so
the grid can draw that difference. `deleteAttendanceRecords` takes the entries
and the recorded actions with the record -- none of the three tables declares a
foreign key, so nothing cascades -- and tolerates an id that has already gone,
returning how many rows actually went. Batch selection is `DataGrid`'s
`enableSelection`, the same machinery the Rosters screen's bulk delete uses.

A class carries the **weekday it meets on** (`class_weekday`, 1 = Monday to
5 = Friday, `migrations/0080`), and the home screen opens on today's register
because of it. Precedence is most-specific-first: `?classId=` in the URL, then
today's weekday class, then the configured default class setting, then nothing.
The weekday deliberately does **not** reach the Report screen — which day *that*
opens on is the `reportDefaultsToToday` setting's business. Monday-to-Friday only,
so a weekend simply falls through to the default; a class predating the migration
(or one the CSV importer created, since a file says nothing about when a class
meets) stores `0`, is never any day's class, and shows as "—" until someone picks
a day. The rule itself is pure and lives in `src/lib/attendance/weekday.ts`.

**Music Library** (`music-library`) — catalogs audio files already on the NAS and
streams them to a browser over HTTP Range. **Read-only by construction**: the
`MusicFileStore` port has no write, move or delete method, so no code path can modify
the collection; album art is copied *into* SQLite rather than written back beside a
track. Lyrics are fetched on demand from LRCLIB (free, no API key) and cached — never
scraped from Google, and never written to a `.lrc` file; see
`migrations/0054_create_music_track_lyrics.md` for why. APE and WMA are catalogued but
not playable, because no browser decodes them. A scan is two-phase so the progress bar
can show a real percentage: a fast walk counts candidates, then a slower pass reads
tags.

The **Player** screen's panel has two tabs. **Lyrics** is the cached LRCLIB lookup above.
**Story** is the background to the song from songfacts.com, fetched when a track starts
playing (so it is already there when you switch tabs) and **deliberately not stored** --
there is no story table and no migration, because it is something to read once rather than
a record to keep. Songfacts has no API: the URL is *derived* from the artist and title
(`/facts/billy-joel/honesty`), and their `robots.txt` disallows `/search`, so a handful of
slug variants are tried and a miss offers the listener a search link rather than scraping a
path we have been asked to leave alone. The scrape lives in
`src/lib/music/songfacts-parse.ts`, apart from the client and tested against markup captured
from the real site -- when Songfacts restyles, that is the one file to fix.

The **Library** section is eight views over the one catalog — All Songs, Artists, Genres,
Playlists, Most Played, Years, Folders and Folder Hierarchy — with the active view in the
URL (`?view=`) so it is linkable. Six read data the scanner already stores; Playlists and
Most Played needed `migrations/0056`. Playlists are **shared, not per-user**, and a play is
counted when playback **starts**, so the count measures "opened" as much as "listened to" —
`migrations/0056` records that tradeoff and why it is reversible. Library: `src/lib/music`.

The **Magic Playlist** section builds a playlist from a *query* rather than by hand: pick
genres, artists and albums (OR within each field, AND across them) plus a target running
time, and the generator shuffles every matching track and fills toward that length. Its own
library module, `src/lib/music-magic` — a distinct domain (criteria and generation) that
depends on `src/lib/music` through that module's `index.ts`. `migrations/0057` records the
choices worth knowing: criteria stored as JSON because they are always read whole,
genres/artists as text but albums as ids (mirroring the catalog), tracks with no duration
tag excluded because they cannot be counted toward a target, and the generated set stored
so loading a saved list **replays** it while Regenerate is the explicit re-roll. Track order
gets one further pass that spaces the same artist apart -- a pure permutation, so it cannot
change the set or the running time.

The **Queue** section makes the play queue visible. The queue always existed -- clicking a
track in any list set it, which is how Next knew what to play -- but nothing rendered it and
it died with the page. `migrations/0059` gives it a table, so it survives a reload and can be
looked at: reorder it, shuffle what is still to come, take tracks out, jump to any row, and
pick a repeat mode (off / all / one). Three things worth knowing, all recorded in that
migration: entries are addressed by **entry id, not track id**, because the same track may be
queued twice; there is **one queue, shared** by everyone using the app, like the playlists;
and a shuffle leaves the playing track where it is and reorders only what follows. The rules
about what plays next live in `src/lib/music/queue.ts` as pure functions -- they were four
lines inside a React callback before, and they mishandled a duplicated track. The player bar
carries a queue button, and the Queue screen is a real route, so it is bookmarkable.

The Queue toolbar can also **save the queue as a playlist** -- either naming a new one or
appending to an existing one. Both, not just "create", because a playlist name is unique:
a create-only button would dead-end the moment you re-saved a list you were still
tweaking. It adds no logic of its own, calling the same two actions the library's
selection bar uses; the queue screen just picks the tracks differently (all of them, in
queue order).

**Configuration carries an opt-in "auto-retrieve lyrics from the web".** Off by default.
With it on, opening the player for a track with **no cached lyrics row at all** sends the
lrclib.net lookup by itself instead of waiting for the *Get lyrics* button.
`migrations/0054` had ruled fetch-on-play out, on the grounds that it makes an outbound
request per track played that the owner never asked for -- so this is a switch, and it is
narrow: any *stored* answer is left alone, including the retryable `not_found` and
`failed`. Auto-retrying those would mean a request on every play for exactly the tracks
that never resolve; they stay on the button, which already reads "Try again". `instrumental`
is never retried at all. So a track is asked about at most once, ever.

**Games** (`games`) — a small arcade with a shared high-score board. Sections:
**Arcade** (the list of games; Play opens the board full-bleed), **Scores**, and
**Configuration** (the catalogue read-only, plus Pictionary's word bank). Library:
`src/lib/games`. Five tables: `gam_scores` (`migrations/0074`, registered by `0075`),
`gam_pictionary_words` (`migrations/0164`), `gam_saved_runs` (`migrations/0171`: runs
in progress, one per player per game key, so a board can be resumed on any device —
Arrow Clearing through `arrow-save.ts` and `saved-runs.ts`, and the chess autosave) and
`gam_chess_saves` (`migrations/0173`: chess games kept under a name, many per player) and
`gam_chess_results` (`migrations/0175`: every finished chess game's result and level).
Fourteen games so far: **2048**,
**Arrow Clearing**, **Tetris**, **Sudoku**, **Blackjack**, **Minesweeper**,
**Mahjong Match**, **Mahjong**, **Bridge**, **Pac-Man**, **Pictionary**, **Word Wizard**,
**Battleship** and **Chess**.

**Chess** (`chess`) is the player against the computer, and the module's largest game by
some distance. The engine is **hand-written and takes no dependency**: `chess-board.ts`
(squares and FEN), `chess-moves.ts` (move generation and application), `game-chess.ts`
(the game — status, draws, undo, scoring), `chess-notation.ts` (SAN, coordinates, PGN),
`chess-bot.ts` (evaluation, search, the three levels) and `chess-save.ts` (saving and
loading). The board is [`ChessBoard`](./components.md#chessboard), the first reusable
component a game here has needed beyond `PlayingCard` and `MahjongTile`. Six choices
worth knowing:

- **No dependency, and the reason is the levels.** `chess.js` would be the app's first
  runtime game-rules dependency, and a Stockfish WASM build is GPL and far stronger than
  any of these three levels wants. More to the point, the point of three levels is to be
  beatable in three *different* ways, which a world-class engine throttled down is bad
  at: it plays strong moves and then one absurd one, where a human beginner plays
  plausible moves that do not look far enough ahead. So strength is built **up** from how
  far the search looks rather than cut down from perfect play. Same argument
  `src/lib/calculator` records for not taking `mathjs`.
- **Correctness is proved by perft**, not by hand-picked cases. `chess-moves.test.ts`
  counts the legal positions at a given depth from the six standard test positions and
  compares them with the published numbers. That is what catches castling through an
  attacked square, the en-passant capture that exposes a rank, and the pinned piece whose
  capture is not legal — none of which anybody reliably remembers to write a case for. A
  perft count is all-or-nothing, and the depth it first disagrees at says where to look.
  `npm run cli -- chess --perft 4` runs the same function against a real board.
- **Three knobs per level, not just depth.** `CHESS_LEVEL_SETUP` carries a search depth,
  a time budget, whether **quiescence** is on, a blunder chance and a noise amount.
  Quiescence — searching captures past the depth limit until the position is quiet — is
  the single biggest difference between Beginner and Intermediate: without it a search
  that ends on "I take your pawn" never sees the queen that recaptures, so it hangs
  pieces on its last ply at any depth. Beginner has it **off** and also throws a move away
  outright 30% of the time, which is what makes it genuinely beatable by a new player.
- **The computer thinks in a Web Worker** (`chess-worker.ts`), because Advanced searches
  for up to 2.5 seconds and doing that on the main thread freezes the page — including
  the "Thinking…" line that would explain the freeze. The worker is a thin shim over
  `chooseChessMove` and holds no rules, and the view falls back to the same engine on the
  main thread if a worker cannot be created: a frozen second is bad, a board that never
  moves is worse. The search uses **iterative deepening**, so running out of budget
  discards only the unfinished depth and the move played is always one a complete search
  chose.
- **The Messages panel narrates the search, and only when asked.** A collapsible card in
  the side panel holds a **See machine log** switch (off by default). With it on, the
  engine reports each finished depth of its iterative-deepening search — the move it
  favours, **the line it expects** (the principal variation, in algebraic notation, so
  “Nf3 Nc6 Bb5” says *why* rather than just what), the score, how many positions it
  looked at, the elapsed time — plus plain-English
  notes for what makes a level weak (it rolled the dice; it does not check recaptures; it
  scored every move and added randomness) and a line for the move finally chosen, with a
  live "Thinking… 1.2s" under it. Hint and Offer draw narrate too. **With the switch off
  nothing is built:** `searchChessMove` takes an optional `onProgress` and
  `chooseChessMove`/`chessHint`/`shouldAcceptChessDraw` an optional `onEvent`, and a call
  without one does no SAN, no score text and no candidate list. The worker is told by a
  `log` flag on the request and posts progress messages while it searches, so the panel
  fills in live; on the main-thread fallback the same lines arrive in one burst at the end.
  The events (`ChessThinkingEvent`) carry display-ready text, so the view only lays them out.
- **The clock is optional, and the library never reads one.** Six controls (Untimed —
  the default — 1+0, 3+2, 5+0, 10+0, 15+10) are picked on the setup screen; `chess-clock.ts`
  holds the rules and takes **elapsed milliseconds as an argument**, so the whole module
  is pure and the view is the only thing measuring real time. A stored `startedAt` would
  have been wrong the moment a save sat on disk overnight, which is the bug that shape
  makes impossible. Time is charged when a move lands, not per tick, so a throttled tab
  can make the display stutter but cannot change the result. Four rules worth knowing: an
  increment is only paid to a move that **arrived in time**, so it can never rescue a
  fallen flag; a flag is a **draw, not a loss**, when the opponent could not have mated
  (`canChessColorMate`); the computer rations its budget (`chessSearchBudgetMs` — roughly
  a thirtieth of its clock) so Advanced does not flag itself in a one-minute game; and
  **Undo is refused on the clock**, because a takeback cannot honestly restore time
  already spent. The clock is stored in the save outright — it is the one thing the moves
  cannot rebuild — as an **optional** field, so every save written before clocks existed
  still loads, as the untimed game it was. The CLI refuses timed games in both directions:
  a command that exits between moves has nothing watching the clock.
- **Two learning aids, both off by default** (Board help card): **Show valid moves**
  outlines every piece of yours that can move and tints the squares you could move one
  to, and **Show sphere of influence** marks every square with who attacks or defends
  it — green yours, red the computer's, both when contested. The second is the one worth
  understanding: it counts **control, not "can move to"**, so a square your own piece
  stands on is marked as yours because you are defending it, which is exactly what a
  beginner is missing when a knight they placed simply gets taken. Both read the player's
  side only, both come from functions already used by the rules (`generateLegalMoves`,
  `isSquareAttacked`) so the aid and the rules cannot disagree, and both are computed
  only while switched on. The moves aid draws nothing during the computer's turn, which
  would otherwise be showing its options while it thinks. The choices live in
  `localStorage`, per device: a beginner learning on the tablet should not have hints
  follow them to the desktop.
- **Post-game analysis scores every position once, not twice.** *Analyse game* appears
  only on a finished game and produces an evaluation graph, a move list tagged Best /
  Good / Inaccuracy / Mistake / Blunder, per-side counts, an average centipawn loss, and
  a board you can click any move into to see what was played against what the engine
  preferred. The obvious implementation — score the position before a move, then score
  it again after — does double the work, because **the second score is the first score
  of the next position**: so the run walks the game once and derives each move's loss
  from the pair either side of it, 81 searches for an 80-move game rather than 160.
  Four more choices worth knowing: the reader picks **Fast, Normal or Careful** per run
  (roughly 8, 20 or 50 seconds for a 40-move game) because the accuracy-for-waiting
  trade is theirs to make, and the screen names the speed that produced a verdict rather
  than presenting it as fact; evaluations are **clamped to ±20 pawns**, or one forced
  mate would flatten the graph and report a two-million-centipawn loss; a **terminal
  position is decided outright** rather than searched, since with no legal moves the
  search falls back to counting material and would score a checkmate as comfortable and
  the mating move as a blunder; and **cancelling means terminating the worker**, which
  is why analysis gets its own short-lived instance instead of sharing the one that
  answers moves — a worker cannot be interrupted mid-search. Nothing is stored: a report
  is recomputed on demand, because a stored one goes stale the moment the engine changes.
- **Help is counted, and it costs.** Hint searches at **Advanced strength whatever
  level you are playing**, and Undo is unlimited — both were free, which made a 300-point
  Advanced win something the engine could have played on your behalf with every mistake
  taken back. Each hint and each takeback now costs a quarter of the level base
  (`CHESS_ASSIST_PENALTY_FRACTION`), charged **after** the length floor so four uses
  cancel a win outright: that floor exists for a long hard game, not to guarantee a
  payout to an assisted one. The counts live on the game and in the save, so closing and
  reloading cannot wash them off, and they are optional in the save format so older rows
  still load. Counted rather than forbidden, because Hint and Undo are how somebody
  learns — a game played with help is still worth finishing, just not worth the same.
- **The search, and what makes it quick enough to be worth a few seconds.** The engine
  is alpha-beta with iterative deepening, and four things on top of it, all in
  `chess-bot.ts`: a **transposition table** keyed by Zobrist hash (`chess-zobrist.ts`),
  so a position reached by two move orders is searched once; **killer moves and a
  history table**, so a move that refuted one line is tried first in its siblings;
  **null-move pruning**, skipped while in check and in pawns-only positions where
  zugzwang makes its premise false; and **repetition awareness**, so the computer stops
  walking into a threefold draw from a winning position. The table stores *what a score
  means* (`exact`, `lower`, `upper`), because alpha-beta does not always return a
  position's true value and reusing a bound as exact is how a table makes an engine play
  nonsense. Quiescence now **searches every move while in check** rather than standing
  pat, which it could not legally do.
- **Legality is decided by a pin table, not by copying the board sixty times a node.**
  The generator used to test every pseudo-legal move by copying all 64 squares and
  asking whether the king was left attacked, which was the most expensive thing the
  search did. A piece can only expose its king by stepping off a line between the two,
  so those lines are found **once** per position: an unpinned piece is legal with no
  test, a pinned one may still move along its pin, and only king moves, en-passant
  captures and moves played while in check take the full test. Each of those three can
  expose a king in a way no pin table describes — a king walks into attacks rather than
  off a line, and en passant removes two pieces from one rank at once, which is the case
  every generator gets wrong. **Perft is what makes this safe to do**: it is exactly the
  kind of change that looks right and quietly produces illegal moves.
- **Measured: Advanced now reaches depth 6 from the opening — its configured maximum —
  and depth 4 in a crowded middlegame inside 2.5 seconds, at roughly 32,000 positions a
  second.** That is about 2.2× the node rate before the pin table, and a full ply deeper
  in both positions. Full make/unmake would go further and is still **not** done; the
  remaining cost is that every node still builds a new position object.
- **The evaluation is its own file** (`chess-evaluate.ts`), because deciding what a
  position is worth and deciding what to play are different jobs. Beyond material and
  piece-square tables it understands king safety (the pawn shield and the file the king
  stands on), doubled, isolated and passed pawns, the bishop pair, rooks on open and
  half-open files, mobility, and — in the endgame — **driving a lone king to the edge**,
  without which king and queen against a bare king shuffles until the fifty-move rule
  ends it. One trap found by its own test and worth keeping in mind: the endgame is
  decided by the **queen-and-minors rule**, not a material threshold, because a lone
  queen outweighs a rook and a bishop, so a threshold left K+Q versus K classed as a
  middlegame and the mating drive never ran.
- **Advanced varies its openings without playing worse.** It adds no noise to its
  scores, so it used to play the identical game every time. For the first eight moves it
  now picks at random among the moves it rates **within a tenth of a pawn of its best** —
  moves it considers equal, so the choice costs nothing it can measure. A forced mate is
  never "equal" to anything.
- **The board is as big as the window allows, and can be turned round.** Chess is the
  one Arcade game opted into a wider container, because it draws a square board *and* a
  side panel — at the shared width the board came out around 450px on any monitor. It is
  also capped by `dvh`, so a short wide window does not push the controls off the
  bottom (`dvh` rather than `vh`: Safari's collapsing URL bar makes `vh` lie). **Flip**
  turns the board round; it follows your own colour until you ask otherwise.
- **A move can be dragged as well as tapped, and both go through one function** —
  so promotion, illegal targets and everything else behave identically whichever way
  the move was made. The piece **slides** to its square, which needs no overlay: the
  squares are a uniform grid, so the distance is two percentages handed to a CSS
  keyframe, and it goes under reduced motion.
- **The game can be stepped back through while it is still being played.** The strip
  under the board walks the move list, and `chessPositionAtPly` replays from the start
  to produce each position rather than keeping a stack of them — a second
  representation of the game is a second thing that can disagree with the move list.
  While reviewing, **every other mark stands down**: no selection, no legal-move dots,
  no check glow, no learning aids, and the board is disabled. They all describe a
  position that is not the one on screen. Making a move returns to the live board.
- **Level, colour, time control, sound, the machine log and both learning aids are
  remembered per device**, in one `localStorage` key written from the handler that
  changed them. One key rather than six, because they are read and written together; and
  written from the handler rather than an effect, which would also fire on the restore
  and write back what it had just read.
- **A screen reader is told what the computer played.** The board is sixty-four buttons,
  so there is otherwise no way to notice that one of them changed. The live region is
  off-screen rather than hidden, because `display: none` takes it out of the
  accessibility tree and it then announces nothing at all.
- **A record is not a score, and `gam_scores` could not hold one.** A chess loss
  scores 0, a draw scores 0, and a win scores 0 once enough hints have been charged
  against it — so the scoreboard cannot tell the three apart, and the level is not on it
  at all (every level posts under the one `chess` key, deliberately: three keys would
  mean three Arcade cards and three scoreboards, the shape Arrow Clearing withdrew in
  0077). `gam_chess_results` records the **result** instead, per level, and the setup
  screen shows "12–3–1" beside each level so the choice is made knowing how it has
  actually gone. Nothing is backfilled and the screen says so. A `level` column on
  `gam_scores` was rejected: that table is shared by fourteen games and it would be null
  for thirteen of them.
- **A position or a game can be pasted in, and SAN is resolved rather than parsed.**
  *Set up a position* takes either a FEN or a PGN in one field — `looksLikeChessPgn`
  tells them apart, because making somebody classify their own clipboard is a question
  with an obvious answer. The PGN reader strips comments, nested variations, annotation
  glyphs and the result token, then matches each move token against **the SAN the engine
  itself would write** for every legal move in that position. That reuses `moveToSan`
  rather than writing a grammar for algebraic notation, and it makes a class of parser
  bug impossible: a token either names a legal move or it does not. Check marks and
  `0-0` versus `O-O` are normalised away, because real exporters disagree about both.
  Four practice positions ship in code, for the reason the game catalogue is code.
- **Two save stores, and they answer different questions.** The **autosave** is one row
  in `gam_saved_runs` under the `chess` key — "put me back where I was", written after
  every move, disposable, and deleted when it cannot be restored (Arrow Clearing's rule).
  **Named saves** are `gam_chess_saves` — "keep this game", up to twenty per player, and a
  damaged one is reported as unreadable and **never** deleted, because a game somebody
  named and kept is not disposable. Both store the same `ChessSave` through one
  build/restore pair. Migration 0173 records why neither table could carry both.
- **A save is the moves, not the board.** Loading replays them through the rules, which
  rebuilds the move list, the repetition keys and the status without storing any of them,
  and refuses a save whose moves are not all legal — so an edited row cannot put an
  impossible position on screen. A FEN of the current position alone would also have cost
  undo, the move list, threefold repetition and PGN export on a loaded game.

Scoring follows Battleship's shape: one card, one scoreboard, a level multiplier. A win
is `(100 × 1/2/3) − full moves`, floored at 40% of the level's base so a long grind still
pays; a loss or a draw is 0, the rule Bridge and Mahjong apply. Reachable from the CLI as
`npm run cli -- chess` — `--new`, `--move`, `--reply`, `--undo`, `--list`, `--pgn`,
plus `--best` and `--perft`, which touch no storage.

**Battleship** (`battleship`) is the player against the computer. Rules in
`game-battleship.ts` (placement validation, Randomize Fleet, a placement → battle →
game-over phase machine, turn order, refused repeat shots, MISS / HIT / SUNK, the win on
the 17th hit), the computer in `battleship-bot.ts`. Three choices worth knowing:
- **The computer aims from the masked board.** `takeComputerTurn` passes `maskBoard` of
  the player's waters to `chooseShot` and never the ship list, so no level can cheat by
  construction. Easy is random; Normal hunts a checkerboard spaced by the smallest ship
  afloat and follows a line of hits; Hard counts how many legal placements of the
  remaining ships cover each square.
- **It started as a multiplayer brief and was cut to single-player before any code.**
  The brief wanted rooms over a custom Socket.IO server, which would have meant a second
  process beside Next's standalone `server.js` on the NAS. Against the computer the
  state is client-side like every other game; the view still renders from
  `playerView`, which masks the computer's unhit ships, so moving the state server-side
  later would not change the screen.
- **One card, one scoreboard, a level multiplier.** A win is `(117 − shots) × 1/2/3`
  for Easy/Normal/Hard; a loss is 0. `moves` on the score row is shots fired.

**Word Wizard** (`word-wizard`) is the crossword tile game, and an original design in that
genre rather than a copy of any one: its own bonus-square layout, letter values and tile
counts, all in the Word Wizard section of `types.ts`. Rules in `game-word-wizard.ts`, the
bot in `word-wizard-bot.ts` (anchor squares, cross-checks and a prefix-tree walk, so every
play it finds is legal by construction), the dictionary in `word-wizard-lexicon.ts`. Three
choices worth knowing:
- **The word list is a static file, not a table or a bundle import.**
  `public/games/word-wizard-words.txt` is the public-domain ENABLE list cut to 2–15
  letters (168,551 words, 1.6 MB). The view fetches it once per page load, only when the
  game is opened; `parseLexicon` takes the text, so the library never does I/O and a test
  builds a lexicon from ten words. Words are checked on Play, so a bad word is refused
  before it scores and there is no challenge step.
- **Two modes, picked at the start.** Against the bot (Easy / Normal / Hard) posts the
  human's final total only when they win outright, 0 for a loss or a tie, which is the
  Bridge and Mahjong rule. Pass-and-play takes 2–4 typed names and posts nothing, for
  Pictionary's reason. Between turns it hides the board's pending tiles and the rack
  behind a hand-over screen.
- **No save/resume yet.** `gam_saved_runs` would carry it when it is wanted; a game in
  progress is lost on close, as every game but Arrow Clearing's is.

Five choices worth knowing, all recorded in `0074`'s log:

- **The catalogue of games is code, not a table.** There is deliberately no
  `gam_games`: a game is only playable if the view that draws it exists in the build,
  so a row could name a game this deployment cannot run, and an admin could "add" one
  by inserting a row and get a card that goes nowhere. `GAME_CATALOGUE` in
  `src/lib/games/catalogue.ts` is the registry, exactly as `HOME_WIDGET_IDS` (0067)
  and `src/lib/market-indexes` are. *What the app can do is code; what the user did is
  data.* Adding a game is therefore one catalogue entry plus one branch in
  `games-arcade-view.tsx` — no migration and no nav change.
- **`game_key` is not a foreign key**, for the same reason, and a score outlives its
  game being retired from the catalogue. `formatScore` and both views tolerate an
  unknown key rather than throwing; validation happens on the way *in*, via
  `recordScoreSchema`, which is what stops a crafted request writing scores for a game
  that does not exist.
- **Pac-Man is tile-stepped, not pixel-stepped.** The arcade moves sprites in
  fractions of a tile; `src/lib/games/game-pacman.ts` moves a whole tile per tick and
  the view adds a CSS transition so what the player sees still glides. That costs the
  sliding look and buys a state that is exactly comparable between ticks — which is
  what makes the four ghosts' targeting rules, the turn buffer and the collision test
  plain data a test can assert. It is also why collisions are checked *twice* per
  tick and why `collides` takes before-and-after positions: on a grid, two sprites
  moving head-on would otherwise swap tiles and both walk away. The maze itself is
  ASCII art in `types.ts` — the one representation that can be checked by eye — and
  `PACMAN_COLS`/`PACMAN_ROWS` are derived from it so the picture and the geometry
  cannot disagree. Its sound is synthesized through `useGameSounds` like every other
  game's: the arcade's actual waka and death spiral are recordings and are Namco's.
- **The bazooka is a rule, not a decoration.** Pac-Man here has a pickup the arcade
  never had: it spawns in the maze, arms one shot, and destroys one ghost for a flat
  300. Three decisions keep it from unbalancing the game. It sends the ghost to the
  existing `eaten` mode rather than a new "destroyed" one, so it reuses a respawn path
  that is already correct. It pays a **flat** rate and never touches
  `ghostsEatenThisPower`, so a shot cannot inflate the next ghost chomped on a power
  pellet — the 200/400/800/1600 ladder stays the reward for the riskier chase, which
  also makes shooting a *frightened* ghost the poorer play. And ammunition **caps at
  one**, with the cap in `collectBazooka` alone, so the pickup is a decision about when
  to use it rather than a stockpile. The shell resolves tile by tile in
  `stepProjectile` despite moving four tiles a tick: jumping the whole distance and
  then testing would fly straight through anything in between, and the faster it got
  the more it would miss.
- **`user_id` carries no `REFERENCES sys_users` clause either** — and this one was a
  bug before it was a decision. It shipped with a real FK, and because
  `better-sqlite3` enables `PRAGMA foreign_keys` on every connection, deleting a user
  who had ever finished a game failed outright, breaking Admin → User Management. No
  other table in the project declares an FK to `sys_users`;
  `SqliteUserRepository.deleteUser` clears what it owns by hand and says so
  ("No FK to cascade (project convention)"). Every read LEFT JOINs instead, so an
  orphaned score renders as "Unknown player" rather than emptying the board.
- **Pictionary is the one pass-and-play game, and the one that saves nothing.** Every
  other game here is one player against a board or against bots, and writes a score row
  for the signed-in user. Pictionary is several people round one device playing under
  **typed names** — a visiting cousin, a grandparent, whoever is in the room — because
  requiring an account each was the wrong shape for a party game. That choice decides the
  rest: `gam_scores` identifies a player by `user_id` and reads the name from `sys_users`,
  so there is nowhere for "Grandma" to live, and adding a `player_name` column would make
  every other game's reads learn about a column only this one uses. So **a session's
  scores live as long as its summary screen** and the module has no `saveSessionAction`.
  It keeps a catalogue entry because that is what draws the Arcade card; its `key` is
  consequently not load-bearing the way every other key is (nothing in `gam_scores`
  references it) but must still stay put, since `gameSlotId` derives the permanent icon
  slot id from it. There is no `scoreGame` either — `scoreFor` answers per name, and
  `standings` is what the summary reads. The drawing is never state and never stored:
  strokes live on the canvas and are cleared between turns.
- **Pictionary's words are the module's first content table**, and the exception that
  proves the catalogue rule rather than breaking it. A game key is *executable* — the
  catalogue promises code exists to draw it. A word is *content* — the app needs no new
  code to show a new noun, so a word nobody foresaw is not a broken anything. The built-in
  bank stays in code (`pictionary-words.ts`); what a household types into Games →
  Configuration goes in `gam_pictionary_words`. `listPlayableWords` joins the two into one
  flat list, deliberately, so no rule can treat an imported prompt differently from a
  shipped one. Migration `0164`'s log has the full reasoning, including why this is not a
  `sys_module_settings` JSON blob.
- **The board is shared, not per-user.** It answers "who is best at this", so no read
  filters by the viewer. Same call as `inv_ticker_favorites` (0058).
- **A score is only saved when a game ends**, and the board is never sent to the
  server or re-simulated there. A determined player can post any number they like,
  which is accepted deliberately for a single-household arcade; `games-actions.ts`
  records what verifying it would cost. `played_at` *is* server-stamped, since a
  client-supplied timestamp would win every tie-break in the `score DESC,
  played_at ASC` ordering.

The 2048 rules live in `src/lib/games/game-2048.ts` as pure functions over a flat
16-cell board, with the RNG injected — which is what makes the merge rules testable
at all, since a real `Math.random` would mean asserting on wherever the new tile
landed. Nothing about the game is decided in the view. Two rules the tests pin down
because they decide most games: a gap between equal tiles does not prevent a merge,
and a tile merges at most once per move (a row of four 2s is two 4s, never an 8).
`canMove` answers "is there an empty cell?" first — defined purely as "does some
direction shift something", it reports game-over for an empty board, which is how a
fresh board could have been dead on arrival.

Tiles are coloured by **one theme token at increasing opacity** (`brass/10` through
`brass`), not a hardcoded ramp: there are 9 tokens and 11 tile values, and a literal
beige ramp would look wrong in the two light themes. The board is a square sized in
`min(28rem, 88vw)`, so it scales rather than reflowing, and it takes arrow keys, WASD
and touch swipes.

#### Arrow Clearing

A logic puzzle, following the mechanic of the mobile game *Arrows – Puzzle Escape*. Each
arrow is a **winding path** of up to twelve cells with a head at the leading end; tap it
and it snakes off the board along its own route — but only if the straight line from its
head to the edge is clear. A blocked tap costs a life. Five lives, then the run ends.
Rules in [game-arrows.ts](src/lib/games/game-arrows.ts), board in
[game-arrows-view.tsx](src/app/(protected)/modules/[slug]/game-arrows-view.tsx).

**Three tiers — Hard, Harder, Nightmare — behind one Arcade card,** picked inside the
game as Sudoku and Minesweeper do. All three are 50x50 under identical rules; the ladder
is entirely the *shape* of the pieces, set by `lengthWeights` and `straightBias` in
`ARROW_DIFFICULTY_SETUP`.

Decisions worth keeping:

- **Levels are generated in reverse, which is what guarantees they are solvable.**
  Arrows are "shot in" from outside: each is placed only where its own exit is clear *at
  the moment it is placed*. Since clearing an arrow only ever frees cells, an arrow whose
  exit was clear when placed still has a clear exit once everything placed after it has
  gone — so replaying the placements backwards always empties the board. Scattering
  arrows and then testing solvability would need a search per candidate and an unbounded
  retry loop; this construction cannot produce a bad board at all. The test asserts it
  over 180 random boards rather than trusting the argument.
- **Only the cells *ahead* of the head are checked — but they are checked against every
  arrow, including this one.** The geometry does the exclusion: a straight arrow's tail is
  entirely behind it, so it never appears in `pathAhead` and cannot report itself blocked.
  A **winding** arrow can, and must: a U-shaped piece whose head points back into its own
  tail can never leave the board, so tapping it is a bad move and costs a life.

  This was wrong in both directions at once, from one bad assumption — that "the tail
  follows exactly where the head has already been", which holds for a straight arrow and
  fails as soon as paths turn. `isBlocked` excluded the arrow from its own check, so a
  self-blocked piece cleared straight through its own tail; and `growPath` validated exits
  against only the cells already on the board, so it *created* such pieces —
  **265 across 10 boards, making every one of them unsolvable.** `growPath` now refuses
  any tail cell in the head's exit lane, and `occupancy` no longer takes a `skipId` at
  all. Three tests cover it: the U-shape rule, a winding arrow that bends away from its
  lane (which must stay clear), and a generator invariant asserting no placed arrow blocks
  itself.
- **Placements are scored, because taking the first legal spot produced easy boards.**
  This was measured, not guessed: with placements in shuffled order, a 9×9 came out with
  ~12 of 22 arrows already free on move one, and **421 of 448** such arrows across 40
  boards had their head sitting *on the board edge*, where `pathAhead` is empty and
  nothing can ever block them. A third of every board was clearable in any order.
  `findPlacement` now ranks candidates on `exit.length * 3 + cells.length` — depth
  dominant so heads are pushed inward, length secondary so paths stay long. Ranking on
  depth *alone* was also tried and was worse in a different way: it picks the deepest
  head regardless of what fits behind it, which on a filling board meant 40 single-cell
  arrows and no winding paths at all. Both terms are needed. Result: ~92% full, ~5 free
  at the start. A test guards the ratio.
- **Arrow lengths come from a weighted distribution, sampled once per placement.** A
  board wants a mix, and each tier's `lengthWeights` encodes a different one. Two ways this has been got wrong, both
  measured: asking `growPath` for the maximum every time produced a **barbell** (6.3
  single-cell and 4.6 max-length arrows a board, nothing between), because a walk either
  found room and ran to the cap or was boxed in at one cell. Then rolling the length
  *inside* the candidate loop was worse in a subtler way — `findPlacement` evaluates
  every free cell in every direction, so it rolled thousands of times and kept whichever
  candidate rolled longest. A weighted sample is only a sample if it is drawn **once per
  thing being decided**.
- **Depth and length are satisfied in priority order, not summed.** Scoring
  `depth * 3 + length` let the ranking re-pick the length. Scoring depth alone picked the
  deepest head regardless of what fitted behind it — the deepest spots on a filling board
  are cramped, so every arrow came out 1-2 cells and the board sat at 37% full. Now:
  collect all legal heads, keep those within `DEPTH_BAND` of the deepest, then take the
  first that can hold the rolled length (with the roomiest near-miss as fallback).
- **`arrows` is a ceiling the generator will not reach, and raising it does nothing.**
  Generation stops when no legal placement remains, and that saturation point is a
  property of the *board size*: at 18x18 a target of 120 and a target of 170 both settled
  at 84 arrows. To get more arrows, grow the board.
- **Solvable is not the same as winnable, and only the second matters to a player.** This
  shipped once as a 9x9 packed to 92% (~22 tangled pieces) against five lives. Every board
  was solvable by construction and a greedy solver cleared 200 of 200 — but a person ran
  out of lives with most of the board standing, and an end screen reading "15 arrows still
  on the board" is indistinguishable from a broken generator. A test now plays every board
  the careful way and requires it to come out empty, and the loss panel states outright
  that the board had a solution.

- **Harder tiers mean _longer and straighter_, not messier — which is backwards from the
  intuition and so is spelled out in a test.** A knot of short tangled arrows is fiddly
  rather than hard: each tap removes almost nothing, which is what made the original board
  unsatisfying to clear. A long arrow crosses more of the grid, so it stands in front of
  far more of its neighbours and the clearing *order* matters more — and clearing one
  sweeps a whole run off the board. Measured across the ladder: mean length
  **4.84 / 6.98 / 7.18** and turn density **73% / 47% / 40%**, with two-cell pieces
  falling from 88 a board to 4. The top two tiers are close in *length* on purpose — see
  the note on gaps below; what separates them is mostly how little Nightmare winds.
- **A finished board has gaps in it because the remaining cells are _walled in_, not
  because the generator stopped looking.** Every placement needs a clear straight exit
  lane at the moment it is made, so free cells get enclosed as the board fills. Measured
  on a finished 50x50 Nightmare board: **only 7 of 1166 free cells still had a clear line
  to any edge.** An arrow in one of the other 1159 could never leave, so placing one would
  break solvability outright. Boards therefore saturate around 70%, and that is a property
  of the rules, not a tuning failure. Two fixes that look obvious and are not — both
  measured, both rejected:
  - **Raising `arrows`.** Generation already stops well short of the target; going from
    900 to 2000 changed nothing at all.
  - **Searching past the depth band in `findPlacement`.** Made boards *worse* — 205
    arrows down to 151, with larger voids — because the wider pool returns short shallow
    near-misses that burn a placement a better spot could have used. There is a note at
    that code saying so.

  What actually shrinks the holes is **arrow length**: a maximal arrow walls off far more
  ground than it covers. Nightmare originally ramped its weights straight to the 12-cell
  cap and left 42 fully-empty 5x5 patches a board, with gaps up to 24 cells wide — visible
  enough to be reported from a screenshot. Peaking in the middle of the long range instead
  cut that to ~17 while *keeping* the arrows long (mean 7.21 against 7.89) and fitting more
  of them (244 against 221). A test pins the symptom rather than the tuning.
- **Turn _density_ is the metric, not "does the piece bend at all".** The obvious version
  cannot see `straightBias` working: it moved only 94% → 84% across the original ladder,
  because a 12-cell run that bends once still counts as bent. Density separates the tiers
  properly and is also what a player perceives.
- **`straightBias` falls back to a random neighbour rather than stopping.** A walk that
  could *only* go straight would halt at the first obstacle and come out short — the
  opposite of what the setting is for. It is also never 1.0, so pieces can still route
  around a blockage and reach their target length.
- **Each tier keeps its own `gameKey`, but only the entry tier is a catalogue entry.**
  A Nightmare clear is far more work than a Hard one, so ranking them together would be
  meaningless — three scoreboards. But three *cards* is the shape migration 0077 withdrew,
  so the tier keys deliberately have no catalogue row. That has two consequences, both of
  which bit during the build and are now covered by tests:
  - `isKnownGame` gates `recordScoreSchema`, so it must accept the tier keys or **every
    Harder and Nightmare score is silently refused** while the game looks fine. It
    enumerates the tiers rather than matching an `arrow-clearing-` prefix, which would let
    a crafted request open a leaderboard nobody can play.
  - The Scores table resolves a row through `scoreCardKey` / `scoreGameName` for its name
    and icon (icon slot ids are derived from the key), otherwise a Nightmare row renders as
    the bare string `arrow-clearing-nightmare`. The tier is appended to the name so the
    three leaderboards stay distinguishable.
- **Unlimited lives is a practice mode, and the "not scored" flag is sticky.** The five
  lives exist to stop a board being brute-forced by tapping everything, so a run played
  without them does not post a score. Turning the toggle back off part way through does
  **not** make the run scoreable again — otherwise it would just be a way to take the
  safety net through the hard part and hand in a clean score. Unscored rather than
  scored-and-flagged because `gam_scores` has no column for the distinction; marking it on
  the leaderboard would need a migration. Misses are still counted either way, so the end
  panel can still say how cleanly a practice board was played.
- **No single-cell arrows.** `MIN_ARROW_LENGTH` is 2 and every tier's `lengthWeights[1]`
  is 0, so
  every piece has a head *and* a tail. A one-cell arrow draws as a bare arrowhead with no
  line behind it, which reads as a stray mark rather than part of the maze. `growPath` can
  still return a 1-cell run when a spot is cramped; those are refused outright, even as the
  fallback, which is what ends the run of placements late in generation.
- **Generation is O(1) per candidate, via `OccupancyGrid`.** This is what makes a board
  this size possible at all. The naive version — a `Set` of `"row,col"` keys plus
  `pathAhead` per candidate — cost O(size^5) for a whole board: measured **16 seconds at
  50x50**, which would visibly freeze the tab on "New board". The observation that removes
  the inner walk: a head's straight run to the edge is clear exactly when no occupied cell
  lies beyond it in that direction, so tracking the min/max occupied column per row (and
  row per column) answers all four directions with a comparison. Those extremes only grow
  as cells fill, so maintaining them is O(1) per cell. **41ms at 50x50** — a ~390x
  speedup. Cells live in a flat `Uint8Array`, so there is no per-cell string allocation.
  `ATTEMPT_LIMIT` bounds the path-growing loop, which is the other quadratic term.

**Current shape** (50x50, target 1500): ~359 arrows over ~71% of the board, ~360 taps to
clear. Lengths per board run roughly 76 at length 2, 155 mid (3-5), 79 long (6-8) and 48
very long (9-12). Simulated, a careful player who only taps what is visibly free wins
5/5; a random guesser never does. Generation takes ~41ms.

Note that **board fill falls as the board grows** (~80% at 20x20, ~71% at 50x50): a larger
grid has proportionally more interior, and the depth band keeps heads away from the edges,
so the generator runs out of legal deep placements with more surface still open.

The board is **SVG**, not a grid of divs: a run of bordered divs cannot draw the corner
where a winding path turns, which `stroke-linejoin` gives for free. Arrows are drawn as
**thin lines** — `STROKE` is 15% of a cell, not the 52% it first shipped at. A thick bar
fills its cell so neighbouring pieces touch and the board reads as a mass of blocks
rather than a maze of routes; the arrowhead is an open chevron scaled to the *cell* (not
to the stroke, which made it vanish when the line was thinned), and an invisible stroke
five times the width carries the pointer events, since a 1.6-unit line is far below a
thumb-sized tap target. The clearing
animation **straightens the piece as it leaves**, tadpole-fashion: the head runs down its
exit lane and each tail cell follows the route the head took, so a U-shaped arrow is a
straight line by the time it slips off the edge. It is modelled as a fixed-length chain on
a track — the arrow's own cells with the exit lane appended in front — and advancing one
`progress` value slides every cell forward along it.

That runs on `requestAnimationFrame`, in `useClearingPoints`, and it has to: **CSS cannot
interpolate an SVG `points` attribute** from one geometry to another, so a stylesheet can
only ever slide the bent shape rigidly. Three earlier attempts, each wrong differently:
`stroke-dashoffset` *retracts* a line rather than moving it; a CSS `transition` had no
committed starting value (the element mounts already cleared) so the piece simply
vanished; and a CSS keyframe transform moved the whole rigid shape sideways, which reads
as furniture being dragged rather than an arrow escaping. `CLEAR_MS` is 700ms — across
fifty cells, 420 outran the eye. Reduced motion is handled in the loop rather than in a
media query, since the motion is no longer CSS to attach one to.

A **Show grid lines** checkbox toggles the cell lattice, off by default — 98 hairlines at
50x50 read as a grey wash behind the arrows, but the lattice genuinely helps when checking
whether a head and a blocker share a row, so it is the player's call rather than a
decision made for them. It is a deliberate one-off native `<input type="checkbox">`:
`components.md` has no checkbox yet, and one control in one game is not the place to
define the app's.

**Zoom is the `viewBox`, not a CSS transform.** A 50x50 board puts a cell at about 12
screen pixels — readable, but small to hit — so + / − / Fit step through fixed levels
(1x to 6x, giving 12px to 72px cells) and dragging pans when zoomed in. Narrowing the
viewBox shows a smaller slice of the same coordinate space, so the arrows, the hit areas
and the clearing animation need to know nothing about it; a CSS transform on a wrapper
would have scaled the stroke widths and tap targets along with everything else. Zooming
keeps the centre of the view fixed rather than the origin, or pressing + would throw away
whatever you were trying to look at. Stroke widths are divided by the zoom so their
apparent weight holds steady. Fit-to-board stays the default: the overview is what makes
the puzzle solvable.

**A drag must never read as a tap.** `DRAG_SLOP` (6px) separates them — past that the
gesture pans and the arrow under the finger is left alone, so dragging across the board
does not clear everything it passes over. Two subtleties: the travel record is reset on
*pointerdown*, not pointerup, because a click fires after pointerup and clearing it there
would erase the flag microseconds before the click handler reads it; and the check lives
in a plain function called from `onClick` at the call site rather than inside
`onArrowClick`. That second point is a lint constraint worth knowing —
`react-hooks/immutability` forbids modifying a ref that has been captured by a hook's
dependency closure, so a ref written by raw pointer handlers has to stay out of every
`useCallback`.

**Any stroke on this board is measured in board units, not pixels**, and that has bitten
twice. The viewBox is `size * CELL` units (500 at 50x50) scaled into roughly 600 CSS
pixels, so one unit is about 1.2px: the grid shipped at `strokeWidth={0.12}`, which lands
near 0.14px and the browser renders as *nothing at all* — the toggle appeared to be
broken. The arrowhead had the same class of bug earlier, sized from the stroke width so
that thinning the line erased it. Sound is synthesized via Web Audio (no asset files), with the context
created on first gesture — a browser blocks an autoplayed one and warns on every load.

Scoring is 100 a cleared arrow less 15 a wasted tap, floored at a tenth of full marks so
a long fumbling run outranks a short one. A lost run still scores for what it cleared, so
the number means "how far you got".

#### Tetris

The classic well: pieces fall, full rows clear, and the run ends when the stack reaches
the spawn area. Rules in [game-tetris.ts](src/lib/games/game-tetris.ts), board in
[game-tetris-view.tsx](src/app/(protected)/modules/[slug]/game-tetris-view.tsx).

**The arcade's first real-time game**, and that is the only structurally new thing about
it: 2048 and Arrow Clearing both advance only when the player acts, so neither needed a
clock. Decisions worth keeping:

- **Gravity is a pure `tick(state, random)`; only the timer lives in the view.** The
  library owns the whole rule — including `dropIntervalMs(level)`, the difficulty curve —
  and the view owns nothing but a `setInterval` that calls it at that period. A
  `setInterval` is a browser concern and cannot live under `src/lib/`, but its *period*
  is a game rule and must not leak into a `.tsx`. This is what makes drop speed, lock
  delay and line clears testable without waiting on a real clock, and it is the same
  trade `game-2048.ts` makes by taking its RNG as an argument.
- **The interval re-subscribes on `level` only, deliberately.** Depending on the whole
  state would restart the timer on every keypress, which lets a player postpone gravity
  indefinitely by holding a key down — the piece would never fall. The `exhaustive-deps`
  disable at that effect says so.
- **Lock delay is a tick counter in state, not a timestamp.** A piece that locked the
  instant it landed would make it impossible to slide one under an overhang, which is a
  move the game is expected to allow. A counter rather than a wall-clock deadline is what
  lets a test assert the grace period by ticking `LOCK_DELAY_TICKS + 1` times.
- **Pieces are dealt a shuffled bag of all seven at a time**, not `random()` per piece.
  The obvious implementation can deal five S-pieces in a row and starve you of an I for
  thirty turns, both of which read as the game cheating rather than as bad luck. A bag
  bounds the worst-case gap between two I pieces at twelve, which is the guarantee
  players actually expect.
- **Rotation is arithmetic, not four transcribed tables.** Turning a point clockwise in a
  box of side *n* sends `(row, col)` to `(col, n - 1 - row)`; applying it `rotation`
  times is cheaper to verify than four hand-written copies of each shape and cannot drift
  out of sync the way four transcriptions can.
- **A rotation that collides is nudged, not refused.** Without wall kicks, rotating flush
  against a wall silently does nothing, which is the single most common way rotation
  feels broken. The kick table is collapsed to one list per piece class rather than the
  full per-rotation-pair SRS table: this arcade does not score T-spins, so the only thing
  the exact table buys is which of two equally valid kicks wins in a rare cramped spot.
  **O is returned untouched** — a square is the same square in every orientation, and
  running it through the kick table would let it shuffle sideways for free.
- **Hold is once per piece**, and that rule is load-bearing rather than traditional:
  without it, holding swaps the same two pieces forever and gravity never advances, so a
  player could park a game indefinitely.
- **Top-out is checked on spawn**, not by looking for blocks in the buffer rows. A piece
  may legitimately rest partly in the two hidden rows above the visible board without the
  game being over; what ends a run is the *next* piece having nowhere to go.
- **Pieces are one theme token at seven strengths**, not the traditional seven literal
  colours — the same call the 2048 tile ramp makes, and for the same reason: the theme
  provides one accent family, so a hardcoded cyan/yellow/purple palette would ignore the
  active theme and read wrong in the light ones. Distinguishing them matters less here
  anyway, since a tetromino is identified by its shape rather than by its fill.

**A line clear is animated, and the state carries what the animation needs.** Clearing
happens inside `lockPiece`, so a completed row is filled and gone in a single state
transition — there is no frame in which it exists to be drawn, which is exactly why the
first version read as "the row was never there". `clearLines` therefore reports *which*
rows went, and `lockPiece` hangs a `lastClear` on the state: the row indexes, the board
**with those rows still on it**, and an id. None of it is read by any rule; it exists so
the view can play the clear out. The pre-clear board has to be carried rather than
re-derived, because by the time the new state exists the rows are gone from `field`. The
id is the piece count at the lock, and it is load-bearing: two clears of the same rows
are otherwise identical values, so React would see no change and the animation would not
restart.

The effect itself is three layered pieces, because a clear is three coincident events —
the row completes, it is destroyed, and the stack falls in. Animating only the last is
what made it plain. So: the cells burst outward on a per-column delay struck from the
middle of the row, a bar of light sweeps the full width (the part that says a *line* went
rather than some blocks), and a four-row clear flashes the whole board edge, since the
reward for stacking deep has to be visible and not merely numerical. Keyframes live in
`globals.css` beside the Arrow Clearing ones, transform- and opacity-only so they stay
off the layout path, with a `prefers-reduced-motion` fallback that keeps a plain fade —
dropping the effect entirely would leave the board appearing to change on its own.

**Gravity is suspended for exactly `LINE_CLEAR_MS`.** Otherwise the next piece falls over
the top of the animation, and at a high level the effect never gets shown at all. That
makes 320ms a gameplay number as much as a cosmetic one; the CSS reads it through a
`--tetris-clear-ms` custom property set on the board, so the freeze and the keyframes
cannot drift apart.

The board is sized `min(18rem, 78vw, 26vh)` — the `vh` term halved from the usual budget
because the well is twice as tall as it is wide. Below 1024px the next/hold panel moves
above the board and a button pad appears under it (`max-lg:` only, so the desktop layout
provably cannot regress); the pad uses `onPointerDown` rather than `onClick`, since a
click fires on release and makes the controls feel a beat behind the board.

Scoring is the classic table — 100/300/500/800 for one to four rows, times the level the
rows were cleared *at* — plus 1 a row for a soft drop and 2 for a hard drop. The jump
from 500 to 800 is the one number that changes how the game is played: it is the whole
reason to stack deep rather than clear singles.

#### Sudoku

Three difficulties — Easy, Medium and Hard, at 44 / 34 / 26 clues — chosen with a button
that deals a new board immediately rather than arming a separate "New game". Rules in
[game-sudoku.ts](src/lib/games/game-sudoku.ts).

Decisions worth keeping:

- **A wrong digit is entered, not refused.** It shows red and counts as a mistake.
  Refusing it would turn the board into an oracle: you could find every answer by trying
  nine digits in a cell and watching which one takes.
- **`clues` is a target, not a guarantee.** The remover stops early on a stubborn grid
  rather than ever producing a puzzle with two solutions. Removal is not rotationally
  symmetric — difficulty over prettiness.
- **The solver picks the most-constrained cell**, not the next empty one. Same lesson as
  `OccupancyGrid` in `game-arrows.ts`, where a 50x50 board went from 16s to 41ms.
- **`solution` rides on the client state.** The board is never persisted mid-game, so
  there is nothing here a player with their own dev tools does not already have.
- Generation runs inline on the main thread — tens of milliseconds. A worker would be the
  answer if it ever grew.
- **The "Hint" card and the Hint *button* are different things, and only one is priced.**
  The card (a collapsed `CollapsibleCard` under the number pad) lists the digits that
  could still legally go in the selected cell — `candidatesFor`, computed from the board
  as it stands, which is exactly what a player pencils in by hand. It reveals no answer,
  so it costs no points and does not bump `hints`. The button fills in the solution's
  digit and charges `SUDOKU_HINT_PENALTY`. The card carries its own warning line
  ("you're defeating the purpose if you keep looking at this") because the honest brake
  on a free aid is saying what it does to the puzzle, not hiding it.
- **`candidatesFor` reads the board, never the solution.** A wrong digit in a peer
  therefore narrows the list wrongly — which is correct: the card describes the position
  the player has actually made, and an aid that silently corrected for their mistakes
  would be the oracle the whole design avoids.

#### Blackjack

A bankroll run rather than a single hand: 1000 chips, bets 25–250, a six-deck shoe
reshuffled between rounds. Rules in
[game-blackjack.ts](src/lib/games/game-blackjack.ts); the deck primitives are
game-agnostic in [playing-cards.ts](src/lib/games/playing-cards.ts).

Every rule choice has a reason, and they are the interesting part:

- **Max bet is a share of the *starting* bankroll**, so a run cannot be decided by one
  all-in hand and the ceiling does not creep upward as you win.
- **Six decks**, because single-deck counting is easy enough to change how the game is
  played.
- **Dealer stands on all 17s**, soft included — simpler, and fewer special cases.
- **Naturals pay 3:2, not 6:5.** The shorter price is a house-edge increase dressed as a
  rule, and there is no house here.
- **No insurance and no surrender.** A button for a bad bet is just a trap.
- **Bust is checked first in `resultFor`** — the one rule that must not be reordered.
- The stake leaves the bankroll at the deal, so `chips` always reads as chips in hand.
- Chips are reported as `scoreUnit: "points"` to avoid a third unit. The scoreboard will
  say "1,450 pts" for chips; that mismatch is confined to one column.
- **It is the only game that saves a row for a loss**, on the reasoning that the
  scoreboard's `played` count should reflect that somebody sat down.

#### Minesweeper

Beginner, Intermediate and Expert — 9x9/10, 16x16/40, 30x16/99. Rules in
[game-minesweeper.ts](src/lib/games/game-minesweeper.ts).

Decisions worth keeping:

- **Mines are laid on the first click**, not up front and relocated. The first click and
  its whole neighbourhood are guaranteed clear, and relocating a mine would change two
  neighbourhoods' adjacent counts anyway. A fresh board is therefore deterministic, so it
  can be built during render — unlike Sudoku and Blackjack, which must be seeded in a
  mount effect to avoid a hydration mismatch.
- **Chording does not check your flags first.** Clicking a satisfied number with a
  misplaced flag detonates. Refusing would make the chord an oracle for verifying flags.
- **Flood fill is an explicit stack, not recursion.** An expert blank region deep enough
  to blow the call stack would take the tab with it.
- **Neighbours are computed, not precomputed.** The hot path visits each cell once, so a
  480-entry table built per board would cost more than the arithmetic it saves — the
  opposite call to Sudoku's 81-cell `PEERS` table, and for a reason worth keeping
  straight.
- **The eight number colours are literal**, per design.md's *semantic red/green stays
  literal* exception: at expert density you read the board by colour long before you read
  the digits.
- Expert scrolls horizontally rather than shrinking cells below a 1.75rem touch floor.

#### Mahjong Match

The classic tile-matching solitaire: clear a 144-tile turtle by pairing free tiles. Easy
(a 72-tile two-layer garden), Classic and Hard (both the turtle, differing only in the
score they pay). Rules in
[game-mahjong-match.ts](src/lib/games/game-mahjong-match.ts); the tile set is
game-agnostic in [mahjong-tiles.ts](src/lib/games/mahjong-tiles.ts), the way
`playing-cards.ts` is for Blackjack, and is drawn by
[`MahjongTile`](components.md#mahjongtile).

Decisions worth keeping:

- **A tile is free only if nothing is on top of it *and* one long side is clear.** The
  side rule is the one that is easy to miss and the whole reason the game has depth — a
  tile with neighbours on both sides is pinned even under an open sky.
- **Six board figures**, not one: turtle, pyramid, cat, cross and butterfly (all 144
  tiles), plus the 72-tile beginner garden. The figure is picked **independently of
  difficulty** — every full figure is the same tile count, so the shape is what a board
  *looks like* and the difficulty is what a clear is *worth*. Folding them together would
  have meant either six difficulties or a shape nobody could choose.
- **Every figure is asserted structurally, not eyeballed.** The test checks all six for
  the tile count, no coincident positions, an even total, contiguous layers, and that no
  raised tile floats with nothing beneath it — then deals and plays each to a clear. Each
  of those checks caught a real fault while the figures were being drawn: a butterfly with
  two tiles floating over its wing notch, a turtle whose tail overlapped its shell, a cat
  16 tiles short. They are exactly the faults that are invisible in review and obvious the
  moment you look at the board.
- **Coordinates are in half-steps, not tiles**, so a layer can be offset half a tile from
  the one below. That is not cosmetic: with every layer on the same grid an upper tile
  sits exactly on one lower tile and buries it permanently, and the endgame can reach two
  tiles in a column where the buried one could only ever pair with the tile burying it.
  Offsetting means an upper tile straddles four below, so no tile is held by exactly one
  other.
- **The board is dealt backwards**, taking two positions that are free *at that moment*
  and giving them a matching pair. Replaying those assignments in reverse is a solution,
  so a board is always clearable, and matching pairs land on positions that open up
  together. This was briefly a plain random deal on the reasoning that unlimited shuffles
  make a dead board harmless — measured, a random turtle needed **~17 shuffles** to
  clear, which is a slot machine rather than a puzzle.
- **`faceSet` returns faces pair-adjacent and must not be shuffled afterwards.** The
  dealer takes two faces at a time and seats them on two mutually reachable positions. A
  final shuffle destroys that adjacency and the solvability guarantee evaporates
  silently — the board still looks fine, and measured, one pair in 36 still matched by
  luck. This shipped wrong for an afternoon; there is now a test asserting the adjacency.
- **Shuffles are unlimited, and priced rather than capped**, the same bargain Sudoku
  strikes with hints. A cap plus a random line of play could leave a board that genuinely
  cannot be finished, which is the one failure a puzzle must never have.
- **A dead board is not an ending.** There is no `stuck` outcome — no legal move is a
  prompt to shuffle, so the view highlights the Shuffle button rather than ending the run.
- **Undo is free**, since the clock already prices it and a run lost to a mis-tap on a
  crowded board is a frustration rather than a difficulty.
- **Bonus tiles are taken all-or-nothing.** There is one of each flower and season, so
  they pair across their *group* via `matches` rather than by face; a partial handful
  would strand one.
- **A hint gets its own visual treatment, not the selection ring.** Routing it through
  `selected` was the first attempt and it did not work at all: every *free* tile already
  carries a thin brass ring, so a hinted tile drawing a slightly thicker brass ring was
  invisible among forty of them. A hint now gets a brass wash over the whole face plus a
  pulsing glow — the loudest state a tile has, because it is answering "where do I even
  look" across 144 tiles.
- **A matched pair flies outward off the board**, one tile to each side, rather than
  fading in place. A fade says "these two are gone"; a paired flight says "these two went
  together", which is the fact the player wants confirmed. The view holds each cleared
  pair mounted for the flight's duration — a cleared tile is otherwise unmounted on the
  same frame it is matched, and an element that never renders cannot animate out.
- The board keeps its true geometry on a phone and **scales/pans** rather than relaying
  out — the geometry *is* the puzzle, so a per-breakpoint layout would change what the
  game is.

#### Bridge

One deal of contract bridge — a full auction, then thirteen tricks — against three
bots. The human sits seat 1 with seat 3 as partner. Rules in
[game-bridge.ts](src/lib/games/game-bridge.ts); the deck primitives are the same
game-agnostic ones Blackjack uses, in
[playing-cards.ts](src/lib/games/playing-cards.ts), and the table is drawn with the
existing [`PlayingCard`](components.md#playingcard) and
[`CardHand`](components.md#cardhand) components. **Nothing new was added to either** —
`layout="fan"` and `hideFrom` already covered a thirteen-card hand, which is the payoff
the deck/rules split in `playing-cards.ts` was written for.

Decisions worth keeping:

- **One hand, not a rubber.** A rubber carries part-scores and vulnerability between
  deals, which would need persistence — and an Arcade game is deliberately not persisted
  mid-play, so a reload would lose it anyway. One deal scored on its own is a complete
  unit of bridge and a complete Arcade run, the call Mahjong makes in scoring one hand.
- **Always not vulnerable**, for the same reason: vulnerability is a property of a
  rubber's running score. Fixing it means one bonus table instead of two and no invisible
  state changing what a contract is worth.
- **Seats are reused from Mahjong, partnerships are new.** `SEATS`/`Seat`/`HUMAN_SEAT`
  mean the same thing in both games, so a second four-seat model would be two names for
  one concept. What bridge adds is `PARTNER_OF` and `sideOf` — Mahjong has no partners.
  Sides are named by seat pair (`ns`/`ew`), *not* by Mahjong's `SEAT_WINDS`, so the two
  games' vocabularies stay independent.
- **`BRIDGE_DENOMINATIONS` is in bidding order, and that order *is* the ranking rule.**
  Clubs, diamonds, hearts, spades, then no-trumps. Deliberately not `SUITS` from
  `playing-cards.ts` plus a flag: that array is in *deck* order (spades first), which is
  the wrong order for bidding, and no-trumps is not a suit at all. Two different
  orderings of four suits is exactly what breaks silently, so it is stated once.
- **`rankOrder` puts the ace high.** `RANKS` lists the ace *first* because that is how a
  deck is built, so a plain index would make the ace the lowest card in every suit. This
  is precisely the "what is a card worth" opinion `playing-cards.ts` refuses to hold — an
  ace is 1 or 11 in Blackjack and top of the suit here.
- **Declarer is the first of the winning side to name the denomination, not the last to
  bid it.** The rule most often got wrong, and it decides who plays and who is dummy: if
  your partner opens 1♠ and you raise to 4♠, your partner declares and *you* are dummy.
  There is a test for it.
- **Three passes close the auction; four opening passes are a pass-out.** A pass-out is
  its own outcome rather than a draw — nobody bid and no cards were played, so calling it
  a draw would imply a contest that never happened. It scores nothing.
- **The outcome is from the human's point of view, not the declaring side's** — the same
  convention as `MahjongOutcome`. The human defends half the hands, and a scoreboard that
  only credited declaring would ignore half the game. Beating a contract you defended is
  a `won`, and `scoreGame` records the penalty the defenders extracted.
- **A defeated contract the human declared scores 0, never a negative.** The shared board
  ranks `score DESC` and cannot represent a debt.
- **Overtricks never turn a part-score into a game.** The game bonus is decided by the
  *contract* points alone, which is the rule that makes bidding game worth the risk — 2♠
  making four scores the part-score bonus even though it took ten tricks.
- **Doubled undertricks are a rising scale, not a multiple**: 100, then 200 for the
  second and third, then 300. That is why `undertrickPenalty` is a loop rather than an
  expression.
- **`isWaitingForHuman` is a function, not `turn === HUMAN_SEAT`.** Declarer plays
  dummy's cards, so when the human declares and it is dummy's turn the table is still
  waiting on the human. Getting this wrong deadlocks the hand — the bot timer no-ops
  because it is the human's side, and the human has no hand to click.
- **The bots are rule-based and deliberately not expert**: count points, open at the one
  level, 1NT on a balanced 15-17, raise partner with a fit, lead fourth-highest of the
  longest suit, play low under a partner who is winning, otherwise win as cheaply as
  possible. A bot that always found the winning line would make defending pointless.
  **A bot is only ever passed its own hand**, never the other seats' — that, not a
  sanitizer, is the fairness mechanism, exactly as `botDiscard` does in Mahjong.
- **`allCards` exists for the tests.** All fifty-two cards must be accounted for across
  the four hands, the trick in progress and the tricks won, at every point in a hand —
  the same conservation invariant as Mahjong's `allTiles`. It caught nothing while this
  was built, which is the point: a card duplicated or dropped in the play is invisible
  until a hand ends with the wrong trick count.
- **Three tests were wrong before the code was.** Two bot-bidding tests built hands that
  fell into a different branch than intended (a "one-suited" hand that was really a
  balanced 15, a "fit" hand one point below the raise threshold), and a trick test
  expected a bot to overtake *its own partner*. Each now asserts the real rule and the
  partner case has a test of its own. Worth knowing because all three looked like code
  bugs first.

#### Adding another game

A game is **code plus one catalogue entry** — no migration, no new table, no nav
change, and nothing to register in `sys_modules`. That is the whole point of the
catalogue decision above, and it is what makes this a four-step job rather than a
module-sized one. Work bottom-up, as always.

*One game has needed more than this.* Pictionary added a table (`gam_pictionary_words`,
`0164`) because it carries **content a household authors** — its word bank — which is a
different thing from the game itself. The rule still holds: the game is code, and the
catalogue entry is all the *game* needed. If a new game wants a table, check you are
storing content or a result and not a second catalogue; if it is a catalogue, it belongs
in code.

**1. The rules, as pure functions.** A new file in `src/lib/games/` — mirror
[game-2048.ts](src/lib/games/game-2048.ts). Nothing about the game may live in the
view: the board shape, every legal move, the score arithmetic and the
is-it-over test all belong here, because that is what makes them testable and what
lets a CLI print the same game. **Inject the randomness** (`random: Random`) rather
than calling `Math.random` inside — a real RNG means a test asserting on a board is
also asserting on wherever the new tile happened to land, which is why every
`game-2048.ts` function takes it as an argument.

**2. A colocated Vitest**, success *and* failure paths, as `CLAUDE.md` requires. Pin
down the rules a player would argue about, not just the happy path — for 2048 those
were "a gap does not prevent a merge" and "a tile merges at most once per move". Two
traps worth knowing, both of which the 2048 tests actually caught:

- **An "is it over?" predicate defined purely as "does any move change the board"
  reports true for an *empty* board**, because sliding nothing changes nothing. Check
  for a free cell first. This shipped as a real bug and the test is what found it.
- **Assert the board orientation explicitly.** Up/down/left/right are easy to get
  transposed, and a merge that works left will silently do the wrong thing upward.

**3. The catalogue entry** in [catalogue.ts](src/lib/games/catalogue.ts):

```ts
{
  key: "sudoku",          // stored in gam_scores.game_key -- PERMANENT once a score exists
  name: "Sudoku",
  description: "One line, shown on the Arcade card.",
  status: "available",    // or "coming-soon" to list it before it is playable
  scoreUnit: "seconds",   // "points" | "seconds" -- how formatScore labels it
}
```

Two fields carry real weight. **`key` is permanent** — it is written into every score
row, and renaming it orphans them exactly the way renaming an icon slot id orphans an
upload. **`scoreUnit`** is what lets the shared scoreboard label a column without
knowing what the game is; if a new game scores in something that is neither points nor
seconds, widen the union in [types.ts](src/lib/games/types.ts) and the branch in
`formatScore` together.

`status: "coming-soon"` is a legitimate half-step: the card renders with a *Soon* badge
and no Play button, so a game can be announced before step 4 exists.

**4. The view, and one branch.** A `game-<name>-view.tsx` beside
[game-2048-view.tsx](src/app/(protected)/modules/[slug]/game-2048-view.tsx), plus a
case in [games-arcade-view.tsx](src/app/(protected)/modules/[slug]/games-arcade-view.tsx):

```tsx
{open.game.key === "sudoku" && <SudokuView bestScore={open.best?.score ?? 0} />}
```

The view owns presentation state only, and calls `saveScoreAction(key, score, moves)`
when the game **ends** — once. Guard that call with a ref: `over` alone re-fires on
every subsequent render and posts the same score repeatedly. Nothing else in the
module needs touching — the Arcade list, the scoreboard, the CLI and the Configuration
screen are all driven off `GAME_CATALOGUE` and pick a new game up for free.

**The game plays inside a `Modal size="full"`,** opened from the card's Play button —
not as a card below the arcade list, which made the board the least prominent thing on
a screen that exists to show it. Two consequences for a new game's view:

- **Size the board against `vh` as well as `vw`.** A square capped only by width
  overflows a short landscape window vertically and pushes its own controls
  off-screen. Both existing games use a three-term `min()`: a `rem` cap for a large
  monitor, a `vw` term for a phone, and a `vh` term for the dialog.
- **Don't render a `Modal` inside it** — for a win overlay, a confirmation, anything.
  Both instances register their Escape handler on `document` in the **capture** phase
  and call `stopPropagation`, so the outer one wins and Escape closes the whole game
  instead of the inner dialog; the two focus traps then fight over one tree. Arrow
  Clearing's win panel is a plain bordered `div` for exactly this reason.

Two things a new game does **not** get to decide, because they are module-wide: the
score is stamped server-side (`played_at` from the use-case, never the client), and
the board is not re-simulated on the server — see the fifth bullet above for why that
trade is deliberate and what changing it would cost.

**Picture Gallery** (`picture-gallery`) — the photo archive, gathered into one place.
Four sections: **Home screen**, the Random Photo card; **Favorite photos**, the list of
kept pictures; **Albums**, collections the reader assembles by hand; and **Magic List**,
a saved *search* that draws a random set from the archive. The first two existed before
the module and were moved into it rather than rebuilt (migration 0084); Albums is the
module's own (migration 0087), as is Magic List (migration 0093).

For its first two sections it **owns nothing**: the archive is the folder configured in
the Journal module and read through `src/lib/journal-photos`, and the kept pictures are
`sys_fav_photo` from migration 0073. A third copy of either would be a synchronisation
problem invented for its own sake, so those screens are all `gallery-*` presentation over
two other modules' libraries.

**Owning nothing has an authorisation consequence, settled in September 2026.** Keeping
and filing a photograph are reachable from anywhere a picture is shown — including a
Journal entry, which opens the same `PhotoViewer` — so six actions authorise with
`requireUser()` rather than on this module's grant: `toggleFavPhotoAction` and
`listFavPhotosAction` in `gallery-photo-actions.ts`, and `listAlbumsAction`,
`albumIdsContainingAction`, `addPhotosToAlbumAction` and `createAlbumAction` in
`gallery-album-actions.ts`. The grant would buy nothing there: `/api/journal/photos`
already serves any archive photo's bytes to any signed-in reader, on a session check and
a path schema, so a reader who can see the picture gains only the ability to record a
path they were handed.

Everything that **manages** albums — rename, reorder, delete, remove photos, read one
album whole — keeps `requireModuleAccess("picture-gallery")`. That is this module's own
work and no viewer asks for it. A new action in either file has to pick a side.

**Albums changed that, and only that.** An album — a named, ordered set of paths — is the
one concept here that is genuinely this module's own, so it brought the module its first
library module (`src/lib/albums`), its first tables (`pho_albums`, `pho_album_photos`)
and its first prefix. The prefix is `pho_`, named for the module's *domain* rather than
for albums, so a second Picture Gallery table has somewhere to live. Everything the older
sections show is still read from where it already lived.

An album stores **paths, never bytes**, exactly as a favourite does. The consequence that
matters: deleting an album cannot delete a photograph, and neither can removing a picture
from one. Both screens say so on the confirm dialog, because "delete album" is a sentence
a reader can reasonably read the other way.

**Magic List is the other half of that idea: a query, not a collection.** An album is
what you gathered by hand; a Magic List is a description — a date range, a file-size
band, a resolution floor, a ceiling on how many — from which a set is drawn at random.
The two are deliberately separate tables rather than a nullable `criteria_json` on
`pho_albums`, for the reason `mus_magic_list` and `mus_playlists` are separate: an album
has no criteria and a magic list's order is disposable, so one table would leave half
its columns meaningless for either kind of row.

It brought the module `src/lib/photo-magic` and four tables — `pho_magic_list`, its
generated set, **`pho_photo_index`** and `pho_magic_scan_run`. The index is the load-
bearing one and the only genuinely new capability: a directory listing knows a
photograph's name but not its size or its dimensions, so those are read once per file
and cached, keyed by path and invalidated by size + mtime. It is a **cache, not
content** — safe to clear and rebuild, and nothing the reader made points into it, which
is why a generated set stores a path rather than an index row id.

**Nothing is written to the archive.** `journal-photos/ports.ts` forbids writing any
index or sidecar into a photo folder and names the precondition for a cache like this —
outside the archive, with an explicitly named port and a migration-log entry. The cache
is in the database, and `PhotoFileStore` gained one still-read-only method, `statPhoto`,
justified in `0093_create_photo_magic_lists.md`. Resolution costs no extra I/O: the JPEG
frame header sits in the same first bytes as the EXIF block, so the partial read that
already found the date yields the dimensions too.

Two more choices worth knowing about Albums specifically:

- **Filing happens in the viewer, not on the Albums screen.** The `+` button in
  `PhotoViewer`'s header opens a menu of every album plus *Create a new album…*, which
  creates **inline**. Someone browsing a folder who wants a new album wants it for the
  picture in front of them; sending them to the Albums section to make one first would
  cost them their place in the folder and the photograph that prompted it.
- **Export and slideshow are reused, not rebuilt.** The slideshow is `PhotoViewer` with
  `autoPlay`, and the zip is the existing `/api/journal/photos/zip` route — which now
  accepts `{ albumId }` as well as `{ paths }`, so the server expands the album itself
  and exports it *as stored*, in its own order, rather than as some stale tab rendered
  it. The download planner moved out of `fav-photos` into `src/lib/photo-download` when
  Albums became its second caller.

Four more, from when the module was first assembled:

- **The module is where the pictures are, not where the home screen is.** The Random
  Photo card was a home-screen widget and the favourites list was `/favorite-photos`,
  a screen belonging to no module. Neither had anywhere to live; both were reached
  from a card header. Giving them a module is what makes the section panel the way in.
- **Retiring the home-screen card needed no migration.** The layout is the
  `home_widgets` app setting, and `resolveHomeWidgets` **drops an id that is no longer
  a card** — so removing `randomPhoto` from the catalogue cleans up every saved layout
  on read. That drop rule was written for exactly this, and this is the first card to
  use it.
- **The card's icon slot id did not change.** It is still
  `homescreen_card_random_photo` even though the card is not on the home screen any
  more, because a slot id is permanent once an upload exists against it — renaming it
  would silently orphan a user's uploaded glyph. Only the group and `where` copy moved.
- **`iconNamespace` is `gallery`, not the slug.** `sectionSlotId` snake-cases the
  *section* slug but passes the namespace through as given, so the hyphenated
  `picture-gallery` would derive `picture-gallery_section_main` — an id matching no
  slot, which fails silently by never picking up an override. Every other module's
  namespace is one word, so this had never come up; `slots.test.ts` catches it.

The module icon is **`photo`**, a concept added for it in migration 0085 — a landscape
frame with a filled sun and a mountain horizon. 0084 seeded the module with a borrowed
`heart` because `MODULE_ICON_NAMES` had no photography glyph, exactly as Music Library
wore `heart` between 0053 and 0055; 0085 is the same follow-up. The horizon inside the
frame is the load-bearing part of the drawing: an empty rectangle with a dot reads as
UI chrome at 16px, a rectangle with a skyline reads as a picture. All 12 generated sets
had a real photo glyph, so none needed a compromise.

The CLI command is **`photo-magic`**, covering the Magic List section: it scans the
archive into the index, generates from criteria given as flags, and saves, loads,
re-rolls and deletes lists. Adding it needed **no change to `src/lib/photo-magic`**,
which is the test `ARCHITECTURE.md` sets. Its `--scan` runs in the foreground, unlike
the web screen's background run, which is what makes it the way to time a real range
against the NAS.

The other three sections have **no command**. For the first two there is nothing to
drive — they call `journal-photos` and `fav-photos`, whose logic is already reachable
from the terminal where it lives. The album use-cases *are* real use-cases and take
plain data, so they are CLI-ready by construction (`createAlbum(deps.albumRepo, input)`
and friends); adding commands for them would need no change to `src/lib/albums`.

**Tools** (`tools`) — a home for small standalone utilities, the things that belong to
no other module. Seven sections: a Dashboard listing what is available, and six
utilities (SQLite and CSV browsers, Camera Roll Sorter, File Center, Video Library
Preparation, TODO Lists).

The **SQLite File Browser** opens a `.db` file the reader uploads: its tables and views
are listed with row counts, and one opens in a `DataGrid` with search, per-column
filters, sortable headers and CSV export. Rows can be deleted one at a time or by
ticking checkboxes and using the bulk action. Backed by `src/lib/sqlite-browser` and one
table, `tol_uploaded_databases` (migration 0097).

Five choices worth knowing:

- **The uploaded file is opened over its own connection, never the app's.**
  `BetterSqliteForeignDatabaseReader` holds no database at all — every method takes a
  path and opens it for the length of one call. That is deliberately unlike every other
  repository here, and it is what makes it structurally impossible for a table name from
  the browser to resolve against `myhomebase.db`. Connections close in a `finally`: a
  file left open would be locked, and on Windows the reader could then not delete their
  own upload.
- **The bytes live on disk, not in a BLOB.** An upload is up to 1 GB *and is written
  to*, so a BLOB would mean reading it all out of the app database, writing it to a temp
  file for the driver to open, and writing it all back — on every single-row delete. The
  workspace folder is `MYHOMEBASE_TOOLS_UPLOAD_ROOT`, defaulting to `tool-uploads/`
  beside the database. The tradeoff is accepted: **the folder can be wiped without the
  rows going with it**, so every read checks the file is still there and reports "upload
  it again" rather than surfacing the driver's error.
- **Uploading is a route handler, not a server action.** Next caps a server action's
  body at `serverActions.bodySizeLimit` — 4 MB here — so the module's own cap was
  unreachable and anything larger died with a framework 413 before any app code ran.
  Raising that limit would have applied to *every* action in the app and still buffered
  each upload whole. `POST /api/tools/sqlite-browser/upload` streams the request body
  straight to disk instead, enforcing the cap **as the bytes arrive** — so an oversized
  upload costs the disk the cap rather than the sender's whole file, and a client that
  hangs up mid-upload leaves no truncated file behind. The filename travels in an
  `x-upload-filename` header because parsing a multipart body is exactly what the route
  avoids. This is the third time this limit has bitten in this repo; see the comments in
  `next.config.ts`.
- **The cap is a setting, defaulting to 1 GB.** It began as a hardcoded 50 MB and
  failed the first real database it met — MyHomeBase's own, 89 MB on a desktop copy —
  which is exactly why it is no longer a number only a developer can change. It lives
  in `sys_module_settings` under `tools` (`tools_max_upload_bytes`, stored in **bytes**)
  and is edited at **Admin → Configuration → Application**, because it governs how much
  of the NAS volume one upload can take: a system resource limit, not a per-reader
  preference. `getMaxUploadBytes` is the single read, so the route and the CLI can
  never enforce different numbers, and it is read **per request** so a change applies
  to the next upload rather than the next restart.

  Two guards worth knowing, and they differ on purpose. `maxUploadCapSchema`
  **rejects** an out-of-range value, because that is someone typing into a form and
  being told beats being silently corrected. `resolveToolsSettings` **clamps** instead,
  because it reads rows the admin's generic key/value editor can also reach — a
  hand-typed `lots` resolves to the default and a hand-typed 99 GB to the 5 GB ceiling,
  rather than breaking uploads entirely. The ceiling exists so a typo (5000 for 500)
  cannot fill the volume.

  Because the upload streams, the cap bounds **disk in the upload root, not memory**:
  an 89 MB upload measured 0.2s with the heap going *down*. Nothing hardcodes the
  figure in copy — the dropzone label, the instructions and every error render it
  through `formatCap`, which also means a gigabyte-scale cap reads "1 GB", not
  "1024 MB".
- **The admin control must not import the module's barrel.** `@/lib/sqlite-browser`
  re-exports the repository and the file store, which pull in `better-sqlite3` and
  `node:fs`; importing it from a client component fails the build with
  `Can't resolve 'fs'`. The control imports `errors.ts`, `schema.ts` and `settings.ts`
  directly, and those three are kept free of repository imports for that reason —
  which is why `getMaxUploadBytes` lives in `sqlite-browser.ts` rather than beside the
  resolver it calls.
- **Deletes are real, and rows are addressed by `rowid`.** The uploaded copy is a
  workspace, so a delete button that only pretended would be the wrong design. Row
  *position* is not usable as the address — the grid sorts and filters, so the third row
  is not the third row for long — and the rowid rides back under a reserved alias for
  exactly that reason.
- **A view has no rowid, and neither does a `WITHOUT ROWID` table.** Those report
  `canDelete: false` and the delete controls are not rendered at all, rather than shown
  and then refused. The reader also probes rather than trusting a PRAGMA, since none
  answers this directly.
- **A mis-picked file is rejected at upload.** The 16-byte SQLite header is checked
  before the metadata row is written, and the stored file is removed again if it fails —
  otherwise a CSV would become a picker entry that only broke when someone clicked it.

Uploads are **shared** with everyone granted the module, recording who brought each one;
`ON DELETE SET NULL` on the uploader means deleting an account cannot delete files other
people are working with.

Reachable from the CLI as `npm run cli -- browse-sqlite`, plus `--upload <path>`,
`--db <id>`, `--table <name>`, `--delete "4,9"` and `--remove`. The row listing prints
the rowid first so ids copy straight back into `--delete`.

Narrow: sections in the shared bottom bar, nothing custom. The file and table lists
stack above the grid with `max-lg:grid-cols-1`, and `DataGrid` swaps itself for
`DataGridCompact` below 1024px, carrying the checkboxes and the bulk action with it.

The **CSV File Browser** (migration 0100) opens a delimited text file — `.csv`, `.txt`,
`.tsv`, `.tab`, `.psv` — and makes it a table you can work on: browse, filter and sort
it in a `DataGrid`, edit a row or a selection of rows, delete rows, then export the
result. Backed by `src/lib/csv-file-browser` and one table, `tol_uploaded_csv_files`.
It shares the SQLite browser's upload cap and nothing else — no import between the two
modules except `formatCap`, so the two form a DAG.

Five choices worth knowing, and the first is the one everything else follows from:

- **The rows are loaded into a SQLite sidecar at import; the uploaded text is never
  rewritten.** A delimited file has no row identity and no random access, so editing a
  line in place means rewriting the whole file — the file's full size per click, and
  whoever writes last wins. Loading once into a per-upload SQLite file buys a `rowid`,
  an indexed window read, a real transaction, and *the same read/write shape the SQLite
  browser already proved out* rather than a second bespoke one. The cost is stated
  plainly in the instructions card and in the migration log: **edits leave through
  Export**, which regenerates the file from the sidecar in its original delimiter. Both
  artefacts live in `MYHOMEBASE_TOOLS_CSV_UPLOAD_ROOT` (default `csv-uploads/`), a
  *separate* workspace from the SQLite browser's `tool-uploads/` so clearing one tool's
  scratch space does not take the other's with it.
- **The delimiter is sniffed, and consistency beats frequency.** Comma, tab, semicolon
  and pipe are scored over the first twenty non-blank lines, counting only outside
  quoted fields, and the winner is the one that splits *every* line into the same number
  of fields. That is what reads a tab-separated file whose values contain commas
  correctly — the case the sniffer exists for. The reader can override it (and the
  header-row assumption) before uploading; an explicit choice always beats the guess.
- **Every cell is text, in and out.** No type inference. A CSV holds text, and inferring
  a column as a number would let the tool silently change a value someone typed — which
  is the opposite of what a file *browser* is for. The grid still sorts numerically
  because `DataGrid` sorts on the raw value it is handed.
- **The sidecar's columns are positional (`c0..cN`), not named.** The real names live in
  the app row as JSON. That is what lets a header like `select`, `1st Qtr` or a
  duplicated `Total` be addressed by an edit without quoting trouble or colliding with
  `rowid` — and it is also the guard that keeps a caller's string out of the SQL text,
  since an unmapped name maps to no position and what gets interpolated is always a
  generated `cN`.
- **Two levels of paging, deliberately.** A read returns 1,000 rows and the grid pages
  within those; a pager under the grid moves between server windows. Both alternatives
  are worse: sending a million rows to the browser, or making every in-grid page turn a
  round trip and losing client-side sort and filter across the set.

Uploading is a route handler for the same reasons as the SQLite browser's, and
**exporting is one too** — an action returns a value, not a file, so there is no way to
make a browser download one; the export also streams, a batch at a time, matching how
the upload arrives.

Reachable from the CLI as `npm run cli -- browse-csv`, plus `--upload <path>`
(with `--delimiter comma|tab|semicolon|pipe` and `--no-header`), `--file <id>`,
`--offset <n>`, `--set "city=Bath" --rows "4,9"`, `--delete "4,9"`, `--export` and
`--remove`. The row listing prints the id first so ids copy straight back in, and
`--export` writes to stdout so it can be redirected or piped.

Narrow: sections in the shared bottom bar, nothing custom. The import options wrap to
one control per line with `max-lg:flex-col`, and the grid goes compact at 1024px as
above, carrying selection and both bulk actions with it.

**Camera Roll Sorter** (migration 0191) sorts a NAS folder of files copied off a camera
into `PHOTO`/`VIDEO`/`MISC` under a target folder, then renames photos (EXIF, else file
date) and videos (MP4/MOV `mvhd`, else file date) to a format such as `YYYYMMDD_HHMMSS`.
Backed by `src/lib/camera-roll`, one table (`tol_camera_roll_favorites`, shared like the
TODO Lists) and one module setting, `tools_camera_roll_root`. CLI: `camera-roll-sort`.

- **Confined to an admin-set root.** Any Tools user may run it, so every source, target,
  favorite and browse is resolved inside `tools_camera_roll_root` (Configuration →
  Application) in `lib`. Blank root = the tool is off.
- **Names are planned, then executed.** Five async workers do the I/O; collisions
  (`_2`, `_3`) are resolved up front by `planRenames`, so worker order can't overwrite.
  Nothing is ever overwritten, and only files the run placed are renamed.
- **Run state lives in memory** (`run-registry.ts`, pinned on `globalThis`), polled once a
  second. One run at a time; a restart loses an in-flight log, not sorted files.
- **HEIC/RAW are sorted but not renamed**, and MISC is never renamed (Min, 2026-12-02).
- **Dry Run** (`dryRun` on the input, `--dry-run true` on the CLI) walks the same steps
  and plans the same names, skipping only the writes (`ensureFolder`, `transfer`,
  `rename`); it reads dates and thumbnails from the source files.
- **Verify** (`verifyAfter`, `--verify true`) runs after the renames: each renamed photo
  and video is compared with its original, size first and then SHA-256 (`verify.ts`,
  streamed by `hashFile`). Needs `keepOriginals` (refused in the schema and in
  `checkCameraRollRun`), and is skipped on a dry run. MISC and left-as-is files are not
  verified. A mismatch is logged and counted in `summary.mismatched`; the copy is left alone.

Narrow: sections in the shared bottom bar. The picker controls wrap, the gallery inside
the `BusyOverlay` drops to three columns.

**File Center** (2026-12-15, no migration) is a file manager for one NAS folder: list,
filter, copy, move, delete, zip, upload and download. Backed by `src/lib/file-center`,
the streaming zip writer `src/lib/zip/stream.ts`, one module setting
(`tools_file_center_root`, Configuration → Application, blank = off) and no table. CLI:
`file-center ls|find|mkdir|cp|mv|rm|zip|upload|download`.

- **Every path is relative to the root**, `""` being the root, and the browser never sends
  an absolute one. `paths.ts` refuses `..`, resolves through `resolveInsideRoot`, then
  `confine` resolves links and checks again — unlike Camera Roll, a link pointing out of
  the root is refused, because this tool deletes. Walking a folder never follows a link.
- **Changes run as jobs, held in memory** (`job-registry.ts`, pinned on `globalThis`, one
  at a time, polled once a second). Not a table (Min, 2026-12-15): a restart loses a
  job's progress, not data, because of the next point.
- **Nothing half-written appears under a real name.** Copies, zips and uploads are written
  as `.name.part` (a dot-file, so hidden) and renamed when complete. A move is one
  `rename` on the same volume; on `EXDEV` it copies, checks, and deletes the original only
  when every file arrived.
- **Delete goes to `<root>/#recycle/<same path>`** unless permanent — Synology's own bin
  when the root is a share's top. Anything already in `#recycle` is deleted for good.
- **Conflicts are chosen once per job**: rename (`name (2)`), skip, or overwrite (a folder
  merges, a file is replaced only after its new copy is complete). Copying into the item's
  own folder always renames.
- **The zip writer streams** (data descriptors, ZIP64 only where needed, deflate or
  store per entry) because `buildZip` holds everything in memory and caps out below 4 GB.
  Hand-written rather than `yazl` (Min, 2026-12-15), for the dependency reason `zip.ts`
  gives. "Auto" stores already-compressed types (`kinds.ts`).
- **Listing fetches the whole folder** (16 `stat`s at a time) and the browser filters,
  sorts and hides; the filter grammar (`filter.ts`) is pure and shared with the CLI.
  "Include subfolders" is a server walk capped at 5,000 results, 12 levels and 200,000
  names, and says so when it stops early.
- **Upload and download are route handlers** (`/api/tools/file-center/upload` and
  `/download`), for the 4 MB server-action cap and because an action can't return a file.
  Upload reuses the Tools upload cap. Download serves inline only the types
  `inlineContentType` allows — never HTML or SVG, which would run on the app's origin.

Narrow: sections in the shared bottom bar. The toolbar and filter row wrap, and
`VirtualFileList` drops the Modified and Type columns and grows its rows to 48px; a tap
on a name opens it, a tap elsewhere toggles the tick.

**Video Library Preparation** (2026-12-22, no migration) turns a folder of
`<VIDEO ID> (<note>).mp4` files into one folder per video — `<ID>/<ID>.mp4`,
`<ID>.nfo`, `fanart.jpg` — the shape the Video Library's "Intake from a folder that
contains meta data" reads. Backed by `src/lib/video-prep` (the run) and
`src/lib/video-metadata` (the source lookups, cover fetch and `.nfo` writer, ported in
part from Javinizer-Go, MIT — see `JAVINIZER_PORTING_PLAN.md`), one module setting
(`tools_video_prep_root`, Configuration → Application, blank = off) and no table. CLI:
`video-prep --in <folder> --out <folder> [--clean-up true]`.

- **The ID is the Video Library's own guess** (`guessVideoCodeFromFileName`), the note
  the name's first `( … )`. No ID, or an ID an earlier file (A–Z) already had: skipped,
  never treated as a part (Min, 2026-12-22).
- **The `.nfo` carries `<personal_note>`** after `<plot>` — this app's own element. The
  Video Library's `.nfo` reader (`parseVideoNfo`) reads it into the New Video form's
  Personal note, from a metadata folder or a picked file alike, and both Autopilots file
  it (2026-12-22). It is never a description line.
- **Nothing is overwritten.** An existing `<output>/<ID>` skips the file; the folder is
  created with a plain `mkdir`, the copy and writes are exclusive. Any failure while the
  folder is built removes it and leaves the input.
- **Pictures** (2026-12-27, `images.ts`): the cover as `fanart.jpg`, and — with
  **Download screenshots** on (the default; CLI `--screenshots false` turns it off) —
  two screenshots from the source's list as `<ID>_SS_01.jpg` and `<ID>_SS_02.jpg`,
  trying the next URL when one fails (at most 6 tries). PNG/WebP is converted to JPEG
  with the Video Library's lazy sharp adapter. When the finding source's cover fails,
  the other sources are asked for theirs (`FallbackMovieSource.alternatives`, breakers
  counting). The Video Library's metadata-folder intake reads `<ID>_SS_##.jpg` as the
  video's screenshots (`findScreenshotFileNames`, at most 3) and both Autopilots grab
  no frames when the folder brought them; the pick-files path never takes an `_SS_`
  file as the thumbnail.
- **VR mode** (the **VR Video** switch, 2026-12-27; `vrMode`, CLI `--vr true`): each
  input SUB-FOLDER is one video, named by its ID (`DEVR-066 (note)`), and every `.mp4`
  in it is a part, in natural order (`planVrItems`). The parts keep their own names in
  the output folder — the Video Library's intake names them when it files them (Min).
  All or nothing: a part that fails to move puts the moved ones back. Clean-up removes
  the emptied input sub-folder (`rmdir`, so one with other files is kept). Loose `.mp4`
  files at the top are ignored in VR mode, as sub-folders are outside it. More than 20
  parts (`VIDEO_MAX_PARTS`) skips the folder. Clean-up's switch starts ON on the screen
  (Min, 2026-12-27); the CLI still needs `--clean-up true`.
- **Clean-up on MOVES the video; off COPIES it** (2026-12-23). A move is a `rename` on
  one volume — instant, whatever the size, where the first version copied every byte
  and then deleted the original — falling back to copy, size check, delete across
  volumes (`EXDEV`). A copy asks for a copy-on-write clone first (`COPYFILE_FICLONE`:
  instant on Btrfs within one volume) and falls back to a normal copy. A failure after
  the move moves the video back before the folder is removed. The Log times each one
  (`Moved … in 0.1 s`, `Copied … in 1:12 (58 MB/s)`).
- **Four sources, as a fallback chain** (2026-12-23, `FallbackMovieSource`): r18.dev
  (JSON, English titles), then libredmm (JSON over DMM's catalogue, Japanese), JavBus
  (HTML with its age-wall cookies, read in English), Jav321 (HTML, a form-POST search,
  Japanese). The **first that finds the video wins** — one site per video normally, not
  Javinizer's every-source-at-once merge. Every source refuses a page for a different
  video with Javinizer's `MovieIDPicker` rules (`movie-id.ts`), and reports a Cloudflare
  or age-wall page as "blocked" (`challenge.ts`). JavBus and Jav321 parse with
  `cheerio`; their tests are Javinizer's own hand-made pages, so a live-page change
  shows up first on the NAS.
- **A circuit breaker per source:** 3 failures in a row that say the SOURCE is in
  trouble (timed out, blocked, rate limited, 5xx) leave it out for the rest of the run;
  "not found" never counts. The run only gives up when every source is out. The Log
  names each source tried and why it passed.
- **One HTTP client per source** (`wiring.ts`), plus one for covers: an honest
  User-Agent, one request a second each, 429/503 retried with `Retry-After`. The prefix
  table (24k DMM series) is generated into
  `content-id-prefixes.data.ts` by `scripts/gen-content-id-prefixes.mjs` — a module, not a
  file read at runtime, because the standalone NAS build ships only traced imports.
- **Runs live in memory**, one at a time, polled once a second, like the Camera Roll
  Sorter's. **Stop** finishes the current file first.

Narrow: the folder rows stack and the buttons share the width; the Log keeps its own
scroll. No compact-only layout.

**TODO Lists** (migration 0123) is the third utility: the household's shared lists of
things to do, as a section of Tools *and* as a home-screen card. Backed by
`src/lib/todo` and two tables, `tol_todo_categories` and `tol_todo_items`.

Five choices worth knowing, and the first is the one everything else follows from:

- **Everything is shared — deliberately the opposite of the Scratchpad.** Migration 0096
  splits ownership down the middle (shared tabs, private notes); neither table here has
  a `user_id` at all. A scratchpad note is private working-out, but a TODO item is a
  *household commitment*: "Pick up AML" has to be visible to whoever is next out of the
  house and tickable by them, and a list where each person sees only their own items
  cannot be a shared errand list. Access to the module is the only gate. The cost is
  stated plainly in the migration log and in the screen's instructions card — **there is
  no way to keep a private item here**, and the Scratchpad is the place for one.
  `created_by` records who added an item without conferring ownership; nothing filters
  on it.
- **Ticking is not deleting.** A ticked item moves into the card's `Completed (N)` group
  and stays readable; removing it is a separate deliberate act behind a hover ✕, with
  `Clear all` for the bulk case. A schema where ticking deleted the row would make the
  completed list — the part of the original screenshot with the most in it, 146 items in
  one list — impossible. `done_at` is the one nullable column, for the reason
  `hsh_recipes.rating` is: "not completed" genuinely has no timestamp, and it is cleared
  again on un-tick so it can never claim a completion that was undone.
- **The two halves sort differently, so there are two indexes.** Open items by their
  arrangement (an errand list is ordered by what matters), completed by `done_at DESC`
  (once something is done its place in the queue stops meaning anything, but "what did
  we just finish" does not). One index cannot serve both, and reusing the open-items one
  would scan and sort every item ever finished in that list. Both carry an explicit `id`
  tiebreaker — `sort_order` ties are the ordinary case and `datetime('now')` has
  one-second resolution, so without it the list appears to shuffle between renders.
- **`isDone` is sent as an explicit target state, never a toggle.** On a shared list two
  people can tick the same row at once, and a toggle computed from what the server
  currently holds would flip the wrong way. The write is idempotent instead, so a
  repeated or stale click converges rather than undoing someone else's.
- **Deleting a list is refused while it holds anything**, completed items included, and
  the refusal names the counts. Same reasoning as 0096: cascading would let one person
  destroy commitments the rest of the household is relying on, and an "Uncategorised"
  fallback would cost a permanent list that cannot be renamed or removed. `clearCompleted`
  exists so emptying a finished list is one click rather than 146.

**Lists can be added from two places, on two different guards, and that is intentional.**
The Tools screen's side panel adds and deletes behind `requireModuleAccess("tools")` —
creating a list while using the feature is ordinary. Administration → TODO Lists renames,
reorders and removes behind `requireAdmin()`. Collapsing them would mean picking one
guard for both screens, and neither is right for the other's.

The **home-screen card** (`todo` in `HOME_WIDGET_IDS`) is a glance with a checkbox: the
lists as a `Tabs` strip, the outstanding items with a checkbox each, and nothing else —
adding, editing and the Completed group all live on the Tools screen, one click away
through the card's title link. It is shown only to someone who can open Tools, on the
same rule as Daily Glance, and its one action carries `requireModuleAccess("tools")`
rather than `requireUser()`: a home-screen widget drawing a module's data does not make
that data the home screen's.

Reachable from the CLI as `npm run cli -- todo`, plus `--all`, `--list <name>`,
`--add "…" --list <name>` (with `--notes`), `--done <id>`, `--undone <id>`,
`--delete <id>`, `--new-list <name>`, `--rename-list <id> --name <new>`,
`--delete-list <id>` and `--clear-completed <name>`. The listing prints each item's id
first so ids copy straight back in. There is deliberately no `--user` flag — nothing
here is per-person.

Narrow: sections in the shared bottom bar, nothing custom. The category panel and the
card grid are one flex row that becomes `max-lg:flex-col`, so the panel sits above the
cards on a phone; the grid goes `grid-cols-3` → `max-xl:grid-cols-2` →
`max-lg:grid-cols-1`. The hover-revealed ✕ and the list bin are `max-lg:opacity-100`,
since a touch screen has no hover and they would otherwise be unreachable. No
`useIsCompact()` anywhere — nothing needed a genuinely different component.

**Household** (`household`) — the household's own paperwork, as against any one
person's. Three halves: **Recipes** (built, with its own CSV importer),
**HSA Tracker** (built, migrations 0128 and 0129) and **Home Products** (built,
migration 0211, with its own CSV importer).
Migrations 0118 (tables) and 0119 (the module row); library module
`src/lib/household`; tables `hsh_recipes`, `hsh_recipe_tags`, `hsh_hsa_expenses`,
`hsh_hsa_cards`, `hsh_products`, `hsh_product_types`, `hsh_product_vendors`,
`hsh_product_tags` and `hsh_product_tag_links`.

**The HSA Tracker is a ledger of receipts, not an account balance.** One section under
the HSA Tracker heading — **Receipts** (slug `hsa`) — plus a module-level
**Configuration** section holding the receipt folder and the card list.
There is deliberately no yearly limit, contribution or running total beyond the grid's
own footer sum — the point is to hold receipts for as long as you like and know which
are still unreimbursed. Choices worth knowing:

- **Its own repository and port** (`HsaRepository`, `SqliteHsaRepository`, wired as
  `deps.hsaRepo`), not more methods on `HouseholdRepository`: the two halves share a
  table prefix, not behaviour.
- **Amount is integer cents, entered as dollars.** The zod schema converts it, so the CLI
  and the form accept the same strings; zero, negatives and a third decimal are refused
  rather than silently rounded.
- **"Paid with" stores the card's name, not its id.** Renaming or deleting a card in
  Cards never rewrites or orphans an old receipt; the cost is that a rename doesn't flow
  back into history. A card can be hidden instead of deleted. The editor still shows a
  no-longer-listed card as the selected value, so opening an old expense doesn't blank it.
- **"Receipt attached?" is derived** from `receipt_path`, never a Y/N column that could
  disagree with the file it describes.
- **Receipt files live on the NAS, not in the database** (migration 0129). They are filed
  as `<folder>/<YYYY>/<YYYY-MM-DD>_<Payee>_<$Amount>_<id>.<ext>` —
  `2026/2026-10-03_CVS_$42.50_17.jpg` — the year taken from the
  expense's date, under the folder set in Configuration. `receipt_path` stores the path
  **relative** to that folder, so moving the archive is one setting rather than a rewrite
  of every row. Served by `/api/household/hsa/[id]/receipt`, which checks the Household
  module (not just a session — it's health and money paperwork).
- **The file's name follows the record, and the folder follows the year.** Editing the
  Date, Payee or Amount renames the file; a new year moves it. The move happens *before*
  the database write and is undone if that write fails, so the row and the folder can
  never disagree. A name already taken by a stray file gets `-2`, `-3`.
- **Deleting an expense or removing a receipt deletes the file**, after a warning that
  says so. Rows are written first and files second: a leftover file is a visible orphan
  in a folder, where a row pointing at a deleted file would be a broken link on screen.
  A file that cannot be deleted is *reported*, not thrown.
- **With no folder set, attaching a receipt is refused** — there is no fallback to the
  database, so receipts live in exactly one place. Expenses can still be recorded.
- **An attached file is stored byte-for-byte; only a camera shot is re-encoded.** The
  reader picked that exact file, so re-encoding it would hand the archive something they
  never saw — a scan losing its text layer, a careful photo losing detail. A camera shot
  has no such original: it is shrunk to 2000px of JPEG in the browser
  (`household-hsa-receipt-file.ts`) because a phone emits 4-8 MB. 2000 rather than a
  recipe picture's 800, since a receipt has to stay legible down to the line items.
- **Several files attached at once become one zip**, so an expense still holds exactly
  one file and the whole rename/move/delete path is untouched. They are chosen in a
  `MultiFileDropzone` — the registered component, not a second one — which replaced the
  Attach button entirely, since it is click-to-browse as well as drag-and-drop and two
  controls for one job is noise. The list stays editable (drop some, remove a wrong one,
  drop more) and is packed only on save: a zip cannot be taken apart again, so the list
  is the only record of what went into it. **Take photo** survives beside it, phone-only,
  because opening the camera is a different act from choosing a file. Each file keeps its own
  name inside the archive and the entries are STORED, so unpacking returns the originals
  bit-for-bit. `src/lib/zip` already existed for the gallery's downloads and is reused —
  no dependency was added. A zip is something this app *produces*: it is in the mime
  allowlist so the upload validates, but deliberately not in the picker's `accept`.
- **The receipt travels as a `FormData` blob, not a base64 argument** — and this is the
  load-bearing part of the 15 MB cap. React charges its decoder **one array slot per
  character** of a string argument in a multi-argument server action, ceiling ~1,000,001,
  so the base64 path would have failed somewhere under 1 MB of file with
  *"Maximum array nesting exceeded"* — a framework error naming nesting, which is
  neither nesting nor size. `next.config.ts` records the same lesson from the calendar
  importer, and `readIcsFileAction` is the precedent. A blob is binary on the wire:
  nothing is inflated by a third, nothing is counted, and the only budget left is
  `bodySizeLimit` (raised to 16 MB). The use-case still takes a plain `Buffer`, so the
  CLI calls it unchanged — only the action boundary knows about `FormData`.
- **The server re-checks what can lie**: the type allowlist, the 15 MB cap, and the
  file's own first bytes (`%PDF-`, `PK\x03\x04`). Signatures are checked for the
  container formats only — an image is displayed, never executed, so a mislabelled one
  is a broken picture rather than a hazard, while a "PDF" that is really HTML served
  from this app's own origin is not.
- **Two file inputs, because one cannot be both.** **Take photo** carries
  `capture="environment"` and opens the rear camera directly — the one-tap path for
  photographing a receipt in your hand — and is hidden above 1024px, since a desktop
  browser ignores `capture` and would just show a second file dialog. **Attach receipt**
  carries no `capture`, so a phone offers Take Photo, Photo Library and Files in one
  sheet, and it is the only one of the two that accepts a PDF. The camera button is
  hidden by a wrapping `span`, not a `lg:hidden` on the `Button`: `Button` concatenates
  `className` after its own `inline-flex`, so a display override there is a specificity
  argument worth not having.
- **Product or Service and Payee both suggest what you have entered before**, fed by
  `SELECT DISTINCT` over the expenses with no catalog table — the same pattern as a
  recipe's Category. Both are `IconSelect`, the app's free-text combobox, rather than a
  `datalist`: a datalist has no visible affordance at all (no arrow, and most browsers
  only suggest once you type), so a reader cannot tell the suggestions exist. This one
  opens its list on focus and on click, and still commits anything typed. Payee had no
  suggestions at all until this — an oversight, since it is the same kind of field.
- **The list is one grid under a `ViewModeSwitch`: All, or By year.** Latest year first,
  each year's rows newest first, and one year open at a time — several expanded grids
  would each carry their own toolbar, paging and footer total, at which point nothing
  reads as a summary. The same call the Expense Transactions screen makes, and the same
  reason it is a switch rather than a "By year" button: every option answers the same
  question about the same rows, so a one-way button would leave no way back. A year
  header carries its count, how many receipts it holds, what is still unreimbursed and
  the year's total. The grouping is pure (`src/lib/household/hsa-grouping.ts`), and
  reads the year off the stored `YYYY-MM-DD` string rather than a `Date` — constructing
  one west of UTC would file a 1 January expense under the previous year. A row whose
  date is unreadable groups under "No usable date" and sorts last rather than being
  dropped: it is still money.
- **A row opens a purpose-built viewer**, not `DataGrid`'s generic record modal (which is
  turned off). The receipt gets its own block there — an attached/none indicator and the
  stored path as a link that opens the file. Nothing loads the bytes until it is clicked:
  a receipt is read full size or not at all, and a PDF cannot preview in an `img`. The
  grid shows the same thing as **one** Receipt column (◉ Open, or a dash) rather than the
  "Receipt attached?" Yes/No plus a separate file-name link it started as — both answered
  one question and the pair cost width on every row. Its sort/filter/export `value` is
  still "Yes"/"No", so the column behaves exactly as the flag did.
- **Date and Time are two fields, and they start empty.** Deliberately unlike the
  Journal's entry form, which seeds both from the clock: a journal entry is written on
  the day it happened, while an HSA receipt is usually entered after the fact — days or
  a year later. A pre-filled today would therefore be wrong more often than right, and a
  wrong date that looks deliberate is worse than a blank one the schema refuses. A
  **Use current date & time** button fills both in one click, reading the clock at the
  moment it is pressed rather than when the dialog opened. Browser-side, for the reason
  the Journal's form is: the clock that matters is the writer's, not the server's.
  `dateSchema` reports blank separately from malformed, so the first save of an empty
  form says "pick the date" rather than offering YYYY-MM-DD formatting advice.

**Configuration is admin-only, and is a module-level section rather than a third nav
level.** It carries the receipt folder and the Cards list. Three choices worth knowing:

- **The folder is browsed on the server, not the client.** A browser's own file dialog
  never hands the page a real path, and the folder has to be one the *server* can write
  to anyway — so `browseFoldersAction` walks the server's folders one level at a time.
  That is also why the section is admin-only: the browser lists every folder the server
  can reach, which on the NAS is the whole share. The page `notFound()`s for a non-admin
  and every action behind it calls `requireAdmin`; hiding the nav row is not the guard.
- **Saving checks by writing.** `checkRoot` writes a probe file and deletes it rather
  than trusting `access(W_OK)`, which lies on an SMB share and under a Synology ACL. A
  folder that fails is refused rather than saved and discovered on the first receipt.
- **The setting is a `sys_module_settings` row** (`hsa_receipt_root`), like the Journal's
  `photo_root`, so it needed no migration. Every stored path is resolved through
  `resolveInside`, which refuses anything escaping the folder — the guard between a
  crafted `receipt_path` and the rest of the share.

Reachable from the CLI as `npm run cli -- hsa` (list, `--show`, `--add`, `--reimburse`,
`--delete`, `--cards`, `--add-card`, `--delete-card`, `--receipt-root`,
`--set-receipt-root`).

**The two halves are group headings, not a third navigation level.** There is nothing
between a module and a section here, so "submodules" are `children` nodes in the tree
and labelled groups in the compact bar — exactly what Journal does with Locations and
Configuration. Each group's section list is its own `as const` array
(`HOUSEHOLD_RECIPE_SECTIONS`, `HOUSEHOLD_HSA_SECTIONS`) with one entry today, which is
the point: a second Recipes screen is one string plus a route branch, with no
navigation work. A heading carries no `href` — `SectionPanel` renders it as a label
and drops it from the compact sheet, so giving one a route would be a destination
nothing reaches.

Both group headings get their own icon slot alongside their child's
(`household_section_recipes_group` vs `household_section_recipes`), because the panel
derives a slot from every node id it draws. Journal's `locations-group` is the
precedent for the suffix.

Four choices in the recipe box worth knowing:

- **A rating is 1-10 or absent, and absent renders "—", never 0.** Unrated and "rated
  1" are different facts; a zero would sort and total as a considered judgement. The
  bound lives in zod, not a `CHECK`, so the message reaches the form and widening the
  scale later needs no table rebuild — SQLite cannot alter a constraint.
- **`made_count` is a counter with its own use-case.** "I made this again" is one
  click, not a trip through the edit form: routing it through the form would mean
  re-submitting every other field, so two people cooking from one recipe would
  overwrite each other's notes to record that they cooked.
- **A bulk edit writes only the fields that were ticked.** That is the whole safety
  property — a blank box cannot blank a column across a selection — and it is enforced
  by the schema (`undefined` means leave alone, `null` on rating means clear it) rather
  than by the dialog. Name, ingredients and directions are deliberately not offered:
  setting twenty recipes to one name is never what a bulk edit means.
- **Category is one value; tags are many.** A category is what the dish *is* (Dinner,
  Dessert) and a recipe has exactly one; tags are cross-cutting labels and a recipe has
  any number. That one-vs-many split is the whole reason to have both — without it the
  second field would just be the first again under a new name. Category is a plain
  column (migration 0120) with **no catalog table**: the editor's pick-or-type box is
  fed by `SELECT DISTINCT`, so the offered vocabulary cannot drift from what is stored,
  and there is no management screen to build. It is also the one field that **preserves
  the case you type** while matching case-insensitively — a tag is lower-cased because
  it renders as a chip, a category is a display label where "dessert" would read as a
  bug.
- **Ingredients and directions are text blocks, one item per line, not structured
  rows.** Quantity/unit parsing would buy recipe scaling and a shopping list, neither
  of which was asked for. Splitting them out later is additive; collapsing structured
  rows back into text would lose whatever didn't fit the parser's grammar.

**The list is category tabs over a five-column grid, not a Category dropdown.** `All`,
then one tab per category (from `listRecipeCategories`, with counts), then
`Uncategorised` — computed client-side, since the repository reads `category: ""` as
"no filter at all" and cannot express it as a search param. A category tab is a real
`?category=` URL and survives a refresh; `Uncategorised` is client state only and does
not, which is the accepted cost of not touching the SQL layer for one tab. The grid
itself carries Name, Description, Tags, Made and Rating; Category, Source and the
picture moved to the record view, opened by a **View** button or a row click, which
now always fetches the whole `Recipe` (`getRecipeAction`) rather than reading the
grid's `RecipeSummary` row — the same rule `toForm` already enforced for the editor.
The three long fields render inside `.panel-inset` (design.md's inset groove), one item
per line.

**The editor holds a picture until the recipe is saved, and resizes it on the way in.**
Ingredients and Directions are each a full-width row rather than a shared two-column
grid — both hold line-per-item text that wraps badly at half width. Description is a
3-line textarea, still one paragraph (nothing splits it on newlines the way the two
line-per-item fields are). The footer lost its Cancel button — the modal's own close
control and Escape already dismiss it — and Save reads "Save Recipe". A picture chosen
here is held in the dialog's own state and a preview shown immediately; a **new**
recipe has no id to attach one to until `createRecipeAction` returns the row it just
made, so the picture is posted in a second step right after. A failure in that second
step closes the dialog rather than leaving it open over a hidden error banner, and says
plainly that the recipe itself saved, so nothing is retyped. Every upload — editor or
record-view "Replace picture" — is resized through `resizeRecipePicture`
(`src/lib/household/resize-recipe-picture.ts`), which delegates to the carousel's own
`resizeCarouselImage`: same 800px-edge, WebP-q82 shape as a carousel graphic, reused
rather than re-decided, behind the same `CarouselImageProcessor` port so the use-case
needs no `sharp` import. The 2 MB cap still checks the **incoming** upload, not the
resized result. Existing stored pictures are untouched — this only changes what a new
upload becomes.

**Recipes imports CSVs through the shared panel, not a hand-rolled screen.** The
`recipes-import` section is a ~20-line wrapper over
[`CsvImportPanel`](src/components/csv-import-panel.tsx); the field list, header
auto-mapping and the plan/import pair live in `src/lib/household/csv-import.ts`, and
saved column mappings go in the app-wide `csv_named_mappings` table under the
`"Recipe"` import type — **no new table**. A row matches an existing recipe on its
**name**, ignoring case, because a recipe has no date to key on. Pictures cannot be
imported; they are attached to a recipe afterwards. The full recipe is in
`coding-guide.md` → *CSV import: one panel, one mapping table, one store*.

The picture is a BLOB with its mime type, served by
`/api/household/recipes/[id]/picture` and never selected into a list — the repository's
`SUMMARY_COLUMNS` derives `picture IS NOT NULL` instead, so a 200-recipe list reads no
image bytes. Search and tag both travel as search params, so a filtered box is a real
URL.

Reachable from the CLI as `npm run cli -- recipes`, plus `--search`, `--tag`,
`--category`, `--list-tags`, `--list-categories`, `--show <id>`, `--add "Name"` (with
`--description`, `--ingredients`, `--directions`, `--notes`, `--rating`, `--category`,
`--source`, `--tags`), `--made <id>` and `--delete <id>`. Multi-line fields take `\n` escapes. Bulk import is its own
command, `npm run cli -- import-recipes-csv --file <path>`. The picture is the one thing not
settable from the terminal — the use-case takes decoded bytes with a validated mime
type, and a file path is not that.

Narrow: sections in the shared bottom bar, nothing custom. The filter row stacks with
`max-lg:flex-col`, the category tab strip scrolls horizontally instead of wrapping
(`overflow-x-auto`) since the tab count is the category count and unbounded, the
editor's one remaining two-column grid (Category/Rating/Source/Tags) collapses to one
(`max-lg:grid-cols-1`), and the grid goes compact at 1024px carrying selection and both
bulk actions with it.

**Home Products** (migration 0211) is Household's third group heading: what the
household has bought. Three sections under it: **Products** (slug `products`),
**Import** (`products-import`) and **Types, Vendors & Tags** (`products-metadata`).
Its own repository and port (`ProductRepository`, `SqliteProductRepository`, wired as
`deps.productRepo`), for the same reason the HSA has one. Choices worth knowing:

- **One editor with four tabs**: Main (Brand, Product Name, Model Number, Serial
  Number, Type, Link, Tags), Product information (picture, Description, Features,
  Specification), Purchase Info (Purchased From, Purchase Date, Purchase Price) and
  Personal (Note, My Rating). Only Product Name is required. A row click opens it,
  after fetching the whole product (`getProductAction`): a grid row is a summary with
  none of the long text.
- **Type, Purchased From and Tags are stored as text, not ids** (Min, 2026-12-19), like
  HSA's "Paid with". The three pick lists (`hsh_product_types`, `hsh_product_vendors`,
  `hsh_product_tags`) only say what is offered. Deleting a name there doesn't change
  any product, which is why the screen passes `TaxonomyManager` no usage counts: its
  delete warning would say the products "will lose it", and they don't.
- **A new name typed in the editor or found in a CSV joins its list on save**, and a
  name typed in a different case takes the listed spelling (`prepareWrite` in
  `products.ts`). Tags are lower-cased, like a recipe's.
- **Brand has no list.** It suggests brands already entered (`SELECT DISTINCT`), the
  same pattern as a recipe's Category.
- **Purchase Price is nullable integer cents**, and zero is allowed (a free product is a
  real price). Purchase Date and My Rating (1-10) are nullable too: blank means not
  recorded, never 0.
- **The picture is a BLOB**, sent as a `File` in `FormData` (not base64), capped at
  4 MB on the way in and shrunk to 800px WebP by the recipe picture's resizer. Served by
  `/api/household/products/[id]/image`.
- **The importer is the shared `CsvImportPanel`**, import type `HomeProduct`. A row
  matches a stored product on Serial Number when it has one, otherwise on Brand +
  Product Name + Model Number, ignoring case. Rows that fail validation (a bad price or
  rating) show as skips in the plan, not as creates that later fail.

- **Linked documents** (migration 0216, `hsh_product_documents`): a product links to any
  number of Document Library documents. Household reaches the library only through a
  four-method port, `ProductDocumentLibrary` (`product-documents.ts`), built from the
  Documents front door by `documentLibraryFor`; its tests use a fake of that port. An
  upload is a route (`/api/household/products/[id]/documents`) because a server action
  caps the body at 1 MB. It files the document (Manuals by default), stores the files one
  by one, links it, and throws the document away if no file landed. Every read or change
  of a link needs **both** Household and Documents (`household-product-documents-access.ts`);
  without Documents the editor row and the book buttons hide. Links have no foreign
  keys: deleting a product drops its links and keeps the documents, and a document
  recycled, purged or restored at a new id shows as missing (Min, 2026-12-22: left as is).
  The editor's default title and tags live in `product-document-defaults.ts`, import-free,
  because the client editor can't import a file that imports the Document Library.

Reachable from the CLI as `npm run cli -- products` (list, `--show`, `--add`,
`--delete`, `--lists`, `--add-to-list`, `--remove-from-list`, `--documents`,
`--attach-document`, `--link-document`, `--unlink-document`) and
`npm run cli -- import-products-csv --file <path>`.

Narrow: the grid is the compact list, the editor's tab strip wraps and its two-column
grids stack (`max-lg:grid-cols-1`), and the home screen's three cards stack.

**Document Library** (`documents`) — the household's filed paperwork: a lease, a
warranty, an insurance policy, a manual. Eight sections (Home screen, Document Tree,
Keywords, Categories & Tags, Prefill Templates, Document Review, Recycled Documents,
Configuration), one library module `src/lib/documents`, six `doc_` tables from migration 0159 plus two from
0165 and one from 0169. Driveable as
`npm run cli -- list-documents [--search X] [--category C] [--tag T] [--id N] [--zip path]`,
`npm run cli -- documents-index-text [--limit N] [--search X] [--ocr] [--dry-run]`,
`npm run cli -- documents-templates list|show|apply|set|enable|disable|delete`,
`npm run cli -- documents-duplicates` and
`npm run cli -- documents-backfill-hashes [--limit N] [--dry-run]`.

Eight sections, past the threshold this document sets, and the list is **still flat**
— that was the revisit, and the answer was no. Grouping them would mean "Browse" (main,
tree, keywords) over "Curate" (metadata, templates) over "Manage" (recycled,
configuration): three headings and a level of nesting to organise eight rows that
already fit on screen without scrolling, costing a click to reach anything and buying
nothing a reader cannot already see. Revisit again at nine.

The home screen **is** the list, the same shape Clips settled on — filtering and the
way in to the editor both live at `/modules/documents`, because a second route showing
the same rows would be the same screen twice. The editor is a **full route**
(`/modules/documents/new` and `/modules/documents/edit?edit=<id>`) rather than a modal:
a document carries a title, a description, two taxonomies and any number of files, and
a route means a half-filled form survives a refresh. Those two routes are deliberately
**not** sections — they carry no nav row and no icon slot, because a slot marks a place
and "the form I am filling in" is not one.

**Prefill templates** (migration 0169) are the Journal's 0062 brought over: a named set
of field values a new document can be filed from, because every utility bill carries the
same category and tags and only the file is new. `doc_prefill_templates` holds one row
per template with its fields as JSON, for the reason 0062 gives — a template is read and
written whole, every time. Applying **fills only what is blank**, so picking the wrong
template can never lose work and the control needs no confirm and no undo. Two
differences from the Journal's, both recorded in 0169: there is no `now` mode, since a
document has no date or time field; and the two list fields store comma-separated text
and split on commas only, because "Car insurance" is one category and the Journal's
whitespace split would quietly make it two.

**It can search inside the files** (migration 0165). Every attachment's text is
recovered once and cached in `doc_attachment_text`, indexed by an FTS5 table. Two
paths, cheap one first: an embedded PDF text layer (~170ms, exact) and, only when that
comes back empty, OCR (~3.7s/page on the dev box, measured). The **OCR button beside
each row's title** runs the expensive path for one document and reports what it cost;
the "Search inside files" toggle on the filter row consults the index but never
triggers an extraction. Bulk indexing belongs on the CLI or the background job, both
of which keep the ~320MB an OCR worker needs off the critical path.

**The Keywords section is the search box turned inside out.** The grid wants a title
and the tree wants a category; this one starts from nothing and hands back the
library's own vocabulary, ranked, so a reader can discover that forty documents mention
`allstate` without having thought to type it. Clicking a keyword lists the documents it
appears in. Four decisions, all in `src/lib/documents/keywords.ts`:

- **It owns no table, and there is no migration.** A stored ranking would be a cache of
  a cache: `doc_attachment_text` is already the disposable, rebuildable one, and a
  keyword table on top of it would need invalidating on every re-OCR, re-upload and
  delete. Three write paths that touch one table would have to remember to touch two,
  and forgetting shows up as a keyword list quietly describing documents that no longer
  say the word. Computing on read cannot go stale.
- **It tokenizes in TypeScript rather than reading FTS5's `fts5vocab`.** That was the
  first design and it loses twice. `doc_text_fts` indexes attachment bodies only, so a
  vocabulary built from it cannot see `insurance` in a document *titled* "Car
  Insurance" with no indexed files — exactly the document this screen exists to
  surface. And its vocabulary is raw: the top of that list is `the`, `and`, `for`,
  `was`, measured rather than assumed. Once the stopword filter is applied anyway, the
  vocab table has saved nothing.
- **The two counts answer different questions and both are shown.** "Appears in 7
  documents" is the default sort, because the goal here is to *find* documents. Total
  uses rides alongside: a word used 40 times across 2 documents is a letterhead, 40
  across 38 is a subject.
- **The scan is capped at `KEYWORD_SCAN_LIMIT` and says so when it binds.** Ranking
  reads every cached extraction into memory, which is nothing for a household library
  and would be the one way this screen could get slow without explaining itself in a
  library of tens of thousands of OCR'd pages. A capped run reports `scanLimited` and
  the view states the totals are a lower bound. Reaching that ceiling in practice is
  the signal to revisit `fts5vocab` with a stopword filter, not to raise the number.

- **A word can be dismissed, and the dismissal is a module setting.** The ✕ beside a
  keyword adds it to `ignored_keywords` — one comma-joined `sys_module_settings` row,
  no migration, exactly the shape the Journal's `excluded_words` uses and for the same
  reason: the list is read and written whole every time. It is a *module* setting
  rather than a per-reader one because a household's filing cabinet has one letterhead
  and one surname on every form, so the noise belongs to the library. The list layers
  on top of the shared stopword list rather than replacing it, and the ✕ on the
  **Ignored words** strip above the keyword list is how a word comes back — both halves
  on the one screen, because the module's Configuration screen is admin-gated for
  editing and a reader who can hide a word must be able to unhide it. Dismissing
  deliberately does **not** touch the search box: ignoring a word declutters a ranking,
  it does not make text unfindable.

The ranker shares its tokenizer with the Journal's Top Words through
`src/lib/shared/word-tokens.ts`. The stopword list, the three-character floor and the
comma-joined-list parsing are properties of **English and of word lists**, not of
either module, and two copies would have drifted the first time either was tuned — so
they moved to `shared/` and `journal/word-stats.ts` re-exports them under its own
names, leaving every existing Journal caller unchanged.

**A file is read once** (migration 0166). It returns to the work list only if its
bytes change — a re-upload hashes differently — and a scan OCR has already failed to
read is never retried. That is what makes **Document text indexing**, the scheduled
job in Admin → Background Tasks, safe to leave armed: a fully-indexed library makes
every later pass a no-op. It is **off by default**, runs every 6 hours, and drains up
to 25 files a pass. The pass is deliberately unthrottled per page, so a backlog of
scans can occupy the NAS for minutes; `batchSize` is the brake to lower first.

Six decisions worth knowing:

- **The file bytes are not in the database.** Files live on a configured folder on the
  NAS at `doc_<id>/<name>`; `doc_attachments` is the index to them. The same split the
  HSA receipts use, and migration 0079 recorded the cost of the alternative when it
  dropped `jrn_entry_images`. The trade is that the two can disagree — a file moved by
  hand leaves a row pointing at nothing — and that is treated as a **normal state**: the
  document still lists it and the serving route answers 404.
- **The extracted text is a cache, not content.** `doc_attachment_text` can be dropped
  and rebuilt from the files at any time — which is why migration 0165's rollback is
  safe and why the row stores the attachment's `content_hash`: if the stored hash no
  longer matches the file's, the cached text describes bytes that are gone and is
  re-extracted rather than served. Pressing OCR twice therefore costs one extraction.
- **One file per attachment, never a `.zip` on disk.** A multi-file document was
  originally specified as `doc_<id>.zip`; keeping each file separate instead is what
  lets any one of them be opened on its own, and makes an edit an add or a remove rather
  than unpack-modify-repack. **Download all** builds the archive on demand through
  `src/lib/zip`, re-applying a collision suffix because `buildZip` refuses duplicate
  entry names and two files on one document legitimately share an original name.
- **There is no date column.** Considered and dropped: a lease has a term, a warranty an
  expiry, a manual neither, so one `doc_date` would have meant something different for
  each. `created_at` records when it was filed, which is the only date the module can
  state honestly — and with no date there is no year folder, so the layout is flat.
- **Nothing is ever unlinked.** Deleting a document asks whether to delete its files,
  defaulting to **no**; even on yes the folder *moves* to `_deleted/doc_<id>_<timestamp>/`.
  The timestamp matters: deleting, re-filing and deleting again would otherwise collide,
  and `rename` onto an existing folder fails on Windows.
- **The upload ceiling is set in Admin, not here.** Per-file size and files-per-document
  live in Administration → Configuration → Application
  ([document-limits-control.tsx](src/app/(protected)/admin/configuration/application/document-limits-control.tsx)),
  because they bound what one request costs the server rather than expressing a
  preference about documents. They are stored as this module's `sys_module_settings`
  rows — the same arrangement `UploadCapControl` uses for the SQLite Browser — and the
  module's own Configuration screen shows them **read-only**, so a limit still explains
  itself where it applies. Parsing is forgiving: a blank or hand-edited nonsense value
  falls back to the default and an over-large one is clamped.

**Categories and tags each carry an uploaded icon**, the same treatment the Journal's
and Expense's taxonomy screens give theirs. The bytes sit in `doc_categories.icon_image`
/ `doc_tags.icon_image` and are served by `/api/documents/categories/<name>/icon` and
`/api/documents/tags/<name>/icon` — never inlined into a list payload, which is why
every taxonomy read names its columns and omits `icon_image` (`TAXONOMY_COLUMNS` in the
repository exists for exactly that). PNG/JPEG/WebP/GIF up to 128 KB, the same
`MAX_JOURNAL_ICON_BYTES` ceiling, enforced on the **decoded** length. Both routes gate
on holding the module, and both URLs carry a `?v=<updatedAt>` cache-buster — the route
sends `max-age=300`, so without it a replaced icon would show the old picture for five
minutes. There is no "generate from name": that is the Journal's own icon generator, and
this module has no equivalent.

The upload path is a **route handler**, not a server action
(`/api/documents/<id>/attachments`): a server action's body limit is about 1 MB and
raising it is a global change affecting every action in the app. Files are stored one at
a time and failures are collected rather than thrown, so a reader who dropped six files
and had one refused keeps the other five.

**Clips** (`clips`) — rich-text notes that stand on their own: paste an email, keep
a reference, jot something down. Four sections (Home screen, Categories & Tags,
Recycled Clips, Configuration), one library module `src/lib/clips`, fourteen `clp_`
tables from migrations 0155, 0157 and 0161. Driveable as
`npm run cli -- clips <list|show|add|pin|unpin|colour|items|tick|untick|link|delete|recycled|restore|purge|empty-bin>`.

The home screen **is** the module: it absorbed the old All Clips section, so writing,
filtering, pinning and editing all happen at `/modules/clips`. Its two tabs are
**Most Recent** (the newest few, a glance) and **All clips** (everything), seeded
from `?tab=` and defaulting to the first. The search box and the category and tag
chips sit *above* the strip and narrow both tabs together — so with a filter on,
"most recent" means the newest few matches, which the tab says out loud rather than
leaving to be discovered.

Either tab is a **board or a list**, switched with `ViewModeSwitch` and remembered per
device in `localStorage` — the same rows, two shapes, so neither is "the real one".
Both draw the same `ClipsCard` and both show the pinned band, because pinning is in
the repository's one `ORDER BY` rather than in either view.

Because the home screen is the module *root*, its `?search=`/`?category=`/`?tag=`/`?tab=`
params are parsed in [`[slug]/page.tsx`](<src/app/(protected)/modules/[slug]/page.tsx>)
as well as the section route — a filter box on a root screen is otherwise a box that
navigates to a query string nothing reads.

Seven decisions worth knowing, because each was a trap:

- **A clip's checklist is a table, not checkboxes in the body.** `sanitizeClipHtml`
  removes `<input>` with its contents and refuses `style` outright — deliberately,
  because a clip body is pasted email and a working form inside this app's origin is
  worse than one in a mail client. Storing checklists as markup would mean reopening
  that allowlist, and it would also mean rewriting the whole `content_html` column —
  potentially hundreds of kilobytes — on every tick. So an item is a row in
  `clp_clip_items` and a tick is one `UPDATE`. A clip has both a body and items.
- **A card's colour is a key, never a hex.** `clp_clips.card_color` stores `'rose'`;
  the tint is mixed from the running theme's tokens at render. A stored hex would be
  the same pink card in all eight themes, two of which are light. The keys are
  permanent, like an icon slot id — see `design.md` → *Tinted surfaces*.

- **Deleting a clip bins it; only the bin destroys it.** Migration 0161 added
  `clp_recycled_clips` and five child mirrors, built to the same pattern as the
  journal's bin (0079) — mirror tables, **not** a `deleted_at` flag on `clp_clips`.
  A flag would mean every existing read (the list, the board, the chips, the
  journal's link count, the taxonomy usage counts) had to learn to exclude binned
  rows, and one missed `WHERE` silently serves a deleted clip; a separate table
  cannot be read by accident. All six of a clip's tables are mirrored, **images
  included, bytes and all** — orphaning the rows in `clp_clip_images` instead would
  leave a deleted clip's screenshots live at `/api/clips/images/<id>`, since that
  route serves by image id alone. A sealed clip is binned sealed and comes back
  sealed. Restore aims at the clip's **original** id for the same reason
  `restoreRecycledEntries` does — see the next point.
- **A clip is never deleted by anything but a reader deleting it.** `clp_clip_links`
  points *at* a journal entry and nothing points back, so deleting the entry leaves
  an orphaned link rather than removing the supporting email someone pasted. That is
  the module's central promise and the reason the link is a table rather than a
  column on `jrn_entries`. A deleted-and-restored entry normally reconnects by
  itself: `restoreRecycledEntries` reinserts at the **original** id precisely so
  existing references survive, falling back to a fresh one only when that id is
  taken.
- **The direction is one-way, and that is what keeps the layering legal.** Clips
  knows about the Journal; `src/lib/journal` has no idea Clips exists. Every
  cross-module read is composed in the **presentation** layer — the badge counts in
  [journal-entries-panel.tsx](src/app/(protected)/modules/[slug]/journal-entries-panel.tsx)
  (a server component), and the entry picker and link resolution in
  [clips-actions.ts](src/app/(protected)/modules/[slug]/clips-actions.ts) (server
  actions, which are presentation too). Putting any of those reads in `lib/clips` or
  `lib/journal` would be the import cycle `ARCHITECTURE.md` forbids.

  Three screens carry the feature:
  **a clip's "Attached to" block**
  ([clips-link-panel.tsx](src/app/(protected)/modules/[slug]/clips-link-panel.tsx))
  lists its entries and attaches or detaches one; **the paperclip on an entry's
  Title cell** opens
  [clips-entry-clips-dialog.tsx](src/app/(protected)/modules/[slug]/clips-entry-clips-dialog.tsx),
  which lists that entry's clips (or skips straight to the viewer when there is only
  one); and the **clip viewer** hosts the first of those. A sealed clip hides its
  attachments until the password is entered — which entries a private note supports
  is itself worth not leaking.
- **Pasted markup is reduced by an allowlist, not a blocklist.** A clip is pasted
  from an email, so the sender chose the content — a genuine hostile-input boundary,
  unlike [journal-reports/sanitize.ts](src/lib/journal-reports/sanitize.ts), which
  says plainly it is defence in depth over an author's own template. Use
  `src/lib/clips/sanitize-html.ts`. `style` attributes are dropped, which is why a
  pasted email renders in this app's theme rather than the sender's.
- **Images are BLOB rows with a serving route, never base64 in the body.** The
  lesson migration 0079 recorded when it dropped `jrn_entry_images`. The route checks
  module access, not merely a session: a clip can hold a private email.
- **Encryption is shared, and there is no recovery.** The columns and the blob format
  are the Journal's (migration 0131), and the implementation is literally shared —
  `encryption.ts` was promoted to `src/lib/shared/` for this. The difference is
  ownership: a journal entry is one person's, a clip is the household's, so a
  forgotten password loses that clip **for everyone**. Taxonomy stays plaintext so a
  sealed clip is still findable; its text is not searchable while sealed.
- **A drawing is an image that remembers its strokes.** Migration 0187 added a
  nullable `drawing_json` to `clp_clip_images` (and its bin mirror). The pad
  (`DrawingPad`) rasterises to a PNG that is stored, served and binned like any
  pasted image, so the card, viewer and bin needed no new path; the strokes let the
  editor reopen it. **Editing stores a new row and repoints the body's `<img>`**
  rather than overwriting the bytes, because `/api/clips/images/<id>` is served
  `immutable` — `saveClipDrawing` does both, so the CLI and the web app agree. The
  sheet and inks are fixed colours, not tokens: a drawing is content baked into a
  PNG, and has to look the same in all eight themes. Ink keys are permanent.

The home screen opens with a **"Take a note…" bar**: the text opens the editor on the
body, the list icon opens it checklist-first with the caret in the new-item row, and
the pencil opens it on the drawing pad (saving that first drawing saves the clip and
closes the composer). A card whose clip has a drawing shows the first one as a picture.

The editor is `contentEditable` with no third-party dependency, which fixes one
real limit: it **preserves** pasted tables but cannot **edit** them. That was the
deciding trade for archival content. Authoring tables means replacing
`RichTextEditor` with TipTap, not growing it.

Narrow: sections in the shared bottom bar, nothing custom. The toolbar wraps to a
second row, the clip list is one column below `lg`, the viewer becomes a full-screen
sheet, and a table inside a clip scrolls in its own container rather than forcing the
page wide.

**Code Library** (`code-library`) — reusable code snippets, filed by language.
Three sections (Home screen, Categories & Tags, Recycled Snippets), one library
module `src/lib/code-library`, eight `cod_` tables from migrations 0178 to 0184.
Driveable as `npm run cli -- code-library <list|show|add|edit|delete|recycled|
restore|purge|empty-bin|pin|unpin|colour|labels>`.

The home screen **is** the module root, so its `?search=`/`?language=`/
`?category=`/`?tag=` params are parsed in
[`[slug]/page.tsx`](<src/app/(protected)/modules/[slug]/page.tsx>) as well as the
section route — a filter box on a root screen is otherwise a box that navigates
to a query string nothing reads. Three of those four names are shared with Clips
and the Document Library on purpose: all three modules filter a list by the same
ideas, and a third spelling only makes a URL harder to read. `language` is this
module's own, because a language is a column on the snippet rather than a
taxonomy row.

**Why it is not a Clips feature.** Clips already has categories, tags, a bin and
encryption, and reusing it was the first thing considered. It was rejected on the
storage format. `clp_clips.content_html` holds **sanitized HTML**, because a clip
is pasted email and `sanitizeClipHtml` is a real hostile-input boundary. Code
wants verbatim text, and four separate problems all fall out of that one mismatch:
a pasted snippet loses its indentation (HTML collapses whitespace runs), the clip
editor has no way to mark a code block, highlighting is impossible because the
sanitizer drops every `class` by design, and a `LIKE` search over entity-escaped
HTML can never match `List<string>` or `a && b`. `cod_snippets.code` is plain
`TEXT`, which removes all four at once and leaves the clip sanitizer untouched —
the alternative was widening a security boundary so a `<pre>` could carry
`class="language-py"`. The full argument is in
`migrations/0178_create_code_library.md`.

Sixteen decisions worth knowing:

- **The body is verbatim and nothing escapes it on the way in.** A reader must get
  back exactly the bytes they pasted — that round-trip is the module's purpose.
  The presentation layer escapes on output: the home view renders the preview in a
  `<pre>` as a React child, and **nothing here may use
  `dangerouslySetInnerHTML`**, which would hand a snippet containing markup
  straight to the browser.
- **`language` is a column, not a tag.** The highlighter has to map it to a
  grammar and a free-text tag cannot be relied on for that. The closed list is
  `SNIPPET_LANGUAGES` in `src/lib/code-library/schema.ts`. Unlike an icon slot id
  or a card-colour key these are **not** permanent: `toSnippetLanguage` degrades
  an unrecognised stored value to `text`, so dropping a language later leaves its
  snippets readable rather than orphaning them.
- **Delete has only ever meant "move to the bin".** The bin (migration 0183) was
  built *before* delete existed, deliberately — a delete shipped first would have
  been permanent in a module with no undo of any kind. Mirror tables, not a
  `deleted_at` flag, for the reason 0161 and 0079 both record: a flag means every
  existing read has to learn to exclude binned rows and one missed `WHERE`
  silently serves a deleted snippet. All three of a snippet's tables are
  mirrored, so a restore brings its labels back too, and restore aims at the
  **original id**. The pairing mirrors key on the *bin row's* id, not the
  snippet's, because the same snippet can be binned, restored and binned again.
  The CLI's `purge` names a bin row rather than a snippet, so a mistyped id
  cannot destroy something still in the library.
- **Sealing reuses the Journal's encryption and is not reachable from the CLI.**
  Columns and blob format are migration 0131's, and `encryption.ts` is the shared
  module this is the third caller of. Title and body are separate blobs under one
  password, each with its own salt and IV. The taxonomy and the language stay
  plaintext so a sealed snippet is still findable. Opening one **does not unseal
  it** — the plaintext is returned, shown and dropped; unsealing is a separate
  act. A sealed card hides Copy and Edit: there is no plaintext to copy, and an
  editor opened on a blank body would save that blankness over the ciphertext.
  No CLI path, because encrypting from a command line puts the password in shell
  history, and a forgotten one loses the snippet for everyone with no recovery.
- **`notes` is not part of `code`.** The body has to stay copy-pasteable
  verbatim; an explanation commented into it would be pasted into a terminal
  every time. `source_url` is `http(s)`-only and checked in the schema — the
  field renders as a link, so `javascript:` would be a script vector in this
  app's own origin, the same check `sanitizeClipHtml` makes on an `href`.
- **The editor is a `<textarea>` in a `Modal`, never `RichTextEditor`.** A
  contentEditable would reintroduce the collapsed indentation and stray markup
  this module exists to avoid. `spellCheck`, `autoCorrect` and `autoCapitalize`
  are all off on the body: a browser "correcting" an identifier would silently
  change the snippet. The list stays a **server** component and the dialog is the
  only client island on the screen.
- **The list projection carries the whole body, for Copy alone.** `SnippetSummary`
  holds `preview` *and* `code`. The exception is deliberate: copying is the
  module's primary action, and a Copy button that fetches first must `await`
  before writing to the clipboard, which can spend the browser's user-gesture
  window and makes the button fail on Safari while working everywhere else.
  Holding the text means the write happens inside the click. The cost is that a
  list sends every body to the page — nothing for tens of small snippets, and if
  this ever holds hundreds of large files the answer is to prefetch on hover, not
  to make the common case unreliable.
- **Edit still fetches.** It needs the body only after a deliberate click, and
  `getSnippetAction` reads it fresh — so the editor cannot save a stale copy of a
  snippet changed in another tab. Handing it the card's *preview* would be the
  real hazard: it would save the truncation over the real snippet.
- **Three filing axes, not one.** A `language` says what a snippet is written in
  (a column), a category says what kind of thing it is, and a tag says what it is
  about (both `cod_` taxonomy tables, migration 0180). Collapsing them into one
  list would make "every Python snippet about Docker" unaskable. Filtering is
  **AND** across all of them, via `HAVING COUNT(DISTINCT …)` over the pairings —
  an `IN` alone would quietly mean either.
- **Typing a label creates it.** `replacePairings` inserts any category or tag
  that does not exist yet, so the editor's comma-separated boxes file the snippet
  *and* grow the vocabulary. Categories & Tags is for tidying up afterwards —
  renaming (which rewrites every pairing, because the name is the key) and
  retiring. Deleting a word unfiles the snippets carrying it and leaves the
  snippets alone; the count beside it says how many that will be.
- **Pinning is shared and lives in the repository's one `ORDER BY`.** There is no
  per-user snippet, so there is no per-user pin. The home screen splits the band
  in the *view*, from rows the repository already ordered — splitting in SQL
  would let the two halves sort differently. A save from the editor never touches
  `is_pinned`, so an edit in one tab cannot undo a pin made in another.
- **Highlighting is a tokenizer in `src/lib/`, not Prism.** Two reasons. The repo
  already hand-rolls both sanitizers rather than taking DOMPurify, because
  `src/lib/` must run under the CLI and Vitest with no browser — and the same
  constraint pays off here, because a server-side tokenizer means a highlighted
  snippet is plain server-rendered markup with no client island and no flash.
  The second reason is blunter: `npm install` cannot add a dependency to this
  project at all right now (`@types/node@^20` against `vitest@^5`'s
  `^22 || >=24`, ERESOLVE on any install). `highlight.ts` is not a parser and
  will mislabel what a parser would get right; the invariant that keeps that
  cosmetic is that **concatenating every token reproduces the input exactly**,
  asserted over every fixture.
- **The code colours are derived, never chosen.** `deriveCodeTokens` rotates the
  running theme's accent hue per role and walks lightness until each clears WCAG
  AA against that theme's paper. No shipped editor palette could work: a theme
  here is nine colours, admins create new ones at runtime, and two built-ins are
  light. `contrast.ts` is warn-only by design, but this is the one case that must
  *enforce* — nobody picks these, so there is nobody to warn.
- **The card tint is a key and the palette is shared.** `TINT_COLORS` from
  `src/lib/shared/tint.ts`, the same six Clips uses, and the CSS classes are
  literally Clips' (`.clip-tint-*`) because those rules are generic and only the
  name says "clip". The keys are permanent — see `migrations/0182`.
- **Board or list is a device preference, not a URL.** It lives in
  `localStorage`, unlike every filter on this screen: a link to a filtered
  library should open in whichever shape the person following it prefers. One
  switch sits above both bands, so the pinned band and the rest cannot disagree
  about their own shape.
- **The icon namespace is `code_library`, not the slug.** `sectionSlotId` replaces
  hyphens in the *section* id but not in the namespace, so passing `code-library`
  would mint `code-library_section_main` — a hyphen in an id every other module
  spells with underscores. `CODE_LIBRARY_ICON_NAMESPACE` is the one declaration,
  and `slots.test.ts` asserts the two agree.

Narrow: sections in the shared bottom bar, nothing custom. The card header is
`flex-wrap`, so the language and line count drop onto their own line whenever the
title leaves them no room — no breakpoint involved, which means a long title wraps
on a desktop too. A long line of code scrolls inside its own `<pre>` rather than
forcing the page wide.


### Icons

`icon` must be one of `MODULE_ICON_NAMES` in
[src/lib/modules/icon-names.ts](src/lib/modules/icon-names.ts): `building`,
`home`, `briefcase`, `wallet`, `chart`, `folder`, `shield`, `heart`, `book`,
`tool`, `journal`, `roster`, `music`, `game`, `photo`, `household`, `classroom`.

**Prefer the closest existing fit.** Adding a concept is not a one-line change: it
has to be drawn by hand for the "classic" set *and* named in `TREE_CAND`-style
candidate maps for all 12 sets in `scripts/gen-icon-glyphs.mjs`, or the generator
fails — a missing module glyph is fatal there by design, since the toolbar has no
other artwork to fall back on. Reach for a new concept only when two modules would
otherwise share one glyph and the collision is confusing: that's what happened with
Journal and Attendance, which both sat on `book` until
`migrations/0050_journal_and_roster_module_icons.md` split them into `journal` (a
bound journal with a quill) and `roster` (a class register). It happened again with
Music Library, which borrowed `heart` from `0053` until
`migrations/0055_music_library_music_icon.md` added `music` (a beamed pair of eighth
notes) — worth reading as the worked example of what a new concept costs. Picture
Gallery repeated the pattern exactly: `heart` from `0084`, then `photo` in
`migrations/0085_picture_gallery_photo_icon.md`.

Both follow-ups scope their `UPDATE` by slug **and** by the old icon value, so a
module whose icon an admin has already changed by hand is left alone.

**Changing which of those names a module uses is an admin action, not a migration.**
Admin → Configuration → Module Configuration carries a glyph grid per module
(`ModuleIconControl`), which writes through `setModuleIcon` and saves on pick rather
than on the page's Save button — the same trade the carousel graphic makes, and for
the same reason: this one value draws the rail, the home grid and the admin card, so
an unsaved choice would leave them disagreeing. The grid previews in whichever icon
set is active under Display Settings → Icons. The same control also takes an
**uploaded icon**, which overrides the grid entirely — see *A custom uploaded icon*
below.

Two things that still belong in a migration. **Seeding a new module's icon** — that's
part of its `INSERT`. And **retiring a name from `MODULE_ICON_NAMES`**, which has to
move any row still on it (`UPDATE sys_modules`, scoped by slug *and* by the old value
so it doesn't stomp a hand-picked choice). Keep `DEFAULT_MODULES` in step either way:
it is what "Reset to Default" writes, so a default left stale will put the old icon
back over an admin's pick.

### A custom uploaded icon

The seventeen names are a closed list, and adding one is expensive (above). So a
module can also carry **uploaded artwork**, which replaces its glyph everywhere:
migration 0150 added `custom_icon`, `custom_icon_mime_type`, `custom_icon_svg`,
`custom_icon_width` and `custom_icon_height` to `sys_modules`.

It is uploaded in the same control as the glyph grid — Admin → Configuration →
Module Configuration, under a divider reading *"Or upload your own"* — because it
answers the same question. While an upload exists the grid dims and is ignored;
**Remove** drops back to the picked glyph, which is never overwritten.

**SVG and raster behave differently and the control says so.** An SVG is stored
as sanitized inner markup and inlined by `ModuleIcon`, so it inherits
`currentColor` and still goes brass in an active nav row. A raster is normalised
to a 256px PNG (`normalizeIconImage`, the same pipeline slot overrides use),
served from `/api/modules/<slug>/icon`, and **never tints** — it keeps its own
colours while the label beside it changes.

**Why this is not an icon slot.** The obvious objection, since `ICON_SLOTS`
already does "replace one icon with an upload". `slots.ts` rules this case out in
its own header: a module's icon is *already* user-configurable, and a slot would
be a second, competing way to set one value. More practically, a module's icon is
not one position — it is one value drawn in nine of them, so slotting it would
mean nine ids and nine uploads per module. It is also **not keyed by icon set**,
unlike a slot override: a module's icon is its identity rather than a note in a
visual style, so switching sets leaves an upload alone.

**How it reaches the nine call sites.** `ModuleIcon` gained an optional `slug`
prop and resolves, in order: the module's upload → the active set's glyph for
`name` → the hand-drawn classic glyph. The last two are what it always did, so a
module with no upload renders exactly as before and omitting `slug` keeps the old
behaviour outright.

The upload itself comes from `ModuleCustomIconProvider`
([src/components/module-icon-context.tsx](src/components/module-icon-context.tsx)),
mounted in the `(protected)` layout beside the other chrome providers and keyed by
slug — a context rather than a prop because those nine positions are fed by eleven
module shells plus the home and admin layouts, and threading two more fields
through all of them would have been ~25 edits carrying one value that is identical
everywhere, with a silently-missing icon as the failure mode for every future nav.
Pass `slug` wherever the icon stands for *that module*; omit it where the icon is a
sample (the glyph grid) or a slot's default concept.

**The payload never rides on an ordinary module read.** `MODULE_COLUMNS` selects
`custom_icon IS NOT NULL` and `custom_icon_svg IS NOT NULL`, nothing more — the
domain `Module` carries `hasCustomIcon` and `customIconKind`. The markup comes
from `listCustomIcons()`, one query per authenticated render that returns no rows
until somebody uploads something; the bytes come from the serving route alone.
`sys_modules` is read on every page, so this is the same obligation migration 0040
spelled out for the carousel image, and it applies with the same force.

**A reset does not clear an upload.** `resetToDefaults` upserts by slug and lists
only the seeded columns, so a reset restores a module's name, description,
visibility and glyph *name* while leaving uploaded artwork alone — exactly as it
already treats the carousel image. The Remove button is the only thing that
clears one.

Section icons in a tree nav are a **different, larger set**, resolved by
`TreeIcon` ([src/components/tree-icons.tsx](src/components/tree-icons.tsx)) and
keyed by plain strings — `grid`, `users`, `classroom`, `chart`, `gear`. Don't
confuse the two lists.

**`classroom` is in both lists, as two different drawings.** The module concept is a
schoolhouse (a building); the tree concept is a presentation board. That is legal —
`photo`, `chart`, `shield` and `heart` already span both registries — and the two never
resolve against each other: a module's `icon` is looked up only in `MODULE_ICON_GLYPHS`
and a section's concept only in `TREE_ICON_GLYPHS`. It matters because both render in
the *same* Classroom nav, the module header above its own sections, so the pair were
deliberately drawn as different subjects rather than two takes on one. `roster` (a class
register) remains a separate module concept again, and is what Classroom shipped on.

### Icon slots — replacing the icon in one specific place

The two lists above are keyed by *concept*, and a concept is shared: `quote` is used by
the home screen's Daily Quote card **and** by a Journal nav section, so "change the quote
icon" would necessarily change both. A **slot** is the way to change just one of them.

A slot is a code-registered id for one icon *position*
(`homescreen_card_daily_quote`) that declares a default concept (`quote`).
[`ICON_SLOTS`](src/lib/icons/slots.ts) is the registry — and the only queryable map of
where this app shows icons, which is what lets **Admin → Display Settings → Icons** list
positions rather than making an admin guess at concept names. Resolution runs:

```
override for (slot, active set)  →  the active set's glyph for defaultConcept  →  hand-drawn fallback
```

The last two steps are what already happened, so **a slot nobody has overridden renders
exactly as before.** Adopting a slot at a call site is therefore a safe one-line change:
add the registry entry, then swap `<TreeIcon name="quote" …>` for
`<SlotIcon slot={QUOTE_SLOT} …>`.

Every slot also carries a **`where`** field — the click path to the icon in plain English
("Home screen → the Daily Quote card header, immediately left of the title"). It is shown
under each row in the admin list, and it is load-bearing rather than decoration: `label`
alone is ambiguous once there are fifty-odd positions, because all five modules have a
"Dashboard" section and two admin entries share the `palette` glyph.

**233 positions are registered and all 233 are wired up** — every module's section nav,
the whole Admin nav, and the home screen's Daily Quote, Photo of the Day, Random Photo
and MyHomeBase Control Center cards. (The figure quoted here was 86 for several releases after the section
navs landed; it is a count of `ICON_SLOTS`, so check it rather than trusting it.) A slot that is registered but not yet converted at its call site would be
inert (it appears in the admin list and accepts an upload, yet the screen keeps
rendering the default concept); the `wired` flag on the slot drives that note in each
row, and there are currently none in that state.

### Two adoption patterns

**A named call site** — swap `<TreeIcon name="quote" …>` for `<SlotIcon slot={SLOT} …>`,
where `SLOT` comes from `getIconSlot("…")` at module scope. This is how the Daily Quote
card works, and how the remaining card headers should be done.

**A data-driven nav** — `SectionPanel` renders all six navs from `*_SECTION_ICONS` maps and
`adminNav`, so there is no call site to name a slot at. Instead the shell passes
`iconNamespace="expense"` and the panel derives the slot with
`sectionSlotId(namespace, node.id)`. That is why 51 section icons became replaceable
through **one** change in `section-panel.tsx` rather than 51 edits.

The derivation is why slot ids for a section must equal `<namespace>_section_<slug>` with
hyphens turned to underscores — Expense's slugs are kebab (`meta-data`), as are all of
`adminNav`'s. A mismatch doesn't throw; it silently stops matching the override, so
`slots.test.ts` enumerates every real section slug and asserts each resolves.

There are three derivations now, one per surface, kept as separate functions so each id
shape stays independently greppable: `sectionSlotId` (nav sections), `tabSlotId` (the
Music Library view tabs) and `gameSlotId` (the six Arcade game cards, keyed on
`GAME_CATALOGUE`). The games test reads the catalogue directly rather than a hardcoded
list, so **adding a game fails `slots.test.ts` until it has a slot** — the failure mode
is a card with no icon, which is easy to miss in review.

One wrinkle worth knowing: `games_card_arrow_clearing_hard` carries a `-hard` suffix for
difficulties that no longer exist. The catalogue key kept it because renaming would
orphan every score posted against it, and the slot id inherits it because renaming
*that* would orphan an uploaded icon. Both are permanent for the same reason.

**What does not get a slot:** row actions (pencil, trash, refresh) and state glyphs
(`star` vs `star-filled`, `heart` vs `heart-filled`). Those are buttons and states rather than places — the same line
`ALWAYS_CLASSIC` already draws in `tree-icons.tsx`. Full reasoning, including why uploaded
SVG is sanitized rather than stored verbatim, is in
`migrations/0066_create_icon_slot_overrides.md`.

### Carousel image

Optional per-module artwork on the home carousel, stored as a `BLOB` on
`sys_modules` (migration 0040) and served by its own route. Domain code sees only
`hasCarouselImage`, never the bytes — `sys_modules` is read on every
authenticated page, so a `SELECT *` here would ship a megabyte per render. Rules
in `coding-guide.md` → *Per-row images*.

### Background picture

Optional, per module, and **already built** — don't write a second one. A picture
uploaded from the module's own configuration screen sits behind every section of
that module. Stored in `sys_module_texture`, keyed by slug (migration 0064), with
opacity / cover-or-tile / blur alongside it. The **Music Library** is the only
user today (*Configuration → Appearance*).

**Most modules need none of this.** Since migration 0116 there is an app-wide
texture (*Administration → Configuration → App Texture*) that already covers every
screen, and since 0117 every module already has a background picker in
*Administration → Configuration → Module Configuration* — it can inherit the app
texture, point at any picture in the library, or show nothing at all, with **no
code at all**. Every shell is already wired for those three.

Uploading a picture *of its own* — the `own` mode — is the only case that needs
new code, and it is only worth it when a module needs tuning no library picture
can give it.

To give a module its **own uploaded** picture (the Music Library's case):

1. **Nothing in the shell.** `ModuleShell` resolves all four modes and emits the
   wrapper for every module (`moduleTextureLayer` in `lib/app-texture`), so a
   brand-new shell gets it by being a `ModuleShell` wrapper.
2. Add three actions to that module's actions file, mirroring the
   `saveMusicTextureImageAction` / `remove…` / `saveMusicTextureSettingsAction`
   trio, and gate them the way the rest of *that screen* is gated.
3. Reuse the UI: `music-texture-control.tsx` is route-local by design. A **second**
   module wanting its own upload is the point to promote it into `src/components/`
   with the slug and copy as props — see `components.md` → *Ask before creating*.
4. Nothing to do for the picker: *Module Configuration* lists every module, and
   the `own` radio appears by itself once that module has bytes in its row.

No migration, no new table: the table is keyed by slug and takes any module. Domain
code sees only `hasImage`, never the bytes; the BLOB is read by
`GET /api/modules/[slug]/texture` alone. Precedence between the two sources lives in
`src/lib/app-texture/` and nowhere else — neither texture module knows about the
other. Design constraints (why the layer wraps section content and not the nav, why
opacity defaults low, where each layer is emitted) are in `design.md` →
*The one sanctioned exception*.

### Floating components

Which components may **float over the page** — a small image in a corner that opens into
a window card — is configured from **Administration → Display Settings → Floating
Components** and stored as the single `floating_enabled` app setting.
`src/lib/floating` owns the registry, the encoding and the state rules; the screens only
present. The Floating Clock is the first one.

Unlike the home screen layout above, this setting is **half global and half per-user**,
and the split is the design rather than an inconsistency:

- **Which components exist** is one app-wide value an admin sets, exactly like
  `home_widgets` beside it. Unticking one takes it off every screen at once, including
  for someone who has it open — `effectiveState` makes disabled win.
- **Whether *my* clock is open, parked in the corner, or closed** is per-user, one
  `usr_preferences` row per component (migration 0044), chosen on **Account → Floating
  Components**.

The per-user half has to live on a page every reader can reach. Closing a floating
component is deliberately final — it closes the window *and* dismisses the component —
so Account is the only route by which a non-admin gets a closed one back; an admin-only
control would mean a non-admin who closed their clock had lost it for good. Re-enabling
a component restores what each reader last had rather than resetting everyone, because
disabling never rewrites their row.

**Three components are registered today**, and each adds a kind of state the one before
it didn't have:

| Id | What it is | Minimizes to | Its own storage |
|---|---|---|---|
| `clock` | The clock, digital or analog, with the date/weekday/weather toggles it shares with the home screen card | A live analog dial | none — preferences only |
| `calculator` | A scientific calculator with a 50-row history tape | **The last result** | `sys_calculator_history` (migration 0095) |
| `scratchpad` | A notepad with a tab per note category; notes autosave as you type | **The open tab and its note count** | `sys_scratchpad_categories` + `sys_scratchpad_notes` (migration 0096) |

**No migration, no new table** for either half of the enable/open setting: one
`sys_app_settings` row and key/value user preferences. A component's *own* data is a
separate question — the clock needs none, while the calculator's tape is a growing,
ordered, capped list, which is a table's job. One trap if you add another app-wide setting this way —
`updateSettings` is a plain `UPDATE` and cannot create a missing row, so
`setEnabledFloating` writes through the repository's upserting `setValue`. Full recipe
for adding a component, and the layout rules that keep a puck off the music player's, in
`coding-guide.md` → *The floating layer* and `design.md` → *The floating layer*.

The Scratchpad is the case where a component brings **its own configuration screen**, and
it is worth separating the two questions it answers. Whether the Scratchpad exists at all
is still the one `floating_enabled` row above; **which tabs it has** is household
structure with its own table and its own screen, at **Administration → Display Settings
→ Scratchpad Categories**. Its notes, by contrast, are per-reader. So a new floating
component with configuration of its own should put that configuration where its *data*
belongs rather than trying to encode it into the enable setting — and should split its
ports along the ownership line, which is what keeps the admin screen structurally unable
to read anybody's notes.

### Home screen cards

Which cards the home screen draws, and in what order, is configured from
**Administration → Display Settings → Dashboard Widgets** and stored as the single
`home_widgets` app setting (migration 0067). `src/lib/home-dashboard` owns the catalogue
and the encoding; the screen and `src/app/(protected)/page.tsx` only present.

The layout is **global** — one value for the whole install, like `color_theme` beside
it, so an admin arranges the home screen for everyone. `resolveHomeWidgets` takes a
plain string rather than a settings array precisely so a later move to a per-user layout
(`sys_user_preferences`, migration 0044) would touch only the route layer.

Four things worth knowing before touching it:

- **Visibility is an AND with each card's own condition, never an override.** Ticking
  Stock Daily Glance cannot conjure positions, and Daily Quote still needs a quote. The
  home screen keeps every guard it had; a tick can only ever *take a card away*.
- **Two of the things the home screen renders are deliberately not in the catalogue**
  — the one-shot deployment message (it clears itself once acknowledged, so a permanent
  "hide" would configure something already gone) and the failed sign-in alert (a
  security signal, shown only to admins while failures are unreviewed). Neither is a
  card you arrange.
- **A hidden card skips its own fetch.** The layout is read before any card data, so an
  unticked Daily Glance reads no positions. Hiding a card makes the page cheaper, not
  just quieter. (The clearest case used to be Random Photo, whose directory listings
  over the photo share an untick skipped entirely — that card has since moved to the
  Picture Gallery module, migration 0084.)
- **Spacing is positional, not per-card.** The carousel used to be first and carried no
  top margin while the others hardcoded `mt-8`. Once any card can be first, the gap has
  to follow position — and it follows the first *drawn* card, not the first ticked one,
  because a ticked-but-empty card would otherwise leave a stray gap at the top.

**The MyHomeBase Control Center card (id `systems`) groups the modules.** It draws one panel per *system* — Money,
Journal & Notes, Household, Media, Classroom, Workbench, and "Everything else" for
anything the grouping has not been taught about. That registry is
`src/lib/home-systems`, and it is **code, not data**: there is no table, no migration
and no admin screen, because which modules belong together is editorial judgement
rather than a household setting. Two things follow for anyone adding a module:

- **You do not have to touch it.** An unclaimed slug falls into "Everything else", so
  a new module appears on the home screen the day it is registered. Filing it under
  its real system is a one-line edit to `HOME_SYSTEMS` whenever you get to it.
- **A panel's colour is a tint key** from the shared palette (`@/lib/shared/tint`),
  mixed into the theme's tokens by `.clip-tint` — never a literal colour. The
  catch-all panel takes `""`, the plain surface. design.md → *Tinted surfaces*.

Adding a card: append its id to `HOME_WIDGET_IDS`, give it `HOME_WIDGET_INFO` copy, and
add a `case` to the switch in `page.tsx`. **No migration** — `resolveHomeWidgets`
inserts an id missing from a saved layout at its catalogue position (not appended, which
is the bug `stock-dashboard` shipped once) and drops an id that is no longer a card.

Not to be confused with the **Investments** module's own dashboard widgets
(`src/lib/stock-dashboard`), which are a different catalogue stored as a *module*
setting and configured from that module's Configuration section.

## Creating a new module

Plan first and wait for approval — `CLAUDE.md` requires it for any multi-file
change, and a module is the largest one there is. The plan must name the files,
the migration number and 3-letter prefix, any third-party dependency and whether
it's free, and the open questions.

Then work in this order. Bottom-up, because each step compiles against the one
below it.

### 1. Pick the slug, names, and prefix

- **Slug** — lowercase kebab-case, the URL segment. Permanent in practice:
  it's in bookmarks, in `DEFAULT_MODULES`, and hardcoded as a constant in the
  route files. Rename only with a migration — `stock-etfs` -> `investments` in
  migration 0108 is the worked example, and worth reading before attempting
  another. Three tables persist a slug (`sys_modules`, `sys_module_texture`,
  and `favorite_module_slug` in `sys_user_preferences`), and the constant is
  duplicated across ~16 server-action files where a miss does not break a
  layout — it makes that one action throw, and only when someone uses it.
- **Short and long name, description** — admin-editable later, so getting them
  perfect now doesn't matter much.
- **Sequence** — next unused integer. Ordering on the home grid; admin-editable.
- **Table prefix** — a new lowercase 3-letter namespace, not an abbreviation of a
  word. Check it against the table in `coding-guide.md`, and don't reuse `rei_`.

### 2. The library module — `src/lib/<name>/`

All logic lives here. Nothing in this folder may import `react` or `next`.
Mirror [src/lib/attendance/](src/lib/attendance/):

| File | Holds |
|---|---|
| `types.ts` | Domain types. No zod, no SQL. |
| `schema.ts` | The zod schemas that validate boundary input, plus their inferred types. |
| `ports.ts` | The `…Repository` interface the use-cases depend on — not a database. |
| `repository.ts` | The `Sqlite…Repository` implementation. The only file that knows SQL. |
| `<name>.ts` | The use-cases: functions taking data and returning data. |
| `<name>.test.ts` | Colocated Vitest, success **and** failure paths, against a fake repository. |
| `settings.ts` | Only if the module needs preferences — see step 6. |
| `index.ts` | The front door. Everything outside imports from here and nowhere else. |

### 3. The migration

Two files in [migrations/](migrations/), same number, next in sequence:

- `NNNN_create_<thing>.sql` — the module's tables, each named `<prefix>_<thing>`
  with `snake_case` columns. Read `coding-guide.md` first for the traps that have
  already cost time here: never put a date column in a unique index; a primary-key
  change means a full rebuild; a settings value is blank, never `NULL`.
- `NNNN_create_<thing>.md` — the log: what changed and *why*, including the
  reasoning behind anything unobvious. These logs are load-bearing documentation,
  not a formality.

Then a **separate, later-numbered** seed pair registering the module itself, like
[migrations/0048_seed_attendance_module.sql](migrations/0048_seed_attendance_module.sql):

```sql
INSERT INTO sys_modules (slug, short_name, long_name, description, sequence, is_visible, icon)
VALUES ('<slug>', '<Short>', '<Long>', '<Description>', <seq>, 1, '<icon>');
```

### 4. Register in `DEFAULT_MODULES`

Add the same values to
[src/lib/modules/defaults.ts](src/lib/modules/defaults.ts). **This is not
optional and not a duplicate to be tidied away**: the seed migration builds a
fresh database, and `DEFAULT_MODULES` is what admin "Reset to Default" restores
the table from. A module missing here vanishes the first time anyone resets. The
file says so at the top — keep both in sync, and update its comment to name your
new seed migration.

### 5. Wire the repository

Add one line to `deps` in [src/lib/wiring.ts](src/lib/wiring.ts):

```ts
<name>Repo: new Sqlite<Name>Repository(db),
```

This is the composition root. A presentation file must never construct a
repository itself.

### 6. Module settings — only if needed

Preferences go in `sys_module_settings` as key/value rows, not in a new table.
Add a `settings.ts` to the library module with a `…_SETTING_KEYS` map, a typed
`…Settings` interface, a `resolve…Settings(rows)` parser, and a
`…SettingsToEntries` writer — [src/lib/attendance/settings.ts](src/lib/attendance/settings.ts)
is the pattern. Parsing must be **forgiving**: a settings row can outlive the
thing it names, so a stale id is "not set", never a thrown error.

**If the setting arms a background job, its switch and interval belong in
Administration → Background Tasks, not on the module's own screen.** The rows still
live in `sys_module_settings` under the module — only the controls move. Two reasons,
both learned the hard way: three schedulers configured in three places left nobody
able to answer "is anything actually running?", and a switch shown apart from the
last-run record can be flipped on with no way to see it did nothing. Keep the job's
*configuration* (a watched folder, a threshold) with the module, and have the admin
card show those preconditions read-only so an armed-but-inert job explains itself.
Register the job in `JOB_DESCRIPTORS`
([src/lib/scheduled-jobs/types.ts](src/lib/scheduled-jobs/types.ts)) and stamp each
pass through `ScheduledRunRepository` — the screen and the CLI both iterate that list,
so a new job needs no new UI.

### 7. Sections and the nav

Skip this whole step for a single-screen module — that's a legitimate shape.
Every module currently shipping has a nav, though: CSV Analysis was the last
single-screen one and gained Dashboard + Configuration (and later Custom Views).

Otherwise, these files under
[src/app/(protected)/modules/[slug]/](src/app/(protected)/modules/[slug]/),
named `<module>-*`:

- **`<module>-sections.ts`** — the section list `as const`, its type, an
  `is<Module>Section()` guard, a `…_SECTION_INFO` record of label + description,
  a `…_SECTION_ICONS` record, and a `…SectionHref()` helper where `main` maps to
  the module root and everything else to a child route. **Not** a `"use client"`
  file: server components read these as real values, and a client module would
  hand them client-reference proxies instead, so `INFO[section]` would come back
  `undefined`. This has bitten before — the comment at the top of
  [classroom-sections.ts](src/app/(protected)/modules/[slug]/classroom-sections.ts)
  records it.
- **`<module>-section.tsx`** — a **server** component. Reads `deps`, loads only
  the data the requested section needs, renders `SectionLayout` with the heading,
  a `CollapsibleCard` of instructions, and the section body. Views get plain
  data, never `deps`.

There is **no central nav picker to register with** — an earlier version of this
document pointed at a `section-layout.tsx`, which does not exist. Each module's
`<module>-section.tsx` renders its own shell directly (see
[csv-section.tsx](src/app/(protected)/modules/[slug]/csv-section.tsx)), and the shell
hands `sections` to `OneScreenShell`, which draws the spin-out menu and the tab bar.
Nor is a `<module>-nav.tsx` needed: no module ships one, because the menu and tabs are
data-driven from the list above.

**Every module is one-screen, and a new one is built that way from the start.** The
full recipe for this step is [`new_module_ui.md`](new_module_ui.md) → *§7 Building a
new module*; the props are in its §1a. In short:

1. **`sections` feeds the menu and the tabs**, and also the tree, the breadcrumb and
   the compact bar on the two-tier screens (Home, Admin), through step 2.
2. **Register the module in
   [`module-sections.ts`](src/app/(protected)/module-sections.ts)** — one entry in
   `SECTION_BUILDERS`, keyed by the module's `sys_modules` slug. That is what puts it
   in the desktop navigation tree. A module with no entry still renders, as a heading
   that expands to nothing: obviously unfinished rather than invisible, which is the
   intended failure.
3. **Write the module's `*-shell.tsx` as an `OneScreenShell` wrapper**
   ([one-screen-shell.tsx](src/app/(protected)/one-screen-shell.tsx)). A shell supplies
   `slug`, `fallbackName`, `fallbackIcon`, `iconNamespace`, a `sections` builder, and
   `editorRoutes` / `openerSections` when it has editors or form sections. The reader,
   the module row and the texture are `OneScreenShell`'s. Copy
   [documents-shell.tsx](src/app/(protected)/modules/[slug]/documents-shell.tsx) (flat,
   with editor tabs), [expense-shell.tsx](src/app/(protected)/modules/[slug]/expense-shell.tsx)
   (flat),
   [video-library-shell.tsx](src/app/(protected)/modules/[slug]/video-library-shell.tsx)
   (grouped) or [journal-shell.tsx](src/app/(protected)/modules/[slug]/journal-shell.tsx)
   (grouped, with ungrouped sections and record-page tabs). **Never write a new
   `ModuleShell` wrapper**: `ModuleShell` / `TwoTierShell` now serve only Home and
   Admin.

So:

- **Never** add a `fixed` bar, a bottom tab row, or a compact-only nav component
  to a module. The menu and the tab bar are its navigation, and the bottom edge
  belongs to the music player, which publishes its height; a hand-rolled bar lands
  on top of it. This is the single most likely way to break a phone layout here.
- **Group with `children`** when a module has more than ~9 sections (`main`
  excluded). Each group becomes one column of the spin-out menu, and a heading in the
  tree on Home and Admin. A group heading needs no `href` and isn't a destination.
  See `new_module_ui.md` §3.
- **Write the `main` screen to the rules** in `new_module_ui.md` §8: no heading, and
  it still opens on an Instruction card or a small intro card.
- **Say how it behaves narrow** when you ship the module, per design.md. For a
  module that only declares sections, "the one-screen menu drops straight down and the
  tabs scroll sideways, nothing custom" is the whole answer, and it's the one you want
  to be able to give.

**Then register the section icon slots.** Add one `ICON_SLOTS` entry per section (and
per group heading) in [src/lib/icons/slots.ts](src/lib/icons/slots.ts), with the id
derived as `<ns>_section_<section>` (hyphens → underscores), and pass
`iconNamespace="<ns>"` to `OneScreenShell` in the module's shell. That is the whole
wiring: the menu and the tabs derive the rest, so there is nothing per-section to edit.
Extend the section list in `src/lib/icons/slots.test.ts` so a later rename can't
silently orphan an override.

**Propose the ids and labels first and wait for confirmation** — they are user-facing
and permanent. See `coding-guide.md` → *Propose the labels — don't invent them
silently* for the table to present.

**Joining a navigation folder.** To put a module under an existing folder (Media
Center), add its slug to that folder's `moduleSlugs` in `MODULE_FOLDERS`
(`src/lib/navigation/folders.ts`). Nothing else changes: the tree, the top tabs, the
phone module list and the Home cards all group from that one list. See design.md →
*The tree* for when a new folder is warranted.

### 8. The routes

Both route files dispatch on the slug, and both need editing:

- [page.tsx](src/app/(protected)/modules/[slug]/page.tsx) — the module root. Add
  a slug constant and a branch in `ModuleBody` returning your section shell with
  `section="main"`. Without this the module renders the "Coming soon"
  placeholder.
- [[section]/page.tsx](src/app/(protected)/modules/[slug]/[section]/page.tsx) —
  every child route. Add a branch to `renderSection` gated on **both** the slug
  and your own `is<Module>Section(section)`. The double gate is deliberate: it
  stops one module's section name resolving under another module's slug, which
  would render a nav pointing at routes that don't exist.

Sections live under the dynamic `[slug]` segment on purpose. A static `expense/`
folder would shadow `/modules/[slug]` and break the module page itself.

Anything a screen should survive a refresh or a bookmark on — which class, which
date, which filter — travels as a search param, parsed in the route (take the
first element of a repeated value; never join) and passed down. Not client state.

### 9. Views and server actions

- `<module>-<section>-view.tsx` per screen, client components taking plain data.
- `<module>-actions.ts` — `"use server"`. Each action **starts with
  `await requireModuleAccess(<SLUG>)`**, then validates with the module's zod
  schema, calls the use-case through `index.ts`, and revalidates. No logic.
  A server action is its own POST endpoint: neither the `(protected)` layout nor
  the page's own check runs before one fires, so leaving the guard off means any
  signed-in user can call it whether or not they were granted the module. See
  *11. Access*.
- `<module>-instructions.tsx` — per-section guidance. Give each section only its
  own text; the whole document above every screen is noise.

Before building any of it, read `components.md` and reuse what fits. If something
new looks reusable, ask "should this be reusable? give it a name", then put it
in `src/components/` and register it there.

Every screen must work at 1024px and below. Reach for `max-lg:` variants first —
they leave the desktop classes untouched, so a wide screen provably can't
regress. Only a genuinely *different component* justifies reading
`useViewport()` / `useIsCompact()`. Say how the screen behaves narrow when you
report the work.

### 10. The CLI path

Every use-case must be callable identically from the web and the CLI. Add a
command under [src/cli/](src/cli/) for the module's main use-case — importing
from the same `index.ts`, using the same `deps` — and register it in
`CLI_registry.md`. [src/cli/take-attendance.ts](src/cli/take-attendance.ts) is
the recent example.

### 11. Access

A module is granted per-user through `sys_user_module_access`. Admins bypass the
table by role, so a module added after an admin account exists needs no backfilled
grant. A freshly seeded module is granted to nobody else: grant it in admin
*User Management*, or the module 404s for every non-admin.

Enforcement is in **two** places, and a new module has to do the second one itself:

1. **Reads (routes)** — `page.tsx` and `[section]/page.tsx` already call
   `userHasModuleAccess` and `notFound()` on failure, so adding your branch to both
   is all a route needs. (`notFound`, not `redirect`, so an ungranted module is
   indistinguishable from one that doesn't exist.)
2. **Writes and reads through server actions** — **not covered by the routes.** Every
   exported action in `<module>-actions.ts` must begin with
   `await requireModuleAccess(<SLUG>)` from
   [src/app/(protected)/require-access.ts](src/app/(protected)/require-access.ts).
   A server action is a POST endpoint of its own; the layout's session redirect and
   the page's access check never run before it, so hiding a module from the rail does
   nothing to stop its actions being invoked directly.

```ts
// <module>-actions.ts
import { requireModuleAccess } from "../../require-access";

/** The module these actions belong to, matched exactly by `requireModuleAccess`. */
const ACCESS_MODULE_SLUG = "your-slug";

export async function doSomethingAction(input: Input): Promise<ActionResult> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  // ...validate, call the use-case, revalidate
}
```

Three rules that have already caused bugs:

- **Pass the module's full slug, never a route path and never a prefix.** The guard
  resolves it with `getModuleBySlug`, a `WHERE slug = ?` equality lookup. Do not
  match with `startsWith`/`includes`: a prefix test would let `investments` authorise
  a future `investments-pro`, and `journal` authorise anything beginning with it.
  Paths are not slugs and some are deeper than one segment
  (`/modules/journal/metadata`).
- **The guard throws.** In an action that returns `{ ok, error }`, either put it
  inside the existing `try` or wrap it, so a denial renders as an inline error
  instead of an unhandled rejection.
- **A guard is not optional on a read action.** `list…`/`get…` actions leak another
  module's data just as effectively as a write corrupts it.

For an action that no module owns — a home-screen widget every signed-in reader
sees — use `requireUser()` from the same file instead. Admin-only actions use
`requireAdmin()`; the `/admin` layout redirect does not protect them either.

## Checklist

This is the checklist for a **new module**. Adding a *game* to the existing Games
module is a much smaller job with its own four-step recipe — see *Per-module detail*
→ **Games** → *Adding another game*; none of the items below apply to it.

- [ ] Slug, names, description, sequence, 3-letter prefix chosen
- [ ] `src/lib/<name>/` with types, schema, ports, repository, use-cases, `index.ts`
- [ ] Colocated Vitest covering success and failure
- [ ] `NNNN_create_*.sql` + `.md` log
- [ ] `NNNN_seed_<slug>_module.sql` + `.md` log
- [ ] `DEFAULT_MODULES` updated, with its comment naming the new seed migration
- [ ] `MESSAGE_MODULES` in `src/lib/messages/schema.ts` extended **if the module files
      messages** — the queue's `module` column is a fixed enum, not a lookup against
      `sys_modules` (migration 0142 says why), so a slug missing here makes
      `createMessage` throw at the boundary
- [ ] Repository added to `deps` in `wiring.ts`
- [ ] `<module>-sections.ts` (no `"use client"`), `-nav.tsx`, `-section.tsx`
- [ ] Nav registered in `section-layout.tsx`
- [ ] Icon slot ids + labels **proposed and confirmed** before being written
- [ ] `ICON_SLOTS` entries added; `iconNamespace` passed to `TwoTierShell`
- [ ] Section/tab slug lists in `src/lib/icons/slots.test.ts` extended
- [ ] Branch added in **both** `page.tsx` and `[section]/page.tsx`
- [ ] Views, `-actions.ts`, `-instructions.tsx`
- [ ] **Every exported server action starts with `await requireModuleAccess(<SLUG>)`**
      (full slug, exact match — no prefix/`startsWith`)
- [ ] Reused registered components; anything new added to `components.md`
- [ ] Works at 1024px and below, and you can say how
- [ ] CLI command added and registered in `CLI_registry.md`
- [ ] Module granted to at least one user
- [ ] This file's registry table updated
- [ ] `coding-guide.md` table-prefix table updated
- [ ] `/verify` green end to end
