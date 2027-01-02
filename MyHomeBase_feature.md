# MyHomeBase — Features

A catalogue of what this application does, organised by module, compiled from the
project's git history (374 commits, 2026-07-12 to 2026-12-22) and `CHANGE_HISTORY.md`.

Sections below follow each module's live navigation. For the dated record of *when*
something shipped, read **Admin → About → Change History**; this document answers
*what exists* rather than *what changed*.

## Platform

The shell, the chrome and the services every module sits on.

### Navigation and layout

- **One 260px tree on the desktop** (`NavTree`) carrying Home, every module and every
  section, above a filter box that searches across all modules at once. Groups expand
  and collapse, with expand-all / collapse-all, and the whole tree can fold to a strip.
- **Media Center** groups Music Library, Picture Gallery and Video Library under one
  heading: a folder holding the three modules in the tree, one tab with a menu in the top
  tabs, a label over the three in the phone's module list, and one Home card showing the
  three as buttons. Navigation only — each module keeps its own pages and access.
- **Knowledge Center** groups Clips, Documents and Code Library the same way.
- **Or top tabs on the desktop** (`NavTabs` and `SectionStrip`), chosen per reader under
  Account → Desktop navigation. Modules become a tab row that fits as many as the window
  allows and folds the rest into **More ▾** — the module you are in is always on the row.
  The current module's sections become a chip strip beneath it, with grouped sections
  (Data Management, Configuration) as dropdowns. There is no side column, so the page gets
  the full width; the bell and profile menu sit at the end of the tab row.
- **A two-tier bottom bar on a phone** (`SectionPanel`) — modules on one tier, the
  current module's sections on the other. The two layouts are deliberately different
  shapes rather than one responsive compromise.
- **One-screen modules** (every module: Documents, Video Library, My Journal, Investments, Expense, Household, Tools, Games, Clips, Code Library, CSV Analysis, Picture Gallery, Music Library, Classroom; only Home and Admin keep the tree and bottom bar) draw neither the tree nor the bottom bar: a
  spin-out menu beside the module name and sections as closable tabs. The tabs are raised buttons, inactive ones greyed back, and on desktop they can be dragged into a new order. The module's description hides behind a green hint dot beside its name, and Home, the bell and the profile menu float top-right.
- **One layout boundary at 1024px**, decided on the server so the first paint is right.
- **Breadcrumbs**, section groups whose heading is a page in its own right, and a
  section panel that reads as cards.
- Per-user **compact navigation styles** — the reader picks which one they get — and a
  per-user **desktop navigation style** that never affects a phone.
- **Phone-only screens where a restyle isn't enough.** Most screens adapt with `max-lg:`
  variants; the Journal entry form and the Journal Calendar get a layout of their own on a
  phone (see Journal).

### Home screen

- **Arrangeable cards**: each person chooses which cards appear and in what order.
  Cards are closable, and a card's title launches its module.
- **Built-in cards** — Random Photo (drawn from the archive, captioned with the photo's
  age), Clock with local weather, a handwritten Daily Quote, My Shortcuts, Daily Glance,
  journal search, Pinned and Recently Edited entries, **Today in History** (entries from
  this date in earlier years, with how many years ago and an excerpt), Random Journal (one substantial entry
  at random, with a pick-another button; "substantial" is the word count set in Journal →
  Preferences), TODO lists, and per-module cards.
- **Module carousel**: a grid on desktop, coverflow on phones, with per-module artwork.
- **MyHomeBase Control Center card**: every module you can open, grouped by what it is for — Money, Journal & Notes (which includes Code Library), Household, Tools (Tools and CSV Analysis), Media, Games, Classroom — as tinted panels, with Everything else catching any module no grouping claims. Money shows **this month’s spend** (the Expense dashboard’s rule, excluded categories left out), the **3 latest T-Bill purchases** (symbol, purchase → payout dates, amount, yield, days left or Matured), today’s portfolio move with its top gainers and losers and a **T-Bill** row beside Investments and Expenses. Household has **Add recipe**, **Add HSA receipt** and **Add product** buttons that open each screen with its Add dialog already open, **Home Products** and **HSA Tracker** rows beside Household, the TODO completion bar and random **Recipes to try** (each opens its recipe; a button draws a fresh set). Tools has a button for every tool, Games a button for every game that opens straight into it (`/modules/games?game=<key>`), Media your **Most played** songs (click to play) and a random photo from the archive (click to open it in the photo viewer, with its own re-draw button), Journal & Notes the latest entries, and Classroom a **Take attendance** and a **Report** button plus classes (today’s first) that each open straight into taking attendance. How many rows each panel lists, and whether Media draws a photo at all, are set in Admin → Display Settings → Dashboard Widgets → **Dashboard Widget Configuration**. A card added after you rearranged your home screen lands beside its neighbours rather than at the end. Panel icons are replaceable icon slots; the card can be hidden from Dashboard Widgets or closed per reader.
- **Deployment announcements** and one-shot startup notices.
- **Two layouts, one household switch** (Admin → Configuration → Application → **Home
  screen layout**). **Classic** is everything above and stays the fallback.
  **One-screen** draws Home like a module: a greeting, a summary line (date, open
  to-dos, today's portfolio move), **+ Capture** (straight to a new journal entry,
  to-do, clip, expense or document), and the ≡ menu listing the systems. Each system
  opens as a closable tab listing its modules and their sections. The pinned **Today**
  tab has review chips for failed sign-ins and suspicious visits, My Shortcuts and
  TODO, a **systems grid** (one tile per system with one live figure, its modules as
  chips), and Moments (photo, Today in History, Random Journal, quote). There's no
  tree and no phone bottom bar. Cards hidden in Dashboard Widgets stay hidden on both
  layouts.

### Appearance

- **Colour themes as data** — nine built in (including **Glass**, a frosted translucent theme), a builder for your own (which warns
  before you make text unreadable), and random theme generation.
- **Toast feedback** — a brief themed popup confirms saves, deletes and failures (Attendance,
  Documents, Exam, Gallery albums), sitting clear of the section bar and music player.
- **Icon sets**, uploadable module icons, and uploaded icons for category/tag taxonomies.
  Icons that mark a *place* go through registered slots, so an upload survives a redesign.
- **One texture library** for the whole app (Administration → App Texture), up to 20
  pictures of each type: **Background** (drawn behind screens, scoped app-wide or per
  module), **Wall** and **Carpet** (for Video Library → Library View's rooms). Tabs show
  one type at a time; a picture's type can be changed. Every background picker lists
  backgrounds only.
- **Script fonts**, **Card Frames**, **Border Weight**, **Chrome Style**, and elevation
  classes shared by nav bars and cards.

### The floating layer

Windows that float over every page rather than in it: a **clock**, a **calculator** and
a **scratchpad** (with categories). Each puck can be dragged out of its corner and put
back from the Account screen, and the list is registered through a closed list so a
new one can't invent its own `fixed` bar.

### Personal toolbars

Per-person toolbars with drag-to-arrange buttons, textures, and menu-item overrides. A bar
can be docked to an edge or **floating** over the page, where each reader drags it to
their own spot and can reset it from the Account screen.

### Platform services

- **Messages / message queue** — the app can tell you something after the fact.
  Messages carry ownership and locking.
- **Background tasks**: a scheduler with run history, a data-backup job on a flexible
  cadence, and a Hello-world job for proving the heartbeat.
- **Installable PWA** — stable identity, module shortcuts, iOS launch screens, and a
  cache-clear button for a phone stuck on an old build.
- **Charts** everywhere carry their own display controls, full-screen, and phone-sized
  zoom.
- **DataGrid** — search, filter expressions, column aggregates, sticky headers, column
  control, row selection, record view, export, and a compact one-card-per-row layout
  for reading rather than scanning.
- **The two-line phone list** (`compactLayout="list"`) — on a phone a grid can become one
  two-line row per record (about eight to a screen) with sort, per-column filters in a
  bottom sheet, totals and group subtotals, sticky group headers, removable chips for the
  active sort and filters, and a select mode. Journal, Investments (all but the
  correlation matrix), Expense, Household, Documents, Clips' bin, Games scores and
  Favourite photos use it; Admin and Attendance keep cards.

### Accounts and security

- Sign-in with **Google**, user avatars. **Public sign-up** (the register form and new
  Google accounts) is an Admin switch, off by default; an `.env` override reopens it for an
  admin-only recovery signup.
- **Every exported server action authorises on its first line**, and the data routes
  (photo archive, thumbnails and zips, music streams and covers, journal exports and
  person photos, the server log) check the module — not just that you are signed in.
  An account with no module grants reaches nothing. The message queue and its bell are
  admin-only.
- **Sign-in audit log**, visit signals with a stated reason for each flag, and an
  **IP blacklist**.
- Per-user preferences, including a favourite module to open on startup.

## Investments

Formerly *Stocks & ETFs*. Twelve sections covering holdings, trading history and analysis.

- **The header row, on every tab:** the ticker search beside the menu (suggests symbols
  you hold or watch and opens the ticker viewer) and the portfolio at a glance ("14
  holdings · last captured today"). No money figures there: the totals stay on the
  Dashboard.

### Dashboard

Choosable, re-orderable widgets — **Portfolio Summary** (whose total climbs as prices
land), **Daily Glance**, **Refresh All**, a **market indexes board** with per-index icons
that opens into a detail panel, **Biggest Changes** and **Volatility**.

### Positions and Transactions

- Positions **split by instrument type** — Stocks / ETF / Others — with cost basis,
  identifiers and an owning account.
- A transaction records its **brokerage firm** and broker reference, knows **which
  account** it belongs to, and **a recorded trade can update the holding**.
- **Daily portfolio snapshots**, and playback of portfolio history as an animation.
- **Foreign currencies**.

### Analysis

- **Ticker viewer** — everything about one symbol in one full-screen dialog. A fixed
  header leads with the symbol, company name and live price, the day's ▲/▼ move and
  whether the market is open. A key-figures strip below it shows your position (or
  previous close, volume and since-watched), plus the day and 52-week ranges. Then: today's
  session, candlesticks, per-ticker news, **Events** (what actually moved the price),
  and **My past performance** (your trades against the market around them).
- **Yahoo Finance Detail** — six sections in one request.
- **Account Performance Over Time** — every account on one set of axes.
- **Tax Lots** and the **Tax Lot Portfolio Analyzer**.
- **T-Bill** — Treasury Bill purchases with their gain, yield and days to maturity
  worked out per row, a **T-Bill Stats** card (invested, gained, total return, average
  yield, average gain) and a total-gain-over-time line plotted by payout date. Loads
  from a broker CSV through the module's CSV Import screen.
- **Sector allocation**, and cached risk that only *Recalculate* refreshes.
- **Heat Map** — every held, watch-listed and favorite ticker **by hour** (last five
  trading days), **by month** (last twelve) or **by year** (last five), shaded by price
  move, by volume against that ticker's usual, or by **interest** (the two multiplied).
  Beside it: **top gainers**, **top losers** and **most interest either way**. Heavy-volume
  cells are outlined; mutual funds sit out the hourly view. Fetched on open, never stored.

### Watch & Test

- **Watch lists** — tell me when a ticker you *don't* own does something.
- **Monitors** — tell me when a holding gets close to a number, with a **Popup** option.
- Signals and simulation on one screen; **"what if I'd bought then?"**.

### Export for AI Analysis

The portfolio as a prompt, including measured correlations and the sectors you hold
nothing in. Also **consult AI about one ticker**, and analyse several tickers at once.

### CSV Import

Broker CSV import that **remembers which account a label means**, with duplicate
detection and ticker logos cached per symbol.

## Journal

The largest module — fifteen sections.

- **The header row, on every tab:** a search button beside the menu (its field opens in
  place and lands on Entries with the results), the journal at a glance ("8,361 entries ·
  last written today") and a **+ New entry** button.

### Writing

- **Entry authoring** with GPS and weather captured at write time, a template
  suggestion dated by the local calendar, and photographs attached to an entry. The
  fields are grouped in labelled boxes -- **Date/Time** and **Categories & Tags** -- each
  with its own icon you can replace.
- **Start from a template** on the New Entry screen: a picker of named prefill templates,
  each of which can carry **its own icon**, so the one reached for daily is found without
  reading a wall of similar names. Applying a template fills only the blanks and never
  overwrites.
- **Unsaved drafts survive leaving the page, and follow you between devices.** On the New
  Entry screen the form keeps a copy of itself in the browser about a second after you stop
  typing, and on the server under your name every few seconds and whenever you leave the
  screen. Clicking another module, closing the tab or a phone dropping the page loses
  nothing: New Entry fills the newer copy back in and says when it was saved. One draft per
  user, with no expiry; Save, Clear, Discard on Close or a small **Delete Draft** button
  (with a warning) ends it. Clone and Edit keep no draft. Drafts are plain text, even for
  an entry you go on to encrypt.
- **"Continue your draft?"** Opening any other Journal screen while a draft is waiting
  asks: *You have a draft journal entry last edited on <date time>. Do you want to load it
  and continue writing?* Yes opens New Entry with it. No asks *Do you want to remove this
  draft?*: Yes removes it, No opens it. The ✕ puts the question off to the next Journal
  screen. CLI: `journal-draft --user <id> [--discard]`.
- **Preferences → New entry → Keep draft for new entry** (on by default) switches all of
  the above off. A draft already kept stays put and comes back if it's turned on again.
- **Saving closes the New Entry screen** and returns to the Journal home, the same place Close goes, for a plain entry as well as a clone; the kept draft ends with the save.
- **Prefill Category/Tags Combo** inside the Categories & Tags box, on a new entry and on
  an existing one alike: pick a group's tile, then one of its combos (search spans every
  group; with no groups the list is flat), and both lists are filled in one click. A
  combo **replaces** both lists rather than merging into them, which is what makes it the
  tool for fixing an entry that is already tagged wrongly -- and a combo with an empty
  list deliberately clears that field. It applies at once, without asking, even when the
  entry already carries categories or tags.
- **Pin** an entry; **lock** it; **encrypt** it.
- **Attach clips while writing** — a **+ Clip** control on the entry form writes a new clip
  or attaches an existing one, for a new entry and an existing one alike. The single-entry
  screen shows an **N clips** button that opens them.
- **Clone an entry** into a new one from the entry screen, copying its title, place,
  categories, tags and locations across, and leaving the date, time and writing to fill
  in. For anything that recurs — a weekly swimming practice, a class — the next entry is
  one button and a new date rather than re-picking the same metadata. Also available from
  the terminal as `journal-clone`.
- **Entry screen preferences** — the Content field can sit on a texture from the app
  library at a strength you tune, and its text can take a colour of your choosing (the
  theme's own ink by default). Configuration is split into Location, general and
  entry-screen cards.
- **A one-line row above the Content box** carries two icon buttons — **Full screen** and
  **Handwriting** (cursive, announced as a toggle) — so neither sits on the text.
- **Home-screen Top Words** card whose length — 1 to 100 words, ten by default — is a
  Preferences setting, alongside the words you have excluded from it.
- **Calendar** view in Week, **5 Weeks** (a rolling window that starts at the current
  week), Month and Year ranges, with per-day entry lists, Delete (to the recycle bin)
  from the day list, **jump to the next day that has an entry**, and a **New entry**
  button that opens the form on the day you are looking at. Days are laid out with large
  light numbers and no grid lines; each title carries a **dot in its category's colour**
  (set per category in Categories → Edit), and pinned and locked entries are marked. On a
  wide screen a **+** on each day starts an entry for it, the photo button appears on
  hover, and **Display** shows the calendar full screen as a self-refreshing wall display.
  The Year view has a legend for its shading. A day's entry count is a badge on its
  number, and each day has a **Today in history** button listing every entry filed on that
  month and day in any year, with the bulk actions working inside the dialog. Unlike the
  other grids, the Calendar's **Merge includes locked entries**; the merged entry is
  saved locked if any source was, and the locked originals are offered to the
  post-merge delete like the rest.
- **The Calendar on a phone** is its own layout: a month of day numbers with up to three
  category dots each (then a `+`), foldable to a single week strip, with the open day's
  entries as a two-line list underneath. Swipe sideways to change period; Week, Month and
  Year are offered (not 5 Weeks).
- **The entry form on a phone** puts the writing first — Date and Time pills, the Title
  (focused on a new entry, so the keyboard opens there) and Content filling the screen —
  and turns everything else into **chips**: Categories, Tags, Location, Weather and People,
  plus Clips and Entry details when editing. An empty chip is dashed; a filled one
  summarises ("beach · winter +1", "7°C Clear", "3 people") and opens a bottom sheet.
  Weather is fetched only when asked. Close, Pin, More (Save locked, Save encrypted) and
  Save sit in a bottom bar.

### Persons

- **The people who turn up in the journal**, kept under Configuration → Meta Data →
  Person: first, last and display name, date of birth, a description and a headshot (the
  browser shrinks the picture before upload).
- **Map an existing tag to a person** — preview, then link every entry carrying that tag in
  one step.
- A **People** field on the entry form and a People row in the viewer, each person with
  their headshot; a clone carries its source's people. Clicking a person in the viewer
  opens Entries filtered to them.
- **Show interesting person info** — a button in the entry viewer lists everyone with
  their age on that entry's date ("7 years 3 months 12 days"), oldest first, with a
  *Birthday* badge on the day itself.
- **Filter by person** in the filter builder and in typed queries (`person = Alice` or an
  id). Saved filters store ids, so renaming someone doesn't break one.
- Persons and their entry links travel in the metadata backup (headshots don't). A
  `journal-persons` CLI lists, adds, deletes and maps.

### Entries

Tabs for **Unlocked Entries**, **Substantial Entries** (body past the Preferences "Substantial entry" word count, ten by default — the same number the home screen's Random Journal card uses),
**All Entries** and **Log**, with a **Filtering card** of saved filters that carry a category and
a description. **Bulk tools** — Bulk edit (add, remove or replace categories, tags, place and
locations), **Bulk overwrite** (replace those fields outright, with a confirmation when a field would be
cleared, and an **Ignore locked** box that overwrites locked entries too, then locks them again), Lock / Unlock / Encrypt, delete, merge — and a grid
status bar. A Preferences switch, **Keep check box state after bulk actions**, leaves the
ticks in place so a second action can run on the same rows. On a phone the Entries tabs
use the two-line list. An entry that has **clips** attached shows a paperclip, with a count, on its Title
cell; it opens those clips. Administrators get **Show SQL** on each grid: the real statement behind the
rows, which can be edited and re-run.

### Locations

- **Application-wide saved locations** with street addresses on entry pins, map pins
  that open popups, and an external-map link.
- A **location library built out of the journal you already wrote**, with real-distance
  duplicate detection.
- Categories and tags that carry icons — shown in the entry form's saved-place picker too,
  whose places list in two columns on a desktop. A pin linked to a saved place shows that
  place's categories and tags as chips in the entry viewer's Locations card.
- **Saved Locations is read-only and hands off to the Location Manager**: each place's
  **Open** button lands on that place's editor (disabled, with a reason, for anyone who
  is not an administrator).

### Topics

Pick a subject — a tag, a category or any word, fuzzy-matched so `HSA` finds `Health
Savings Account` — and see the entries about it grouped into **episodes**, plus the tags
and categories that travel with it. The section opens on a **force-directed map** of every
subject, with a line between names that share entries; it zooms (buttons, wheel, pinch) and goes
fullscreen. Preferences choose whether entry
bodies are searched and how many quiet days start a new episode. Encrypted entries match
on their tags only. Also available from the terminal as `journal-topics`.

### Report and Review Data

Counts by years and months, **Journal Reports**, a Log-only lens, and a review screen
for existing entries.

### Import

- **CSV Import** — idempotent, with an overwrite mode that shows the plan before it writes.
- **Calendar Import** — a Google or Outlook `.ics` becomes journal entries, with review
  before import and duplicate handling. Remembers the date the last import ran and
  starts the next import's From date a week before it (CLI: `--since-last`). Or skip the
  export: paste the calendar's Google *secret iCal address* and the server fetches it
  directly (pasted each time, never saved; CLI: `--url`).

### Data management

**Duplicate entries** and a **recycle bin**, **metadata backup and restore**, templates,
preferences, and a **Home screen layout** section choosing the module's own cards.

- **Meta Data** curates the categories and tags themselves, their icons, and -- on a
  third tab, *Prefill Tags & Category Combo* -- the saved **combos** the two entry
  editors fill from, each with a name, a description, and the two lists built with the
  same chip picker the entry form uses. Combos can be gathered into optional **groups**
  (e.g. *Medical*), each with a name, description and uploaded icon; deleting a group
  moves its combos to *Ungrouped*.
- **Prefill Templates** on Configuration manage the named field sets a new entry can
  start from, including uploading or clearing each template's icon.
- **The metadata backup carries all of it** -- categories, tags and their icons, the
  prefill templates with their icons, the saved filters, the combos and their groups, and the module
  preferences -- so a restore puts the whole taxonomy back, not just the names.
- **Renaming or merging a category or tag follows the names into the places that store
  them as text**: saved filters, prefill templates and now combos are all rewritten, and
  the merge plan names what it will touch before anything is written.
- `journal-combos` and `journal-templates` drive the same use-cases from the terminal.

## Classroom

Attendance and exams, as two section groups.

- **The header row, on every tab:** the classroom at a glance ("6 classes · 84 students
  · 12 exams").

### Attendance

Take the register on a phone. **One register per class per day** (originally two), with
rosters, classes, **student actions** (each with an uploadable icon), labels on the local
clock, bigger cards in the register grid, a **printable attendance grid**, edit-records
and report screens (a dark header bar over a name column only as wide as the longest
name). Each student on the roster has an **Attendance Record** — an *Individual Student
Record* showing, class by class, the days that class's registers name them, newest first,
with totals. A day the class met without them is not counted absent. The home screen opens
on today's class.

The detail report grid can **sort by first or last name**, **show names as "First Last" or
"Last, First"** (both default to last name), and **tally extra action codes** per student
beside P / A (Extra Credit by default; one checkbox per action code). A tally counts days.
The CSV export follows the same choices.

### Exam

**Exam Maker** and **Grader**, with **QR diagnostics**.

## CSV Analysis

Import a CSV and analyse it.

- **The header row, on every tab:** the datasets at a glance ("4 datasets · 182,340
  rows") and a **+ New entry** button that opens the Dashboard's New CSV Analytic Entry
  form.
- **Import Files** — drop many at once, automatic import from a folder, append or
  truncate, and **custom columns added without re-importing**.
- **Compare** across pooled datasets, and a dashboard chart that **splits by source**.
- **Custom Views** — named views over a dataset.
- **Chart builder** with presets and aggregate functions drawn boldly.
- **Bulk row edit**, with a CLI for it.

## Expense

Credit-card spending by category.

- **The header row, on every tab:** spending at a glance ("1,240 transactions · latest
  dated 2 days ago · 12 awaiting rules", the last part only while the rules queue has
  rows) and a **+ Add transaction** button that opens Transactions with its Add form open.
- **Dashboard** with "Interesting stats" and top-10 cards that link through. Categories can be
  **excluded from the statistics** (totals, top vendors and categories, charts) on
  Configuration; the Transactions list still shows every row.
- **Transactions** grouped by billing cycle, with editable rows and per-row Edit and
  Delete buttons. Column headers carry a **hint** mark saying what the column means
  (Amount spells out the sign convention), and **Vendor** is a picker over the saved
  vendors that still accepts a new name. A selection can have its amounts' **sign fixed in bulk** — Flip, Make +
  or Make − — for a statement imported with the opposite convention.
- **Transaction Rules** grouped by type, re-runnable over transactions already imported,
  each saying *why* it matched (the wildcard is `%`). A rule is created and edited in a
  dialog. A **search box** finds rules by name, pattern, type or any value they set, and
  **Order by** sorts the list by priority, vendor or category. Setting a new rule's Vendor
  to one other rules already set lists those rules and asks whether to carry on; No closes
  the form unsaved.
- **Analysis** — plain-English **findings** ranked as alert, warning or info, each linking
  to the transactions behind it: a category spiking against its own last twelve months, a
  steady rise over six, **recurring charges and subscriptions** (and a price increase on
  one), biggest merchants and unusually large single charges. Timeframe chips (1M, 3M, 6M,
  12M, YTD) and a month picker live in the address, and it opens on the last complete
  month. Fixed rules over your own rows — no outside service — and an `expense-analysis`
  CLI prints the same.
- **Automatic CSV import** from a folder, with post-import processing. A statement
  import is covered by a progress overlay and reports how many transactions landed,
  alongside what was skipped as already imported and what was auto-categorised.
- **Vendors** as entities rather than totals, with fetched icons, and **category icons**.
- **Charts**: spend over time, a month-against-month category comparison, and
  **Expense type By Month** — one month's spend as a donut beside a table that
  names every category. It opens on the current month and steps through the calendar,
  so a month with nothing in it says so rather than showing you an older one.
- **Credit Card Usage**: once a month, record what each card's statement says is due
  (date, card, balance amount). **One entry per card per month**, and a newer one for the
  same card and month replaces the older. Tiles show the latest month's total across all
  cards, the change from the month before, the monthly average and the highest month. A
  **Trend** chart switches between the monthly total and one line per card, a **By month**
  table puts cards across and months down, and the entries list can be edited and deleted.
  **Import CSV** takes several cards and months in one file, matching card names to the
  cards under Meta Data — or, when a Card cell reads nothing like a card's name ("CHASE ...4421"), through a **Match cards** table that pairs each different cell with a card and is saved with the mapping — with saved mappings; `import-card-balances-csv` on the CLI does
  the same. Kept apart from transactions, so nothing is counted twice.

## Music Library

Stream ~20,000 songs off the NAS.

- **The header row, on every tab:** a search button beside the menu (lands on the
  Library's All Songs, whose search is now kept in the address so the tab remembers it),
  the library at a glance ("4,210 tracks · last scanned 3 days ago", or "scanning now"
  while a scan runs) and a **+ Scan music** button.
- **Library** and an **Albums** view; a visible **play queue**; **Magic Playlists**.
- **Player** with a spectrum analyser under the cover art, a **Lyrics / Story** tab pair
  (lyrics read from the file's own tags before going online), the song on **YouTube**,
  a real fullscreen visualizer, a **sleep timer**, background artwork, and playlist
  reordering from the track list.
- **Columns 1 / 2 / 3** — a track list can be dealt into one, two or three columns; the
  choice is kept in the address, and three become two on a phone.
- **Scan Music** with a progress bar and a scan that finishes.

## Games

An arcade with a scoreboard the whole house shares: **2048**, **Arrow Clearing** (a
puzzle that cannot generate an unsolvable board, with difficulty tiers), **Tetris**,
**Sudoku**, **Blackjack**, **Minesweeper**, **Mahjong Match**, **Mahjong** (four-player,
against three bots), **Pac-Man**, **Bridge**, **Pictionary**, **Word Wizard**,
**Battleship**, **Chess** and **24**.

- The arcade shows each game as a **square tile** — three across on a desktop, two on a phone.
- **Arrow Clearing** boards fill **every cell** with winding arrows up to 36 cells long, and
  every board is solvable. Each tier has its own scoreboard. Scores from before full boards
  stay listed as that tier's "(old boards)".
  A run is **saved as you play** (one per player per tier) and offers **Resume** or **New board** the next
  time that tier is opened, on any device; a won or lost board's save is deleted.
- **Pictionary** is pass-and-play on one device under typed names — no accounts — with a
  drawing canvas, a turn timer and a standings screen. Nothing is saved to the scoreboard.
  The drawer can **hide the word** (Start guessing / Peek) before turning the screen round,
  and **New word** swaps it for another while keeping the turn and the clock.
  **Words don't repeat across games:** every word dealt (swaps included) is remembered for
  the household, and new games draw unseen words first; once a tier's words have all come
  up, that tier starts a new cycle.
- **Configuration** imports a household's own Pictionary words (pasted or from a text/CSV
  file, with an optional tier per row); a session can use the built-in bank, the custom list
  or both. A `pictionary-words` CLI lists, adds and clears them. **Pictionary word history**
  shows "x of y used" per tier, with Reset per tier and Reset all.
- **Word Wizard** plays from the ENABLE word list against a bot or pass-and-play. Every
  word in the move list is tappable and shows up to three English meanings, looked up
  from Wiktionary -- the bot's obscure but legal words (QI, ZA, AALII) stop looking made
  up.
- **Battleship** against the computer, with a radar that only ever learns what sinking a
  ship has already made public. A sunk hull takes a fireball down its length, drops out
  of the bottom of its cells and sounds the blast, with a reduced-motion fallback that
  keeps the flash and loses the movement.
- **Chess** against the computer at Beginner, Intermediate or Advanced, playing White,
  Black or a random side. Full rules -- castling, en passant, promotion you choose,
  check, checkmate, stalemate, the fifty-move rule, threefold repetition and insufficient
  material -- with a hand-written alpha-beta engine that thinks in a Web Worker and needs
  no outside service. Pieces move by two taps or by dragging.
  - **A clock, or none.** Six time controls (untimed, 1+0, 3+2, 5+0, 10+0, 15+10) with
    the Fischer increment added after a move. The last ten seconds count in tenths and
    turn red; a flag falls as a loss unless the other side could never have mated, which
    is a draw. The computer rations its own remaining time rather than spending a fixed
    budget, so it does not flag itself in a one-minute game. Takebacks are off in a timed
    game.
  - **Board help**, remembered per reader: **Show valid moves** washes every square you
    can move something to and outlines the pieces that can move, and **Sphere of
    influence** draws who controls each square as corner wedges -- contested squares show
    both.
  - **Walk the game back** with first / previous / next, then return to the live
    position.
  - **Analyse game** replays the finished game at one of three speeds and grades every
    move Best, Good, Inaccuracy, Mistake or Blunder against what the engine would have
    played, drawn as an evaluation graph you can click into. The screen names the speed
    that produced the verdict rather than presenting it as fact.
  - **Set up a position** from a pasted FEN or a pasted PGN game, or from one of four
    built-in practice positions (back-rank mate, queen against a bare king, rook against
    a bare king, a pawn race).
  - **A record per level** -- wins, losses and draws against Beginner, Intermediate and
    Advanced, shown before you pick one. It is kept apart from the scoreboard because a
    loss, a draw and a heavily assisted win all score the same zero. Nothing played
    before the record existed is counted, and the screen says so.
  - **Hints and takebacks cost score.** Each charges a quarter of the level's base
    against a win, so four uses cancel it outright -- they are counted rather than
    forbidden, because a game played with help is still worth finishing.
  - **Saving:** the game autosaves after every move and offers Resume; Save keeps up to
    twenty named games. A save is the opening position plus the moves, replayed through
    the rules on load, so a damaged one is refused rather than trusted.
  - **Messages panel** with a *See machine log* switch, off by default, in which the
    computer narrates its search live -- depth by depth, with the move it favoured, the
    score, the positions searched and the time, plus plain-English notes at the easier
    levels.
  - A `chess` CLI plays the same saved games from the terminal, prints a game as PGN and
    runs the move generator's own `--perft` proof. Timed games are board-only: a command
    that exits between moves has nothing watching the clock.
- **24**: make exactly 24 from four dealt cards with + − × ÷ and brackets, each card once.
  Every deal has an answer, rated **Easy**, **Medium** or **Hard** (1, 2 or 3 points), from a
  **1–9** or **1–13** deck. The arithmetic is exact fractions, so an answer like
  8 ÷ (3 − 8 ÷ 3) is never marked wrong by rounding.
  - Tap the cards and operator keys or type the expression; a used card dims and comes
    back when its number leaves the expression. A wrong answer says why (a card left out
    or used twice, cards joined into a bigger number, division by zero, "evaluates to 18")
    and keeps the expression.
  - **Hints** in two steps: a last step to aim for ("Build 3 and 8, then multiply"), then a
    full answer, which makes the deal score nothing.
  - **Practice** (untimed), **Sprint** (60 seconds; the total goes on the shared board) and
    **2 players** buzz-in on one device: A or L, or the tap buttons, then 15 seconds to
    answer.
  - Points, solved count, streak and best streak are kept on the device.

## Picture Gallery

- **The header row, on every tab:** the gallery at a glance ("41,206 photos indexed · 12
  albums"), which also shows how far the Magic List scan has got.
- **Home screen** browsing of the photo archive, which is read-only by design.
- **One photo viewer everywhere**, with capture timestamp, location, a favourite heart
  and a `+` menu on every photograph.
  - **Browse** opens the archive as a folder tree, already open at the current photo's
    folder; pick any photo and its folder becomes the set being viewed. Folders are read
    only when opened, and a `browse-photos` CLI lists one level.
  - **Zoom and pan** from 100% to 800% — buttons, keys, Ctrl+wheel or pinch, double-click
    to toggle — and drag to move around a zoomed photo. The next photo opens at fit.
- **Albums**, **Favorite photos** with their own screen, a slideshow and a zip download.
- **Magic List** — photographs conjured from a description.
- **Picture Browser** — the photo archive as a file list, one folder at a time: File
  Center's filter (name, `*.jpg`, size, age, kind), subfolder search, sorting, open in a
  tab and download (several items as one zip). **A thumbnail pops up** over a picture
  when the pointer rests on its row, or when a finger holds it on a phone. Its own
  **favorite folders**, shared by the household and separate from File Center's.
  Read-only: no upload, move or delete. It starts from the **starting folder** set in
  Configuration (anywhere on the NAS), else the Journal archive, and cannot go above it.
- **Configuration** — the Picture Browser's starting folder, with **Check access**
  (counts the folders and pictures the server can see there). Admin-only to change;
  empty falls back to the Journal archive.
- **Exhibitions** — walk-through 3D galleries. An exhibition is a set of rooms you name,
  joined in a line by doorways; each room hangs up to 60 photos from anywhere in the
  archive, filled from an album or a folder.
  - Pictures hang around the walls automatically in the room's order, and the room
    grows to fit them. **Pin** a picture to a wall and position to keep it there;
    pinning onto a pinned position swaps the two.
  - A **note** per picture, hung as a wall label under it (up to five lines) and shown
    in full in the photo viewer's **Note** panel beside **EXIF**.
  - **Walk through** in the browser: drag to look, click or tap the floor to walk
    (through doorways too), W A S D or arrow keys on a keyboard, click a picture to open
    it. Each room's name is lettered in the app's script font above the doorway into it
    (the first room's above its entrance wall). The rooms have a lit ceiling, skirting
    and door frames, and each picture hangs matted in a moulded frame with a soft shadow
    and a pool of light. A "Loading the exhibition in 3D…" cover shows until it has
    drawn. **Go to VR** (shown when the browser offers a headset) walks the exhibition in
    a VR headset: the left thumbstick walks, the right one turns; the trigger doesn't
    open a picture yet.
  - **Frames**: twelve styles (gilt, walnut, slim black, oak, antique silver, white
    gallery, ebony, barnwood, float mount, brushed aluminium, red lacquer, ornate gold
    with a double mat). Pictures get an automatic mix, kept per picture; any picture can
    be given a frame of its own.
  - **Room settings** per room, in the same fields as Library View's settings: a wooden
    floor or carpet (six patterns, in the theme's colour or five others);
    a size (fit the pictures, or Small 10 m, Medium 14 m, Large 20 m, Huge 28 m, which
    grows when the room is too full and says so); walls in a colour or a texture
    (plaster, damask, striped wallpaper, wood panelling, brick, concrete, linen), tinted
    by any colour or the theme's; **furniture** (benches, and in rooms 14 m and up a
    sideboard and armchairs with a side table, which a visitor walks around, in the same
    furniture as Library View's reading corners); and
    **potted plants** in the corners.
  - **Carpets and wall papers from the texture library**: a carpet floor or textured
    walls can use a Carpet or Wall picture an admin uploaded under Configuration → App
    Texture (the same pictures Library View uses), repeating every 1.5 m and shown
    exactly as uploaded. "None" keeps the drawn pattern.
  - **Exhibition settings**: the settings new rooms start with, and **Apply to every
    room**.
  - **Exhibition Sharing Options** (in Exhibition settings): **Private** (the default),
    **Public** (anyone with the link walks it, no sign-in) or **Public with password**
    (the app makes up a password you can type over). The link is the **HOME URL** +
    `/share/exhibition/<token>`, with Copy and **New link** (the old link stops working).
    Visitors get the walk-through, notes and full-size photos, never file names, paths,
    photo details or downloads; ten wrong passwords a minute lock a link for a minute.
    Shared exhibitions say so on their card. CLI: `exhibitions share`, `exhibitions new-link`.
  - **Graphics quality** (here and in Library settings): Low, Standard or High for a screen and for a headset, and snap or smooth turning in a headset. Standard and up add soft reflections, warm room lights, surface bump detail, moulding and shadowed corners; walking eases in and out. F3 (or `?stats` in the address) shows frame stats. CLI: `walk-quality`.
  - Paths only, like albums: deleting never touches a file. An `exhibitions` CLI runs
    the same use-cases.
- **Culling** — rank a folder's photographs by sharpness, exposure and contrast, collapse
  near-duplicates to one keeper, and dim what was set aside. Available on Magic List,
  Albums, Favorite photos, the photo viewer and a journal entry's photo dialog, and from
  the CLI. Read-only: nothing is ever deleted or moved. On the home screen's Random Photo
  card the same button instead **measures the one photograph** — sharpness, brightness,
  contrast, highlight and shadow clipping, dimensions — since a set of one has nothing to
  rank against.
- Keep or file a photo from a journal entry.

## Tools

- **TODO Lists**, with a home-screen card.
- **SQLite File Browser** and **CSV File Browser**, with a configurable upload cap
  (default 1 GB).
- **Camera Roll Sorter** — sorts a folder copied off a camera into `PHOTO`, `VIDEO` and
  `MISC`, renaming photos and videos by when they were taken (EXIF, or the video's own
  header, else the file date) in a configurable format, `YYYYMMDD_HHMMSS` by default.
  - **Nothing is overwritten**: names are planned before a file is touched, so two shots
    from the same second become `_2`, `_3`. HEIC and RAW are sorted but keep their names.
  - **Keep the original files intact** (on by default) copies rather than moves, and
    **Verify** then checks each copy against its original by size and SHA-256.
  - **Dry Run** logs every name a real run would give and changes nothing.
  - A Log card records each step, and random photos from the roll play while it works and
    stay on the page afterwards. Folders can be saved as shared favourites.
  - Confined to a root folder an administrator sets; while that is blank the tool is off.
    A `camera-roll-sort` CLI runs the same thing.
- **File Center** — a file manager for one NAS folder an administrator sets (blank = off).
  - Lists a folder of tens of thousands of files smoothly (only the rows on screen are
    drawn), sorted by name, size, date or type, folders first.
  - Filters as you type: words, wildcards (`*.mkv`), `size:>1gb`, `mod:<30d`, `type:video`
    and type chips; **Include subfolders** searches the tree below (up to 5,000 matches).
    Housekeeping folders (`@eaDir`, `#recycle`) and dot-files stay hidden unless asked.
  - **Copy**, **Move**, **Delete** and **Zip** run as background jobs with progress and
    Cancel, one at a time. Name clashes: keep both `(2)`, skip, or replace (folders merge).
    Files are written as `.part` and renamed when complete; a move across disks deletes the
    original only after its copy is complete; Delete goes to `#recycle` unless permanent.
  - Zips are streamed to disk (ZIP64 for big archives), storing media as is.
  - **Upload** (button or drag-and-drop, Tools upload cap) and **Download** (one file as
    is, several items or a folder as a streamed zip); double-click opens photos, PDFs, text
    and video in a tab.
  - Tick boxes appear only after **Select**; without them a click selects one row and a
    tap on a phone opens it. The action bar stays in place, its buttons disabled until
    something is selected.
  - **Favorite folders**, shared by the household. **☆ Favorite** on the selection bar saves
    the selected folders, each with an optional description. Files in the selection are
    skipped. The **Favorite folders** card lists each path with its description; a click
    opens the folder, and ✕ removes it after a confirmation.
  - A `file-center` CLI does the same: `ls`, `find`, `mkdir`, `cp`, `mv`, `rm`, `zip`,
    `upload`, `download`, `fav-ls`, `fav-add`, `fav-rm`.
- **Video Library Preparation** — gets a folder of `.mp4` files named
  `NSIS-0449 (some note).mp4` ready for the Video Library's intake.
  - Pick an **Input folder** and an **Output folder** with Browse; both must be inside a
    root folder an administrator sets (blank = off).
  - **Start Processing** looks each video ID up and builds `<Output>/NSIS-0449/` holding
    the video copied as `NSIS-0449.mp4`, the cover as `fanart.jpg`, and `NSIS-0449.nfo`
    with what the source knows plus `<personal_note>`, the note from the file name.
  - Sources, tried in turn until one finds the video: **r18.dev** (English titles), then
    **libredmm**, **JavBus** (English pages) and **Jav321** (both libredmm and Jav321 in
    Japanese). A source that fails 3 lookups in a row is left out for the rest of the
    run; the run only gives up when every source has been left out. The Log names each
    source tried and why it passed.
  - **Clean up input after each item being process** moves each video into its folder —
    instant when both folders are on the same NAS volume — so the input is gone once the
    folder is complete; a failure moves it back. Off, the video is copied (a quick
    copy-on-write clone where the volume allows) and the input files are never touched.
    The Log times each move or copy. The switch starts on.
  - **Download screenshots** (starts on): two screenshots per video, saved as
    `NSIS-0449_SS_01.jpg` and `NSIS-0449_SS_02.jpg` beside `fanart.jpg`; one that fails is
    skipped for the next. When the finding source's cover fails, the other sources are
    asked for theirs. PNG and WebP pictures are saved as JPEG.
  - **VR Video**: each sub-folder of the input folder is one video, named after its ID
    (`DEVR-066 (some note)`), and every `.mp4` in it is a part of that video. The parts are
    moved or copied together into `DEVR-066\` under their own names, all or nothing; with
    clean-up on, the emptied input sub-folder is removed. Loose `.mp4` files at the top
    are left alone in this mode, and a folder of more than 20 parts is skipped.
  - A file is skipped and left alone when its name has no video ID, an earlier file had
    the same ID, its folder already exists, or no source knows it. A failure while a
    folder is built removes the half-built folder.
  - A progress bar and a Log show every step; **Stop** finishes the current file, then
    stops. A `video-prep` CLI runs the same thing.

## Household

- **Recipes** — tabs, record view, picture resize, and an import.
- **Receipts** — multi-file HSA receipts.
- **HSA Tracker**.
- **Home Products** — what the household has bought, each with a four-tab editor: **Main**
  (brand, suggested from brands already entered; product name; model and serial numbers;
  type; a link that opens the product page; tags), **Product information** (a picture,
  dropped or browsed, plus description, features and specification), **Purchase Info**
  (where from, when, and for how much) and **Personal** (a note and a 1-10 star rating).
  Types, brands, vendors and tags are lists of their own on **Types, Brands, Vendors &
  Tags**; a new one typed in the editor joins its list. Each brand can carry a **logo**
  (PNG/JPEG/WebP/GIF, up to 256 KB), shown with the brand name as a badge in the list, in
  the top-left corner of each card and on each CoverFlow cover; a brand without a logo
  shows a name-only pill. Each product has a **Status**, In use or Not in use; a **Show**
  switch (In use by default, remembered per device) filters the List, Cards and CoverFlow,
  the List's selection bar can **Mark in use / Mark not in use**, and the Household Home
  tile counts in-use products. A second picture, **Product Image 2**, is swapped in on
  hover on the cards and the CoverFlow cover. Saving a product with both pictures changed sends them in one request, so the save is one upload and one refresh. The CSV import takes a Status column. **Import** brings products in from a CSV with saved
  column mappings, matching an existing product on its serial number, or on brand, name
  and model. A **View** switch, remembered per device, shows the products as a **List**,
  as picture **Cards** (desktop only) or as a **CoverFlow** of their pictures.
  - **Documents** — a product can link to any number of Document Library documents: a
    manual, a warranty, a receipt. On the editor's Main tab, **Upload…** files a new
    document (title "Brand Product Model manual", category **Manuals**, the product type
    as a tag, all editable) and links it; **Link existing…** searches the library;
    **Unlink** drops the link and keeps the document. A small **book** button opens them,
    on each card and in the List's Documents column: one document opens straight away, several
    show a short list. A document that has left the library shows as missing. Needs
    access to the Document Library as well; without it the feature is hidden. Deleting a
    product keeps its documents. From the terminal: `products --documents`,
    `--attach-document`, `--link-document`, `--unlink-document`.

## Clips

Rich-text notes that stand on their own — paste an email, keep a reference, jot something
down.

- **The header row, on every tab:** a search button beside the menu (lands on the home
  screen's results), clips at a glance ("214 clips · last kept yesterday") and a **+ New
  clip** button that opens the composer on the home screen.
- **Home screen** — four tabs, **Most recent**, **All clips**, **Drawing** (clips with a
  drawing; an encrypted clip's drawing stays hidden, so it isn't listed) and **Checklist**
  (clips with tickable lines); a clip with both shows in both. A filtering card (text,
  category, tag, carried in the URL so a filtered list survives a refresh), a write/edit
  panel and the clip cards, on a board whose columns are a fixed width so a wider window
  shows more cards. Writing keeps headings,
  lists, links and **tables** from a paste and drops the sender's fonts and colours so a clip
  reads in the app's theme, telling you what it removed. Pasted images are stored separately
  and resized. Tables are preserved but their rows and columns cannot be edited.
- **Drawings** — a drawing pad (finger, pen or mouse; inks, pen sizes, eraser, Undo,
  Clear) whose picture sits in the clip and stays editable, because the strokes are kept
  beside it. A **Take a note…** bar on the home screen starts a clip as text, as a
  checklist or straight on the drawing pad. A card shows a clip's first drawing; a sealed
  clip never does.
- **Categories & Tags** — two managed lists, as the Journal has, creatable inline while
  writing, each with an uploadable icon.
- **Recycled Clips** — deleting a clip moves it to a bin with its categories, tags, images,
  checklist and journal links, and a sealed clip stays sealed. Restore it, delete it for
  good, or empty the bin; nothing is purged automatically.
- **Encryption** — any clip can be sealed behind a password with a hint, using the same
  scheme as a journal entry. Clips are shared, so anyone with the password opens one and
  **forgetting it loses the clip for everyone**. Categories and tags stay readable on a
  sealed clip; its text is not searchable.
- **Attach a clip to a journal entry** from the clip's *Attached to* block, which searches the
  journal, or from the journal side with **+ Clip** on the entry form; the entry then carries a
  paperclip that opens its clips. A clip exists independently — deleting an entry never
  deletes it. An encrypted entry can carry an unencrypted clip.
- A `clips` CLI: list, show, add, link and delete (to the bin, or `--forever`), plus
  `recycled`, `restore`, `purge` and `empty-bin`.

## Documents

Filed household paperwork — leases, warranties, manuals — with the files themselves kept
on a folder on the NAS.

- **One screen, no tree or bottom bar** — the first module on the one-screen UI. The module
  name carries a menu that spins out beside it (every section); a section opens
  as a closable tab under the name, and editor pages open in the same tab area. Open
  tabs are remembered per device. Home, the bell and the profile menu float top-right as a
  small pill.
- **The header row, on every tab:** a search button beside the menu (its field opens in
  place and lands on the home screen's results), the library at a glance ("312 documents ·
  last filed 3 days ago") and a **+ File document** button.
- **Home screen** — every document with its attachment count and size, a filter box (text,
  category, tag), the links into filing and editing a document, and **bulk edit**: tick
  several documents and add or remove categories and tags, or recycle them, in one step.
  **Export all document files** downloads every attachment of the ticked documents as one
  zip (`documents-<date>.zip`), one folder per document; files missing from the share are
  skipped and named afterwards. Also from the terminal: `list-documents --ids 3,7 --zip out.zip`.
  A row's actions — **Show files**, **Download all**, **Edit**, **Delete** — are icon buttons
  in a bar that appears over the hovered row, docked at the right of its title (always visible
  on touch, and on its own line under the title on a phone). Each has a hint naming the
  document; the two file actions grey out on a document with no files.
- **Search inside files** — each attachment's text is read once (an embedded PDF text layer,
  or OCR for scans) and indexed; a **Search inside files** toggle makes the filter box look
  there too. An **OCR / Re-read** button beside a title reads one document on demand and shows
  what it found. A **Document text indexing** background job (off by default) does the rest on
  a schedule, and a `documents-index-text` CLI can fill and search the index.
- **Prefill Templates** — named sets of title, description, categories and tags that the New
  Document form can start from; applying one fills only blank fields. A template can be
  disabled without deleting it, and a `documents-templates` CLI manages them.
- **Prefill Category/Tags Combo** — on New Document and on Edit alike, a button above
  Categories opens the saved combos: pick a group's tile, then one of its combos (search
  spans every group, matching names, groups, categories and tags). A combo **replaces**
  both lists rather than filling blanks, so it also fixes a mis-filed document; it applies
  at once, without asking. The combos and their optional **groups**
  (each with an uploadable icon) are managed on Categories & Tags' second tab, *Prefill
  Tags & Category Combo*; deleting a group moves its combos to Ungrouped, and deleting a
  category or tag also removes it from every combo. Not offered in bulk edit. A
  `documents-combos` CLI drives the same.
- **Document Tree** — browse by category, narrow by tag, and read a document beside the list.
- **Keywords** — the words the library actually contains, ranked by how many documents use
  them (with total uses beside it), counted across titles, descriptions and the text read out
  of the files. A filter box narrows the list as you type; clicking a keyword lists the
  documents that contain it. An **ignored words** list, like the Journal's, hides noise such
  as a letterhead or a surname from the ranking — searching still finds those words.
- **Attachments** — one or more files per document. Images and PDFs display inline;
  anything else downloads, and **Download all** streams a zip. A file moved by hand on the
  share leaves the attachment listed and the download answering 404.
- **Duplicate detection** — every upload is hashed; the editor warns when a file is already
  attached to another document, but never blocks it. A `documents-backfill-hashes` CLI
  hashes older files.
- **Delete asks about the files** (default: keep them), and even when deleting them the
  folder is moved aside to `_deleted/` rather than removed.
- **Recycled Documents** — a deleted document moves to a bin with its categories, tags and
  attachment index. Restore it (under a new id if the old one is taken, with its file paths
  rewritten), delete it for good, or empty the bin.
- **Categories & Tags** — two managed lists, each with an uploadable icon.
- **Configuration** — the document folder, and the size and count limits an administrator
  sets under Admin → Configuration → Application.
- Shared among everyone granted the module, and not encrypted. A `list-documents` CLI:
  list, filter, show one in full and `--zip` it.

## Code Library

A shelf of reusable code snippets, kept as plain text so a snippet comes back byte for byte.

- **The header row, on every tab:** a search button beside the menu (lands on the home
  screen's results), the library at a glance ("87 snippets · last added 5 days ago") and
  a **+ New snippet** button that opens the editor right where you are.
- **Home screen** of cards (or a list, remembered per reader), each a syntax-highlighted
  block with a **Copy** button that copies the whole snippet, its language, search and
  category/tag filters. When a card's preview is cut short, **double-clicking** the code
  box (or Enter / Space) shows the whole snippet, and again folds it back.
- **Highlighting follows the theme** — token colours are drawn from the running theme and
  held to readable contrast against its paper, so light, dark and home-made themes all
  work.
- **Categories and tags**, **pinning**, a **card tint**, a **source URL** and **notes** on
  each snippet, and per-snippet **encryption** using the same scheme as the Journal and
  Clips.
- **Recycle Bin** — delete only moves a snippet to the bin; restore, delete for good or
  empty it there. An **Instructions** panel explains the module.
- A `code-library` CLI lists, shows (verbatim), adds, edits, pins, colours, labels, bins,
  restores and purges. Sealing is deliberately web-only.

## Video Library

A catalogue of the .mp4 videos on the NAS, modelled on Documents. Videos arrive in an
**intake folder** — dropped there on the NAS, or uploaded from the Intake screen — and
filing one **moves** it into the **library folder**.

- **One screen, no tree or bottom bar.** The menu beside the module name spins out as two columns — **Watch** and **Manage** — and a section opens as a closable tab; New and Edit video open as tabs too. On a phone the columns line up with the screen edges.
- **The header row, on every tab:** a search button beside the menu (lands on the home
  screen's results), the library at a glance ("862 videos · 342 short · last filed 2 days
  ago", short videos counted apart) and a **+ File videos** button that opens Intake.
- **Intake** has a **Source** switch: **Intake from a folder** (first, the default),
  **Pick files on the NAS**, or **Upload a file**, which sends one video file of at most **500 MB** from this device into
  the intake folder, with a progress bar and Cancel, then opens the New Video form for it.
  The cap is checked before sending and enforced again by the server as the bytes arrive;
  a name already in the folder is refused. The upload box warns that a NAS reverse proxy
  may impose a lower limit of its own.
  **Upload several files** does the same for many videos at once: each is uploaded in turn and the whole
  batch is filed under one category and tag list (with the combo prefill). An upload that failed, or that you
  removed before filing, can be deleted from the intake folder again.
- **Intake from a folder** — pick a release folder
  anywhere on the NAS with the folder browser (`ABP-073 [Prestige] - some text`), see what
  it holds, and **File it**. The form opens filled: the **video ID** from the folder name
  (the `[company]` is ignored), the **title** from its text after ` - `, the
  **description** from `<ID>.nfo` as `key = value` lines (Title, Tagline, Plot, Genre,
  Actor), the **tags** from its genres (a genre holding `a, b, c` gives three tags; a
  tag not yet in the list is created on save), the **Personal note** from its
  `<personal_note>` (what Tools → Video Library Preparation writes; cut to 2,000 characters,
  with a note on the form when it was), every `.mp4` as the parts in name order, and
  `<ID>.jpg` as the **thumbnail** — or `fanart.jpg` when there is no `<ID>.jpg` — and any
  `<ID>_SS_##.jpg` (up to 3, what Video Library Preparation downloads) as the
  **screenshots**; with those, Autopilot grabs no frames. A missing
  `.nfo` or picture only leaves that blank, and
  the form says so. Filing moves the video file(s) and the `.nfo`. A title from the folder
  name or the `.nfo` longer than the 400-character limit is simply cut to fit.
  - The `.nfo` goes beside the video, named like it: `ABP-073.nfo` beside `ABP-073.mp4`,
    or beside `ABP-073-part1.mp4` for a video in parts. It never overwrites a file; a
    taken name gets `-2`.
  - If any move fails, every file goes back to the folder.
  - The pictures (`<ID>.jpg`, `fanart.jpg`) and anything else stay in the folder.
  - **Erase source folder after intake** (Configuration → Intake, admin-only, **off** by
    default): on, the last step of filing asks *"The Video record is filed. Erase the
    selected folder …?"*. Yes erases the folder with every file and sub-folder left in it;
    No leaves it. The intake and library folders, anything holding or inside them, and a
    drive or share root are never erased. CLI: `erase-source-folder [on|off]`, and
    `file --folder … --erase-folder yes`.
  - Deleting the video for good with its files deletes its `.nfo` too; recycling leaves it.
  - **Check for duplicate video ID before saving** (Configuration → Intake, admin-only,
    **on** by default; all three kinds of intake): once intake has read the video ID, the
    New Video form asks *"Would you like to open the existing <ID> in separate tab to
    check it?"* if another video already has that ID. Yes opens that video's editor as
    its own tab beside the form. A red line stays under the Video ID field, and the
    check runs again when the ID is typed over. It uses the same rule as Save (case-blind,
    exact). Autopilot is never asked. CLI: `check-duplicate-id [on|off]`.
  A folder inside the library is refused. A folder **inside the intake folder** can be
  previewed in the summary (below); one elsewhere on the NAS can't, and gets no frame
  grab — the player only reads the configured folders.
- **Pick files on the NAS** — for a folder holding many releases side by
  side. Browse **inside the intake folder only** (never out of it), filter the list (every
  word must match), and tick a video file — or several, as **one video's parts** in tick
  order. Only video files are listed; each shows the `.nfo` and `.jpg` its video ID finds.
  - The file is named `<ID> (description).mp4`. Its related files are `<ID>.nfo` and
    `<ID>.jpg`/`.jpeg` in the same folder, matched ignoring case and the separator
    (`ABP-4444`, `abp4444`, `ABP_4444`), the exact name before a longer one
    (`ABP-4444-poster.jpg`); a longer ID (`ABP-44440`) never matches, and `fanart.jpg` is
    never used.
  - The form opens filled: the **ID** from the file name; the **description** is the
    `( … )` text, then the `.nfo`'s `key = value` lines after a blank line; the **title**
    is the `.nfo`'s title, else the `( … )` text; **tags** from its genres; **actors** from
    its actor names and `<artist>`s; the **thumbnail** from `<ID>.jpg`.
  - Filing moves the video file(s) and the `.nfo` (beside the video, named like it), then
    **deletes `<ID>.jpg`** for good once the video is saved. A failed delete leaves the
    video filed and says which file is left.
  - **Same-name files move too**: picking `A123.mp4` also moves every
    `A123.<ext>` in that folder (`A123.srt`, `A123.txt`), exact name only, case ignored,
    into the library beside the video and renamed like it (`ABP-4444.srt`; `-2` if taken).
    Each part brings its own. Other video files are never swept up. They move in the same
    step as the video, so a failure puts every file back. The form lists them first. A
    **delete for good** removes a part's same-name files with it; recycling leaves them.
    Every other file in the folder is untouched.
    The related files are found again on the server from the file's name, never taken
    from the browser. A frame can be grabbed from these files — they are inside the
    intake folder, which the player reads.
- Both pickers show what they found in an **Intake Preview Summary** card (video file(s),
  ID, `.nfo`, thumbnail) with **File it** underneath. Its nested **Video Preview** card,
  collapsed by default, plays the source video inline, with a part picker for several
  parts; nothing streams until it is opened.
- **Intake queue** — file many videos one after another, each through the usual New Video
  form. One queue for both pickers, shown under them:
  - Intake from a folder has **Add to queue** beside File it, and **Queue several
    folders…**: the folder browser with tick boxes (ticks kept between levels, **Tick all
    shown**, already-queued folders locked), then **Add N to queue**. Pick files on the NAS
    starts with a choice: **Choose files for single entry** (File it, no queue) or **Queue
    several files**, where each ticked file is queued as its own video and the ticks clear.
  - The queue sits in one **Queue** card with two tabs, **Queue Items** (each marked
    "#1 of N"; adding brings it forward) and **Log**.
  - A folder, or a picked file, already queued is refused. The queue holds at most the
    **Queue limit** (Configuration → Intake, admin-only, 1–500, **50** by default).
  - **Start queue** opens the first item's form, with a **"Queue · video n of N"** bar
    (**Skip**, **Stop queue**) and a **Queue log** above it. Saving opens the next item's
    form instead of Home; after the last, Intake shows the log with the tally ("N filed,
    M skipped"). An item that can't be read any more shows its error and can be skipped.
  - While it runs, the save, picture, erase and failure messages go to the log instead of
    toasts. The log keeps every line until **Clear**; only if this browser tab's storage
    fills up are the older half dropped, with a line saying so, so the queue itself is
    always kept.
  - With **Erase source folder after intake** on and folders queued, Start asks **once**
    whether to erase each folder after its video is filed, instead of a prompt per video.
  - **Autopilot start (N)** runs the same queue with no clicks. Each form fills from its
    parsed data, captures **2 sample screenshots** (as the button below does), and takes a
    **thumbnail from the 5th frame** (30 fps assumed) when the folder brought none. It then
    waits the **Autopilot pause** and files itself. The pause is set in Configuration →
    Intake, admin-only, 0–60 seconds, **1** by default. A video that can't be filed (no
    title, no length, a refused filing, an unreadable folder) is logged and skipped. The
    bar reads "Autopilot · video n of N" with **Stop autopilot**. The end is a toast and log
    line: **"Autopilot is done for N entries."**, with the skipped count when any were
    skipped. The erase question, when it applies, is asked once before it starts.
  - **Autopilot (N) on server** does the same filing in the background on the app server,
    so the browser can be minimised or closed. The queued items move to the server; the
    **Autopilot on server** card on Intake shows its status, **Stop autopilot**, and its
    log in the same words, refreshed every 2 s, from any tab or device. Frames come from
    **ffmpeg** (Configuration → Intake → **ffmpeg path**, admin-only, with **Test**; blank
    finds the SynoCommunity ffmpeg 8, then 7, then `/usr/bin/ffmpeg`, then the PATH). There
    is no pause between videos. One run at a time. A stopped or broken run offers **Back
    to the queue** for what it never reached; **Clear** forgets a finished run. The run
    lives in memory: a restart loses the live view but never a filed video, and every line
    also goes to the System Log (source `video-library/autopilot`; DEBUG adds each frame
    grab's time and the server's memory). CLI: `video-library autopilot --folders "a|b"
    [--pick DIR --names "x.mp4,y.mp4"] [--erase-folder yes] [--categories "JAV,Drama"]`.
  - **Autopilot categories**: a picker on the Queue card, the same one as the New Video form,
    limited to existing categories. Both Autopilots file every video under the picked
    categories, **JAV** by default; the first one picked is the folder each video is filed
    into, and an empty pick files as JAV. The start line in the log names them. The pick is
    kept with the queue in this tab; **Start queue** ignores it (those forms still start on
    JAV).
  - The queue and its log live in the browser tab's session storage: they survive a reload,
    are gone when the tab closes, and no other device sees them.
- **Short videos (several at once)** — for many small clips. Browse inside the intake
  folder, filter, tick files (**Tick all shown** ticks every file the filter shows), set
  the batch's **categories** (**Short Video** already chosen) and **tags** (or a
  **Prefill Category/Tags Combo**), and **File N videos**.
  - Each file becomes its own one-part video: the **title** is its file name without the
    extension, **no video ID**, the **length** from its header, **VR** only when the header
    says so, **no thumbnail**, no `.nfo`, and **no duplicate check**.
  - Files land under their own names in `Short Video/MISC/` (a taken name gets `-2`).
  - Files are filed one by one, sent in chunks of 25 with a progress bar: one that fails
    stays in the intake folder and is listed with the reason, and the rest go on. The
    filed files leave the list, ready for the next group with its own tags.
  - CLI: `video-library file-shorts --pick DIR --names "a.mp4,b.mp4" | --all [--tags …] [--categories …]`.
- **Intake with metadata** (Manage group, under Intake) — Video Library Preparation and
  Intake's **Autopilot on server** in one background run, for videos that arrive with no
  `.nfo` or cover. The Intake screen and Tools → Video Library Preparation are separate and
  unchanged.
  - An **Instruction** card at the top shows what the input folder should look like and
    what each video becomes before it is filed.
  - Choose an **Input folder** with Browse (inside the Video Library Preparation root
    folder); there is no output folder. In the input, each video is either an `.mp4` file
    named `<ID> (note).mp4` or a sub-folder named `<ID> (note)` whose every `.mp4` is a
    part. **Read input folder** lists them with their IDs; ones with no ID, no `.mp4` or a
    repeated ID can't be queued. Tick them and **Add to queue**.
  - The queue has its own **Autopilot categories** pick for the whole queue (JAV unless
    changed; the first is the library folder) and **Autopilot tags**, added to every
    video's tags from its metadata (a tag it already has is kept once; empty adds none),
    then **Start Autopilot on server**. The CLI takes them as `--tags "a,b"`.
  - **When the video's ID is already in the library, nothing is done for it**: no lookup,
    no download, nothing moved. The log names the video that holds the ID.
  - For each video, the run looks the ID up (r18.dev, then libredmm, JavBus, Jav321) and
    builds `<ID>/` in a hidden `.intake-work` folder inside the input, with `<ID>.nfo` (with `<personal_note>`), `fanart.jpg` and two
    `<ID>_SS_0n.jpg` screenshots. It moves the video in (a file renamed `<ID>.mp4`, a
    folder's parts keeping their names), or copies it with **Clean up input** off. Then it
    files that folder exactly as Intake's Autopilot does: the cover as the thumbnail, the
    screenshots as the screenshots, and no frames grabbed.
  - **When no source knows the ID, nothing is done for that video.** The input is left as
    it was and the log says why.
  - **When the run ends** (finished, stopped or failed), `.intake-work` is removed. A
    video that was built but not filed is put back in the input under its own name. If the
    server restarted mid-run, the next run in that input folder puts the videos back first.
  - Its own run card and log, its own queue (kept in this browser), and its own **Queue
    limit** on Configuration. It shares the intake folder, the library folder and ffmpeg
    with Intake. The log also goes to the System Log as `video-library/intake-with-metadata`.
  - CLI: `intake-with-metadata --in <folder>` lists; add `--all` (or
    `--names "a.mp4|folder"`) to run.
- Each intake source has its own **Instruction** card (closed by default) with the
  steps, the naming it expects, what fills the form, what happens to the files, and
  examples.
- `.nfo` `<artist>` names join the actors for every intake that reads a `.nfo`.
- The **New Video form** opens filled with the length (read from the mp4 header) and a
  guessed video ID, title and VR flag. It also takes the thumbnail and screenshots —
  uploaded, or grabbed from the intake file — and saves them as soon as the video is filed.
  **Capture 2 sample screenshots automatically** (on the "Use a frame from the video" card,
  New and Edit) seeks the shown part to two random points, one in each half of its middle
  15%–85%, and adds both frames. With one slot left it takes one; with none it is off.
  Categories start as **JAV**; a prefill template's categories replace that untouched JAV.
- **Filing** moves the file(s) to `CATEGORY/PREFIX/CODE.mp4` — under the video's first
  category, then grouped by the video ID's prefix (`Drama/3DVR/3DVR-344.mp4`), or into
  `CATEGORY/MISC/` under their own names when there is no clear prefix. **A category is
  required**: a video filed or saved with none gets **MISC**. A category name is made safe
  as a folder name. A clash gets `-2`. **Changing the first category on Edit moves the
  video**: parts, thumbnail, screenshots and `.nfo` go to the new category folder, same
  prefix folder and names (`MISC/ABP/ABP-073.mp4` → `JAV/ABP/ABP-073.mp4`); a name already
  taken there refuses the save with nothing moved, and a failed move puts everything back.
  Changing the ID never moves or renames a file. Parts added later join the first part's
  folder. The Intake screen's **How filing works** card spells all of this out.
- Each video has a **video ID** (unique, optional), **title** (up to 400 characters), **description**, **length**,
  **VR** flag, **language** (Japanese, Chinese, English), **captions** flag, its **parts**
  (each with its original name, size and length), **categories and tags** (managed, with
  icons drawn at 40px in the managers and tree, 32px as chips), a **thumbnail** and up to **three screenshots** (on Edit they live on an **Art** tab; **Save** and **Back** stay pinned top-right on every tab) — uploaded, or grabbed from a
  paused part, and shrunk. Both are saved as files beside the video, named after its
  video ID (`ABP-073.jpg`, `ABP-073-01.jpg`…).
- **Home screen** lists every video with its thumbnail, filters by text, VR/flat, category
  and tag, and plays it (VR opens in the headset where the browser offers it). A **View**
  switch (remembered per device) shows the same videos as a **List** — a Thumbnail column,
  then a Title cell led by the video ID pill, with the description wrapped to at most three
  lines and the row actions floating at the cell's upper right on hover — or as **Cards** — the
  thumbnail with its length, VR and favourite marks, then title, video ID, description,
  categories and tags, and Play; the row actions sit on each card — or as **CoverFlow**:
  the thumbnails as 3D covers on a mirror floor, the centred one facing you with its
  title, video ID, rating, description, actors and Play underneath. On a desktop it's a
  long row you drag, scroll sideways, arrow-key or slide through; on a phone it's a stack
  of cards you swipe. Clicking the centre cover opens the video's editor. A phone offers
  List or CoverFlow (no Cards). Bulk actions (tick several, Favorite / Add to album) are
  on the List only.
  - **🎲 Random video** opens a panel above the list that draws one video at random from
    the videos shown (the screen's filters and short-video rule apply), optionally
    narrowed by tags first (each narrows; a count shows how many match). The pick shows as
    a card with Play and the usual actions; **Pick another** never repeats the one shown.
    CLI: `video-library random [--tags "A,B"] [--shorts]`.
- **Short Videos** (Watch group, under Home screen) lists every video in the **Short Video**
  category as a plain list — title, tags, length, no thumbnails. Narrow it by text, by
  tags (each one narrows) or with **Filter by combo** (a saved combo's tags). Press
  **Select**, tick some or every row shown, and **▶ Play selected** plays them one after
  another, in list order or **Shuffle**d (redrawn after each run), until the last ends;
  ✕ or Escape stops. Clicking a title opens its editor. A mix of flat and VR (or an AVI)
  can't play as one run, and a VR run doesn't play on a phone, as with Play album.
  - The **Home screen** leaves short videos off unless **Show short videos** is ticked
    (`?shorts=1`), or its category filter is Short Video. The Video Tree, Library Entries
    and the other screens list them as usual.
  - CLI: `video-library shorts [--tags "Cat,Funny"] [--search …]`.
- **Library Entries** (Watch group, under Home screen) is every video through a filter,
  modelled on Journal → Entries. A **Filtering** card holds a **Saved filter** box
  (grouped by each filter's category), **New filter** / **Edit** / **Delete**, and the
  filter in plain English.
  - The builder makes groups of rows (field, test, value), each group matching all or any
    of its rows. The fields are title, video ID, description, any text, personal note,
    category, tag, actor, language, VR, captions, favorite, thumbnail, rating, length in
    minutes, filed and updated dates.
  - **Apply without saving** shows the filter at once. **Save** names it, with an optional
    category and description. Saved filters are shared by the household.
  - **Another screen opens it already filtered** with
    `/modules/video-library/entries?filter=<query>`, in Journal's grammar:
    `category = Drama, Comedy and vr = yes`, `title ~ beach`, `tag != Spam`,
    `rating >= 4`, `length = 30..60`, `tag is empty`, `(a or b) and c`. Quote a value with
    a comma or "and" in it: `actor = "Aoi, Sora"`. A saved filter opens as `?saved=<id>`.
  - An unreadable filter or a deleted saved filter is reported above the list, which then
    shows every video.
  - Meta Data's **categories, tags and actors** each have a **Videos** link here, and an
    actor's works dialog has **Show in Library Entries**.
  - The list is a copy of the Home screen's (List / Cards / CoverFlow, the same row and
    bulk actions), with its own remembered view and columns.
  - CLI: `video-library entries --filter "…" | --saved ID`, `filters`, `filter-save`,
    `filter-delete`.
- **Delete** (a row action, and a button on the Edit form) asks whether to also delete the files: unticked sends the entry to
  **Recycled Videos** with its files left in place; ticked removes entry, every part's file
  and screenshots for good. The bin restores, or deletes for good with the same question.
- **Favorites** — one list for the household: ♡ a video on the Home screen, the Tree or
  Edit (or a ticked selection) to keep it; each favourite can carry a short note.
- **Albums** — named, ordered sets of videos, like Picture Gallery's: add with "Add to
  album…" (one video or a selection, or create an album on the spot), then open an album to
  reorder, take videos out, or **Play album** back to back when every video plays the same
  way. Deleting an album never deletes a video; a binned video drops out of its albums and
  favourites and returns on restore.
- **Performers** — every actor A–Z as a portrait card (headshot, name, video count) in a 3D
  cover flow with shadow and reflection (a swipeable card stack on a phone), with a name
  filter. Click the centre card to see their videos in a second cover flow; hover a cover
  (side ones too) to see its title, details and screenshots below, and click the centre
  cover to play it (with the usual resume prompt). Cards are 300×400, the size headshots
  are stored at, so they stay sharp. A favourite performer has a heart on their card, and
  the heart under the flow toggles the centre card's. A **Favourites only** switch beside
  the name filter shows only hearted performers, and **Only performers with videos** hides
  any performer no video names. A **View** switch shows the performers as **CoverFlow**
  (the default), **Cards** (a headshot grid, two a row on a phone) or a **List** (one row
  each), remembered per device; the filter and both switches apply to all three. Every
  view has Edit (photo + description), **Rename** and the heart per performer. Rename
  changes the name on every video (a typo fix); onto an existing performer the two merge.
  Renaming the open performer follows them to the new name.
- **Library View** — the library as a 3D building to walk through, in the same rooms
  as Picture Gallery's Exhibitions (plank floors, plaster walls, script lettering over
  each doorway). Three rooms in a row: **Performers** (favourites on the first
  bookcase, then A–Z; only performers a video names), **Category**, and **Video ID** (one
  card per code prefix, e.g. `NISS`, with `MISC` last for videos without a code).
  Double-sided stacks stand in aisles off a central walkway, the walls left clear; each
  bookcase has four shelves of portrait cards (the headshot, the category icon, or a
  cover, with the name and video count). Like a library, every bookcase is topped with a
  range label of its first and last names in full ("Wakaba Onoue – Wakui Yuki"), and each
  stack's end on the walkway carries the range of the whole stack. Each room has a
  reading corner by its entrance — a couch, armchair and coffee table on a rug, floor
  lamps, a reading table with chairs, plants — arranged a little differently per room,
  the same on every visit. You can't walk through stacks or furniture; tap-to-walk finds
  the way round them along the aisles. A "Loading the library in 3D…" cover shows until
  the building has drawn. Drag to look,
  click or tap the floor to walk, W A S D or the arrow keys; room buttons jump between
  rooms. Clicking a card opens a **book**: the contents spread lists its videos with
  their covers; clicking one turns the page to a spread with the cover, details and
  **Play** (resume prompt included) on the left and the screenshots on the right.
  Previous / Next turn through the book, Escape steps back. On a phone the book is one
  page and the walk-through keeps tap-to-walk and the room buttons.
  **Go to VR** (shown when the browser offers a headset) walks the same library in a VR
  headset: the left thumbstick walks the way you look (still not through shelves), the
  right one turns. Each controller casts a ray; the trigger on a card opens the book as
  a two-page board in front of you — contents, then a video's cover, details,
  screenshots and Play, with Previous / Next and Close. Play hands over to the VR video
  player, resuming from your saved spot without asking; a flat video plays in the browser
  window.
  A **Library settings** card above the building dresses each room (a tab per room),
  for the whole household, in the same fields as Exhibitions' Room settings: **size**
  (Small, Medium, Large, Huge — wider, with more bookcases to a stack, and taller; the
  room still deepens with its cards), **floor** (wooden planks or carpet: a drawn carpet
  in six patterns, in the theme's colour or five others, or a Carpet picture from the
  texture library), **wall finish** (plaster, damask, striped wallpaper, wood panelling,
  brick, concrete, linen, or a Wall picture from the texture library, tinted by the
  colour), **wall colour** (the theme's or one you pick), and **Furniture** and
  **Potted plants** switches, and **A movie projector**: a projection screen on the reading corner's side wall and a projector hung from the ceiling. In a room with one, a video's page offers **▶ Project** (per part), which walks you to a seat in front of the screen, dims the lights and plays the file with sound; Stop or the last part's end brings the lights up. VR videos keep Play in VR, and a projection records no position. Each room saves on its own and can be reset. CLI:
  `video-library library-rooms`.
- The nav is grouped: **Watch** (Home, Favorites, Albums, Performers, Library View, Bookmarks, Tree, Keywords), and
  **Manage** (Intake, Meta Data, Custom View, Review, Recycled, Configuration).
- **Video Tree** browses by category, narrows by tag, and shows the picked video below the
  list with its pictures and a Play button.
- **Keywords** ranks the words titles and descriptions use; pick one to list its videos,
  ✕ to stop ranking a noise word.
- **Prefill Templates** — named sets of description, categories, tags, language, VR,
  captions, personal rating and personal note that the File a video form can start from.
- **Prefill Category/Tags Combo** — on File a video and on Edit alike, a button above
  Categories opens the saved combos: pick a group's tile, then one of its combos (search
  spans every group, matching names, groups, categories and tags). A combo **replaces**
  both lists rather than filling blanks, so it also fixes a video tagged wrongly; it applies
  at once, without asking. The combos and their optional **groups** (each
  with an uploadable icon) are managed on Meta Data's third tab, *Prefill Tags &
  Category Combo*; deleting a group moves its combos to Ungrouped, and deleting a category
  or tag also removes it from every combo. A `video-library-combos` CLI drives the same.
- **Merge tags** (Meta Data → Categories & Tags → Tags card): tick two or more tags,
  press **Merge…** and type the tag to replace them with. It can be a new tag, an existing
  one, or one of the ticked ones, which is then kept. After a confirmation, every video
  carrying any ticked tag carries the new one instead, binned videos and saved combos
  included, and the old tags are deleted. It all happens in one transaction: if any step
  fails, nothing changes. The new tag starts with no icon or description.
  `video-library merge-tags --from "A,B" --to "C"` does the same from the terminal.
  A merge also swaps the old tags in every Intake Tag parsing rule's targets, keeping one.
- **Rename a category or tag** (Meta Data → Categories & Tags, the **Rename** button on a
  row): fixes a typo everywhere in one transaction: every video, binned videos, saved
  combos and (for a tag) Intake Tag parsing rule targets. The renamed item keeps its
  description and icon. Renaming onto a name that already exists merges the two: the
  existing one keeps its own description and icon, taking the old one's only where blank.
  Changing only the capitalisation re-spells. A renamed category's video files **stay in
  the folder they were filed in** (Min's call); they still play, since each file's path
  is stored. `video-library rename-tag|rename-category --name OLD --to NEW` does the same
  from the terminal.
- **Intake Tag parsing** (Meta Data's fourth tab, migration 0215): rules that rewrite the
  tags intake parses from a metadata folder's `.nfo` genres. Each rule names an **input
  tag** (matched whole, ignoring case) and either maps it to one or more tags (`AAA` →
  `BBB`, or `BBB` + `CCC`) or, with **Do not add**, drops it. A tag with no rule is kept.
  The rules run when File a video opens, from a metadata folder or from picked files, so
  the Tags field already shows the result and can still be changed before saving.
  Tags typed on the form or added by a template or combo aren't rewritten, and the
  description's `Genre = …` line keeps the original genres. Rules can be edited and
  deleted; deleting one leaves filed videos as they are. `video-library tag-rules`,
  `tag-rule-save --input AAA --to "BBB,CCC" | --skip` and `tag-rule-delete --id N` do the
  same from the terminal.
- **Video Review** lists possible duplicates (same file size and length) and entries
  whose file is missing from the library folder. Each row has **▶** to preview that
  file from the start (not shown for a missing file, an AVI, or VR on a phone; it doesn't
  save a resume spot) and **✕** to delete the whole video for good (the entry, every part's
  file, and its screenshots) after one confirm.
  **Clean up automatically now** removes the spare copies in one go: after a warning that
  names how many files will be deleted, it keeps the first-filed video in each group and
  deletes every other single-part copy for good, one at a time, while a **Clean-up log** card
  shows `removing <file name>...` for each one with a progress bar. It skips multi-part
  videos, and any group whose kept copy is missing on disk. The CLI does the same with
  `video-library clean-duplicates [--dry-run]`.
- **Configuration** sets the two folders (admin only), each with Browse and Check access,
  and has the **Playback** card's *Resume video when playing again* switch (admin only).
- A `video-library` CLI lists, shows, lists the intake folder, files a video, and prints
  the keyword ranking, the review and the templates.
- **Several files per video.** A release split into parts is filed as one video — tick
  the files on Intake, or "File with its other parts" for files sharing a video ID — and
  the parts are named `CODE-part1.mp4`, `-part2`…. Edit's File card reorders parts,
  removes any of them, and adds a file uploaded from this device or picked from intake.
  Changes apply at once, not on Save. Removing a file the video had when Edit opened
  deletes it, after a warning that says it's deleted whether or not you save. A file
  added during the same edit goes back to the intake folder instead, so adding then
  removing never destroys it (CLI: `video-library remove-part --file ID [--to-intake]`). Removing the only file is allowed, so a file is
  replaced by removing it and adding the new one. Until a file is added, the card says the
  video has none and Save warns. Each part has its own Play button, and playback runs on
  into the next part by itself.
- **Missing files.** Opening Edit's Art tab first checks that each part's file is still in
  the library folder. One that was deleted or moved outside the app shows as "*path* file
  no longer there.", and the frame grabber never tries to play it. `video-library
  missing-files --id N` runs the same check.
- **Video formats.** Intake, filing, upload and playback take **.mp4, .m4v, .mov, .mkv
  and .webm**. **.avi** is taken too, but **catalogue only**, because no browser plays AVI.
  An AVI files, gets its length from its header and shows in every list. Wherever Play,
  Preview, a bookmark's Open or the frame grabber would be, it shows "AVI — can't play in
  a browser", and an album holding one offers no Play album. Thumbnails and screenshots
  for an AVI are uploaded.
  - A filed file keeps its own extension (`ABP-073.mkv`); nothing is converted.
  - The length is read from the file's header: the MP4 reader for .mp4/.m4v/.mov, a
    Matroska reader for .mkv/.webm, a RIFF reader for .avi. When it can't be read, the video is filed with the
    length unknown, to type in on the form.
  - Whether a file plays depends on the browser and the codecs inside. On Intake, a file
    whose format this browser says it can't play is marked "May not play in this browser".
- **Bookmarks.** Mark a moment while watching: **🔖** on the player's toolbar pauses and
  asks for an optional note; in a headset, **A / X** bookmarks at once without one. A video
  can have any number, shared by the household.
  - **Where they're listed:** the Edit screen's **Bookmarks** tab (beside Details and
    Personal), the Video Tree's picked-video panel, and the **Bookmarks** section (under
    Watch).
  - **The Bookmarks section** has three views: **All**, newest first; **By category**;
    and **By tag**. The two group views list the groups with counts; pick one to see its
    bookmarks.
  - **Each list** shows the note, the video, the file and the time, with **Open**, **Edit**
    (the note and the time) and **Delete**.
  - **Opening a bookmark** plays from that moment and shows the note over the picture for
    5 seconds, in a headset too. Configuration → Playback's *Show note on bookmark when
    playing bookmarked video* (admin only, on by default) can turn the note off.
  - **Search:** the Home screen's search also finds videos by their bookmark notes.
  - **Lifecycle:** a binned video's bookmarks come back on restore; removing a part
    deletes its bookmarks.
  - **CLI:** `video-library bookmarks`, `bookmark-add`, `bookmark-edit`, `bookmark-delete`
    and `bookmark-note` do the same from the terminal.
- **Actors.** A video lists any number of actors, lead first, in the order typed.
  - **Editing:** the File a video and Edit forms have an **Actors** picker under Tags. It
    suggests names already used, and typing a new name adds it. A name typed in different
    case joins the spelling already in use.
  - **Metadata folders:** filing from one fills Actors from the `.nfo`'s
    `<actor><name>` entries. The description still gets its `Actor = …` line too.
  - **Finding:** the Home list has an **Actor** filter and an Actors column, cards show an
    Actors line, and the search box matches actor names.
  - **Lifecycle:** a binned video keeps its actors through a restore.
  - **Actor profiles (Meta Data → Performers tab):** every actor, whether
    named on a video or added on the card, with a **headshot** (stored in the database,
    shrunk to 400px) and a **description**.
    - **Add** creates an actor before any video names them.
    - **Edit** sets the description and the headshot (drop or pick an image, or remove it).
    - **Rename** renames the actor on every video. Onto an existing name the two merge: the
      target keeps its own profile and fills only its blanks from the old one.
    - **Delete profile** removes the description and headshot only. Videos keep the name.
    - **The heart** marks a favourite performer, shared by the household. It doesn't need
      a profile, survives Delete profile, follows a rename (a merge keeps it if either
      side had it), and the list stays A–Z. The Performers cover flow shows it too: a
      heart badge on the card, and a heart button under the flow.
    - **Clicking an actor** opens their profile and **works**, each work linking to its
      Edit screen, plus **Show on Home screen** for the Home list filtered to them.
  - **Backfill:** migration 0205 filled Actors for videos already filed, from their
    `Actor = …` description line.
  - **CLI:** `video-library file … --actors "A,B"`, `list --actor NAME` and `actors`, and
    `show` prints the actors. For profiles: `actor --name N` (profile and works),
    `actor-save`, `actor-rename --name N --to M`, `actor-headshot --name N --file F | --clear`,
    `actor-delete` and `actor-favorite --name N [--off]`.
- **Personal rating and note.** Each video has a **personal rating** (1–5 stars) and a
  **personal note**, one shared value for the household. They're edited on the Edit
  screen's **Personal** tab (beside **Details**) and on the Video Tree's picked-video
  panel. A star saves when clicked, and clicking the current star clears it; the note
  saves when you leave the box. A rated video shows small stars on its Home card and
  list row. Both survive the recycle bin. A `video-library personal --id N [--rating 0-5]
  [--note TEXT]` CLI sets them. They can also be set **while filing**: the File a video
  form has both under Actors, saved with **File video** rather than on their own, and a
  prefill template can start them (only when no star is picked and the note is empty).
  CLI: `video-library file ... [--rating 1-5] [--note TEXT]`.
- **Resume where you left off.** The player remembers, for each reader, where they
  stopped in each video (the part and the time), flat or VR, in a window or a headset.
  Pressing Play on such a video asks **Resume** or **Start over** first. Cards, list rows,
  the Tree's picked video and Favorites show a thin progress bar and "Resume at 42:10 of
  58:30". Nothing is kept for the first 10 s, and reaching the last 30 s (or 95%) of the
  last part counts as finished, so the next Play starts fresh. Play album runs from the
  start. A `video-library positions --user NAME [--clear ID]` CLI lists or forgets the
  saved spots. An admin can turn the whole feature off with **Resume video when playing
  again** (on by default) on Configuration's **Playback** card, or `video-library resume
  off`: Play then always starts from the beginning, and saved spots are kept, hidden,
  until it is turned back on.
- **The player** opens full screen with one toolbar — back 10 s, play/pause, forward 10 s,
  previous/next part, seek, time, exit — that hides a few seconds after playback starts
  and comes back when the pointer (or a tap) reaches the lower-right corner. Escape or ✕
  leaves. In a headset, the trigger pauses, and pausing shows a seek bar for the current
  file in front of you: aim a controller at it and pull the trigger to jump there, or pull
  it anywhere else to play on. A thumbstick flick skips ±10 s; the grip exits.
- **On a phone** (Compact layout) the module works as everywhere else and flat videos play;
  VR videos say to use the Full layout.

## Admin

- **One screen (2026-12-31)** — drawn like every module: the name with a spin-out menu
  (six system screens, then Configuration, Content, Display Settings and Screen Layout;
  an accordion on a phone) and each screen as a closable tab. The hero shows "6 users ·
  14 modules · 3 unread messages" and a **Save settings** button, enabled only when a
  settings screen has an unsaved change. The pinned **Administration** tab is an overview:
  one card per group, each screen with a hint dot giving its status (failed jobs, last
  backup, unread messages, counts), and a red line under anything that needs looking at.
  **Reset to defaults** is a danger card on Configuration → Application.
- **Configuration** — module and application configuration (including the **HOME URL**,
  the NAS's outside address that shared links are built on (CLI: `home-url`), the photo-culling
  ceiling, a switch for resizing photos on the server to make strip thumbnails, the
  **Public sign-up** switch, the Camera Roll Sorter's and File Center's root folders and the Code Tester's **VR
  video folder**, whose Save checks the server can open it, and an **outside-service
  request timeout**, 0 = no timeout, for the services with none of their own, and a
  **Security warnings** switch that shows or hides the admin Home banners for unreviewed
  failed sign-ins and suspicious visits — the events are still logged and listed), **Backup Data** (database, attachment and Document Library folders, all required).
- **Display Settings** — Color Themes, Icons (tabbed), Script Fonts, **Tags & Categories**
  (per module, a category chip style and a tag chip style — Classic, Tinted / hollow,
  Ledger stamp, Quiet or Icon-first — with a live preview; Journal, Documents, Video
  Library, and Clips' editor), App Texture,
  Dashboard Widgets, Floating Components, Personal Toolbars (a shortcut can **open in a
  new tab**), Menu Items, Card Frames, Border Weight, Chrome Style, Scratchpad Categories.
- **User Management** — admin-only, including setting another user's avatar and editing
  anyone's preferences.
- **Daily Quotes** — all quotes, with Add quote and Import from newsletter opening as tabs. A quote can be
  **disabled** — kept, dimmed in the list, and never drawn for the home widget — and enabled again.
- **Locations** — Location Manager with Venn and Graph views, bulk location edit, and
  location metadata.
- **System Messages** — the three after-the-fact channels on one screen, as tabs.
  **Security** (itself split into Login and Visit sub-tabs, with the IP allowlist and
  blacklist), **System Log**, and **Message Queue** (readable, deletable, purgeable).
  The System Log records what the code did — **DEBUG** and **OPERATIONAL** lines, each behind
  its own switch (both off by default) in Application Configuration, capped at a row limit,
  with every background job's trigger and finish logged automatically. A `system-log` CLI
  tails and searches it. The open tab lives in the URL (`?tab=`), so each tab can be
  linked directly.
- **Background Tasks** — kept separate, because "did each job run" is a scheduler
  question rather than a log one. The scheduled stock price refresh can be limited to
  **US market days**, skipping weekends and exchange holidays (on by default); *Run now*
  ignores it.
- **SQL Explorer** — schema browser with prose for every table, tables grouped by
  module, BLOB cells fetched on demand, saved statements, table-name suggestions, a
  Table Usage tab, and a Truncate button behind a row-counting warning.
- **Code Tester** — experiments run against the live server. **Test Image Serve Resize
  Load** times server-side photo resizes over a chosen archive folder. **Dependency test**
  checks that the fragile native/WASM dependencies still load and work here — SQLite
  (better-sqlite3), Tesseract OCR, sharp and @napi-rs/canvas — each with its own Test
  button plus Test all. Every result lists its timed steps and the facts that explain a
  break (platform build installed, Node ABI, where the OCR model is read from), and the
  whole report copies as text. The same checks run from the terminal as
  `check-dependencies`, exiting non-zero on a failure. **Video source check** answers "why
  can't Video Library Preparation reach this source from the server?": pick a **Source**
  (r18.dev, libredmm, JavBus, Jav321) and a video ID (blank = `IPX-535`), and **Check R18**
  (or **Check JavBus**, …) walks every link — DNS, a TCP connection over IPv4 and over
  IPv6, the TLS handshake, the home page, the first page a lookup asks, the tool's own
  lookup with every request it makes, and the cover download — carrying on past a failed
  step, then ends with a one-line diagnosis (DNS, no connection, a proxy's block page,
  JavBus's age wall, Cloudflare blocking this IP, rate limiting, a site that never
  answers, the site's own errors). Each reply's telling headers and the start of its body
  are kept; the report copies as text, and `check-r18 [--source javbus] [--id ADN-574]`
  runs the same check over SSH. It is never part of Test all.
  **VR Video** browses the VR video
  folder (set at Configuration → Application, nothing outside it), picks an .mp4, reads
  its header (codec, resolution, frame rate, stream-optimised or not, spherical metadata)
  and asks this device whether it can decode exactly that — the 4K-vs-8K answer — then
  **Play in VR** streams it into a WebXR headset session, or a drag/tilt-to-look window
  without one, in 180°/360° mono, side-by-side or top-bottom — or **Flat** for a regular
  video. The playback log (time to first frame, buffering, dropped frames) copies as a
  report. The button is the shared **`VideoPlayer`** component, which any future screen
  can use with just a file path and a mode.
- **About** — application and system info, memory meters, database files, environment
  variables, deployment history with build logs, Change History, this feature list, and a
  **Code** tab listing the app's registered reusable components — each with what it is for,
  whether it runs in the browser, and where its source lives.
  - **Change History checklist**: each logged change has a checkbox to tick once it has
    been seen working after a deploy (one shared list). Each release shows "checked /
    total" with **Mark all checked** / **Clear checks**, and **Unchecked only** (on by
    default) hides releases already fully checked. By Date view only. CLI:
    `change-checks` (list unchecked, `summary`, `check` / `uncheck` by key or
    `--release <n>`).

## Operations

- **Deploys to a Synology NAS** (ARM), self-migrating, with a deployment history that
  carries the build log, bulk delete and prune.
- **Backups** of the production database taken by a Node script before a release.
- **A verification gate**: typecheck, lint, library boundary, unit tests, and a migration
  dry-run against a copy.
- **A CLI** mirroring the web app — every use-case is callable from both.
