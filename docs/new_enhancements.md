# New enhancements: what to work on next

An evaluation of the codebase as of **2026-12-03** (after `f6c3662`, Camera Roll
Sorter), grouped by module. Every item names the evidence it rests on, so it can be
checked before anyone builds it. Line numbers are as of that commit.

**How to read an item**

- **Size:** **S** is an afternoon, **M** is a few sessions, **L** is a feature in its own right.
- **Flags** say what the item will need under `CLAUDE.md`:
  - **[mig]** a migration
  - **[slot]** icon slots to propose and confirm
  - **[plan]** a plan, approved before any code
  - **[$?]** check the third-party service is free before building
- Items marked *(speculation)* are inferences that weren't proven by reading the code.

This is a suggestion list, not a plan. Anything multi-file still goes through the
plan-then-approve step.

---

## 1. Top ten, across the whole app

The items that buy the most for the least, in suggested order.

| # | Item | Module | Size | Why first |
|---|---|---|---|---|
| 1 | Login throttling, session sweep, sliding expiry | Platform | M | The only real security gap found; the app is reachable from outside the NAS. |
| 2 | Backup **verify** and a documented, tested **restore** | Platform | M | Backups are taken and pruned, but nothing proves one can be restored. |
| 3 | Check encrypted journal entries on screen | Journal | S–M | Built 2026-10-06/07 and still "not yet verified on screen"; encryption that loses data is the costliest bug the app could have. |
| 4 | Fix Clips search (matches HTML markup; `%`/`_` unescaped) | Clips | S | A real bug that a user meets on a plain search. |
| 5 | ~~Refresh quotes per **unique ticker**, with timeouts~~ *done 2026-12-03* | Investments | S | Cuts the Yahoo calls and stops a hung request stalling the scheduled job. |
| 6 | Persistent photo thumbnail cache | Gallery | M | Every thumbnail miss re-reads the original over SMB. |
| 7 | Journal full-text search (FTS5) | Journal | M [mig] | Every journal search is a full scan; Documents already has the pattern to copy. |
| 8 | Use `mus_play_events` (history) + MediaSession (lock-screen controls) | Music | M | The data is already collected and never read; phone controls are the most visible gap. |
| 9 | Realized gains via sell-to-lot matching | Investments | L [plan] | The largest functional gap in the money side. |
| 10 | Refresh the CLI inventory | Docs | S | Part 2 covers about 37 of 90 lib domains. (`MyHomeBase_feature.md` was brought up to date on 2026-12-03.) |

---

## 2. Cross-cutting

### 2.1 Verification debt

- **Shipped but never seen on screen.** Several changelog entries are marked
  unverified when they shipped. Worth a by-eye pass, most consequential first:
  - Encrypted journal entries (Plan 1): "built, not yet verified on screen"
    (`encryption-plans.md:387`)
  - Code Library (2026-11-24)
  - the Today in History calendar dialog and the `Modal` stacking change behind it (2026-11-24),
    which touches every dialog in the app
- **SQLite repositories are mostly untested against a real database.**
  - `new Sqlite*Repository` appears in tests only for expense, household, journal and music.
  - The largest untested repositories:
    - `journal/repository.ts` (2,096 lines)
    - `documents/repository.ts` (1,356)
    - `clips/repository.ts` (1,215)
    - `code-library/repository.ts` (740)
    - every `inv_*` repository
  - **Suggestion:** a shared in-memory SQLite test helper that runs the migrations, then
    one smoke test per repository for the query paths that carry filters and search. (M)
- **Vitest only runs under `--pool=vmThreads`** since the 5.1.2 bump (memory note; Min
  chose to leave it). Worth revisiting if a Vitest minor release fixes it, so the gates
  don't need the flag. (S)
- **Network clients have no tests:**
  - `geocoding/nominatim-client.ts`, `weather/open-meteo-client.ts`
  - `ticker-news/yahoo-news-client.ts`, `ticker-profiles/yahoo-profile-client.ts`
  - `ticker-logos/fmp-logo-client.ts`
  - `music/lrclib-client.ts`, `music/songfacts-client.ts`, `youtube/*`

  A stubbed-`fetch` test for timeout, malformed JSON and empty result in each is cheap. (S each)

### 2.2 Docs out of step with the code

- **`MyHomeBase_feature.md`**: *done 2026-12-03*. It now covers Code Library, Persons,
  Expense Analysis, Camera Roll Sorter, the phone layouts, the photo viewer's Browse and
  zoom, Clips drawings and the data-route access checks.
- **`CLI_registry.md` Part 2** covers about 37 of roughly 90 `src/lib` domains. Household,
  exam, camera-roll, todo, vendor-logos, clips, documents, code-library and the games are
  missing, so its "web only" counts understate the gaps.
- **`plan_exam.md` "Still open #1" is stale.** It says `FileDropzone` passes only the
  first file, but the Grader already uses `MultiFileDropzone` and grades a batch one file
  at a time (`exam-grader-view.tsx:25, 137-140`). Step 11 (the `modules.md` Classroom
  entry) is still listed as open.
- **`CLAUDE.md` says "`ModuleRail` has no call site".** It does: it renders as the
  fallback when a module doesn't pass `tree` (`two-tier-shell.tsx:323-324`).
  - **Suggestion:** confirm every module passes `tree`, then delete `ModuleRail` and
    `admin-icon.tsx`, whose only importer is `module-rail.tsx`.
  - Otherwise, reword the CLAUDE.md line to "renders only when no tree is passed". (S)

### 2.3 Phone coverage

- Only two screens have their own compact file: `journal-calendar-view-compact.tsx` and
  `journal-entry-editor-compact.tsx`. Every other screen relies on `max-lg:` variants.
- **Grids still on the default card layout** (no `compactLayout`), worth deciding one by one:
  - Investments: the correlation matrix, `stock-analytics-view.tsx:176`
  - CSV Analysis: `csv-analytics-view.tsx` (3 grids), `csv-compare-view.tsx`
  - Classroom: `exam-home-view.tsx:201`, `exam-grader-view.tsx`
  - Tools: CSV / SQLite browsers (cards are probably right here)
  - Attendance is excluded: the compact-list rollout leaves Admin and Attendance alone, by Min's decision.
- **Screens with no responsive handling at all:**
  - `stock-import-view.tsx` (866 lines)
  - `ticker-monitor-dialog.tsx` (510)
  - `ticker-viewer-host.tsx` (350)

### 2.4 Cross-module features nobody owns yet

- **Global search / command palette** across Journal, Clips, Documents, Code Library,
  Recipes and Music. Nothing like it exists today. Each module already has a search
  use-case, so this is mostly a fan-out in `src/lib/` plus one UI entry point. (L [plan])
- **Notifications that leave the app.** Monitors, watch lists, recurring-charge alerts
  and bad-login alerts are in-app messages only; there is no web push, ntfy or SMTP in
  `src`. A single "deliver a message" port with one free channel would serve all of them.
  Web Push via the PWA needs no service; ntfy is free and can be self-hosted. (M [plan] [$?])
- **Per-user data export**: a zip of one person's rows and attachments, for leaving or
  for a second copy. (M)

---

## 3. Platform & Admin

### Security

- **Login throttling.** `loginAction` (`src/app/login/actions.ts:52`) and `login`
  (`src/lib/auth/auth.ts:39`) only write audit rows. There is no per-IP or per-user
  back-off and no lockout. The sign-in audit and the IP blacklist are already there, so
  throttling can be a pure function over recent `auth-events`. (M)
- **Sessions.**
  - Sessions have a fixed 7-day life (`auth.ts:20`), with no sliding renewal, no id
    rotation and no idle timeout.
  - Expired rows are deleted only when presented (`auth.ts:123`).
  - **Suggestion:** a background task that sweeps expired sessions; rotate the id on
    privilege change; consider sliding expiry. (S–M)
- **Security headers.** There is no CSP, `X-Frame-Options`/`frame-ancestors` or
  `Referrer-Policy` in `next.config.ts` or `src/proxy.ts`. Start with `frame-ancestors 'self'`
  and the simple headers; a full CSP needs care with inline styles. (S, then M)
- **Server Actions behind the DSM reverse proxy.** `next.config.ts` sets no
  `serverActions.allowedOrigins`. Confirm Next's Origin check sees the right host behind
  the proxy, and set it explicitly if not. *(speculation; check on the NAS)* (S)
- **One stray guard.** `admin/user-management/actions.ts:34` keeps its own
  `getActingAdminId()` duplicating `requireAdmin`, against the comment at
  `require-access.ts:17`. Fold it into the shared guard. (S)
- **Authorisation audit: no gaps found.** All four reviews checked the exported actions
  against first-line guards and found none unguarded. Only `account/actions.ts` (20
  exports, 15 guard references) wasn't read line by line, so give it one look.

### Operations

- **Backup restore.**
  - `src/lib/backup` backs up and prunes (`database-backup.ts:50`) but has no restore,
    no `PRAGMA integrity_check` on the archive and no test-open.
  - `ADMIN_MANUAL.md` doesn't describe a restore.
  - **Suggestion:**
    - a "verify last backup" step in the backup job (open the copy read-only, run the check)
    - a written restore procedure
    - one dry-run restore into `.verify/` (M)
- **Migration backups.** `scripts/migrate.ts:8-13` copies only the main `.db` file; if WAL
  mode is on, the `-wal`/`-shm` files matter. The `.bak-*` copies are never pruned. (S)
- **Health endpoint.** `/api/app-version` is the closest thing, and `start.sh` checks
  only the process and port. A `/api/health` that opens the DB and reports the last
  scheduler heartbeat lets the NAS (or an uptime check) see a hung app. (S)
- **Persisted run history for in-memory jobs**: see Camera Roll (Tools) below.

### Shell and appearance

- Delete `ModuleRail` (see 2.2) once every module passes `tree`.
- `TreeNav`'s only remaining call sites are SQL Explorer (`admin/sql-explorer/view.tsx:504, 618`).
  Moving those two onto `NavTree`/`SectionPanel` would let `TreeNav` go too. (S–M)

---

## 4. Investments

### Correctness

- **Sells never use up lots, so there are no realized gains.**
  `apply-transaction.ts:6-16` and `tax-lots/from-transactions.ts:11` say so, and
  `lotsFromTrades` drops sells. Needs a matching method (FIFO by default, specific-lot as
  an option) and a realized-gain report by tax year. (L [plan] [mig])
- **The ledger knows only Buy/Sell** (`stock-positions/schema.ts:11`). Add **Dividend**,
  **Reinvest**, **Fee** and **Transfer**. Dividend "income earned" (`ticker-overview.ts:226-253`)
  is projected from rate × shares, never from cash actually received. (M–L [mig])
- **The split table is hand-kept and short**: six tickers in `tax-lots/splits.ts:22-38`.
  GOOG (class C) is missing, and so are any splits since 2024 for other holdings. Lots
  default to "not adjusted", so a missing split silently skews cost basis.
  - **Suggestion:** compare against market-data split events and flag lots where the two
    disagree, instead of trying to keep the table complete. (M)
- ~~**A missing quote price becomes `NaN`.**~~ *Done 2026-12-03:* `getQuote` throws
  `No quote price for <ticker>.` instead, before the dividend lookup.
- ~~**Non-dividend tickers cost two calls.**~~ *Done 2026-12-03, but the premise was
  wrong.* `||` is now `??`, yet the live v8 chart meta omits `trailingAnnualDividendRate`
  for payers and non-payers alike, so the quoteSummary fallback still runs on almost every
  quote. **Follow-up:** fetch the dividend rate less often than the price, since it
  changes at most quarterly. (S–M)

### Performance & resilience

- ~~**`refreshAllPositions`** one quote per row, one at a time.~~ *Done 2026-12-03:* one
  quote per unique ticker, four at a time; a failing ticker is reported once.
- ~~**No timeout, retry or back-off** on any Yahoo `fetch`.~~ *Done 2026-12-03:* every
  Yahoo request has a 10s timeout and one retry after a 2s pause on 429.
- ~~**`stock-section.tsx`** over-loading.~~ *Done 2026-12-03.* The "about 8 times" was
  overstated (most calls are in different `case`s); the dashboard did load positions and
  snapshots twice and every transaction for a count. Now once each, plus a `COUNT(*)`.
  The Transactions section still ships the full list; server-side paging is separate.
- **Analytics Recalculate** refetches every ticker (correlation is N+1, Sharpe one call
  per ticker). Reuse the daily snapshot history where it covers the range. (M)
- **A stale-price badge.** `last-refreshed.ts` already knows when prices landed; show it
  when a price is older than a market day. (S)

### Layering

- `stock-analytics-actions.ts:39, 79, 109` call `deps.stockPositionRepo.listPositions()`
  directly instead of the use-case. The CLI `compute-analytics` does the same, per the
  registry footnote. (S)

### CLI (web only today)

- Positions and transactions: list and add, plus `import-transactions-csv --dry-run`.
  The broker transaction import is the most-used import and has no CLI, while
  `import-tbills-csv` does. (M)
- `watchlist` (no CLI reach), investment accounts, daily snapshots. (S each)

### Features

- **Benchmark over time**: portfolio return against SPY (or a chosen index) on the
  Account Performance chart. SPY is already the analytics benchmark; snapshots don't
  record it yet. (M [mig])
- **Fees and commissions** on a transaction, carried into cost basis. (S–M [mig])
- **Off-app alert delivery** for Monitors and Watch lists: see 2.4.

### Phone

- The correlation matrix grid (`stock-analytics-view.tsx:176`), `stock-import-view.tsx`,
  `ticker-monitor-dialog.tsx` and the full-screen `ticker-viewer-host.tsx` have no compact
  handling. The ticker viewer is the most likely to break. *(speculation)*

---

## 5. Journal

### Performance

- **There is no full-text index.** `journal/repository.ts:406-428` runs a 7-way
  `LIKE '%term%'` with correlated category/tag subqueries: a full scan on every search.
  Copy the Documents FTS5 pattern (migration 0165), keeping encrypted entries out of the
  index as Topics already does. (M [mig])
- **The Topics map** (`journal-topics/map.ts:91-160`) is pruned only by
  `minSharedEntries`. Cap nodes and edges, or add a "top N subjects" setting, before a
  large taxonomy makes the force layout heavy. *(speculation)* (S)

### Verification

- **Encrypted entries (Plan 1)**: encrypt, unlock, edit while unlocked, re-lock and
  decrypt an entry on screen, and fix what fails. Encryption that loses data is the
  costliest kind of bug in the app. (S–M)

### CLI

- A `journal` command with list, search, show, add, edit, delete, pin and lock would
  cover most of the 17 web-only use-cases (`CLI_registry.md:2255-2271`). Nothing in the
  CLI calls `searchEntries` today. (M)
- A `journal-photos <date>` diagnostic over the 4 web-only photo reads would make
  checking the NAS photo root quick (see the "diagnose on the NAS" lesson). (S)

### Tests

- `repository.ts` (2,096 lines), `journal-reports/repository.ts`, `sys-locations/repository.ts`
- `journal-photos/file-store.ts`, `thumbnail-renderer.ts`
- `weather/wmo.ts` (a pure table, trivially testable)

### Phone

- Entries, Search and Persons are the obvious next screens after the Calendar and the
  entry form got compact versions.

### Features

- **"On this day"** across years already exists as a CLI (`journal-same-date`). A home
  card or section using it is cheap. *(check it isn't already the Daily Glance)* (S)
- **Persons ↔ photos.** Persons now exist; linking a person to photos opens a people
  filter in the Gallery (see §11). (M [mig] [plan])

---

## 6. Clips

- **Search is wrong** (`clips/repository.ts:162-164`):
  - It runs `LIKE` over the stored `content_html`, so searching `span`, `href` or `table`
    matches markup.
  - `&` never matches, because it is stored as `&amp;` (acknowledged in `modules.md:3201`).
  - `%` and `_` are not escaped, unlike Journal and Documents (`documents/repository.ts:275`).
  - **Suggestion:** store a plain-text shadow column at write time (or an FTS table) and
    search that; escape the wildcards. (S–M [mig])
- **Missing compared with its siblings:**
  - **bulk edit** of categories, tags and recycle (Journal and Documents have it)
  - **prefill templates** (Journal and Documents)
  - a **Keywords** view (Documents)

  Bulk edit is the most useful. (M)
- **CLI gaps.** `clips` already covers pin, colour, checklist items, ticks, drawings,
  linking and the bin. It has no **edit** (title or body) and no **labels** command for
  categories and tags; Code Library's CLI has both, so copy its shape. (S)
- **Tests:** `repository.ts` (1,215 lines), `image-processor.ts`.
- **Phone:** no compact handling. The fixed-width board columns may sit awkwardly on a
  phone. *(speculation; check by eye)*
- **Editable tables.** Pasted tables are preserved but read-only (feature catalogue). Low
  priority unless it comes up in use. (M)

---

## 7. Documents

- **Missing-file audit.** A file moved by hand on the share leaves a listed attachment
  that answers 404. A "missing / orphan file" check, next to `documents-duplicates`, as a
  CLI plus an Admin button, would report both directions: rows without files, and files
  without rows. (S–M)
- **Pinning.** Documents is the only one of the four content modules without it. (S [mig])
- **Optional sealing** of sensitive documents (tax returns, IDs). This overlaps the
  secrets-vault design (Plan 2), so decide the shared crypto helper first. (M–L [plan])
- **CJK search.** The fallback `LIKE` scan over cached text runs whenever FTS finds
  nothing, which is always for CJK fragments (`repository.ts:1204-1218`, `LIMIT 200`).
  The FTS5 `trigram` tokenizer would handle both. (M [mig])
- **Keywords** tokenize every document in TypeScript (`keywords.ts:9-107`). Moving to
  `fts5vocab` over the existing index keeps it fast as the library grows. (M)
- **CLI.** `list-documents` is read-only. Add `create` (attach files), `edit`, `recycle`,
  `restore` and bulk label. (M)
- **Tests:** `repository.ts` (1,356 lines), `text-engines.ts` (OCR/PDF), `text-index-runner.ts`,
  `backfill-hashes.ts`. Given the NAS OCR saga (`lessons_learned.md`, 2026-11-28),
  `text-engines.ts` is worth a test that at least proves the engine selection logic.

---

## 8. Code Library

Young but solid: three sections, a full CLI, a server-side highlighter, WCAG-checked colours.

- **It has never been seen on screen.** Its 2026-11-24 changelog entry says so. Give it
  a by-eye pass. (S)
- **Search** (`repository.ts:105-107`) covers only `title` and `code`, not `notes` or
  `source_url`, and doesn't escape `%`/`_`. (S)
- **Import/export**: from a folder of files or a gist URL, and out to a zip of plain
  files. (M)
- **Bulk edit** of labels and recycle, matching Documents. (M)
- **A language filter** in the CLI and on the home screen (`SNIPPET_LANGUAGES` is already
  a closed list, `schema.ts:76`). (S)
- **Tests:** `repository.ts` (740 lines).
- **Phone:** no compact handling; check the snippet cards and the code block's horizontal
  scroll by eye.

---

## 9. Expense

- **Alerts need delivery.** `detectRecurringCharges` and the digest's "alert" severity
  (`analysis-digest.ts:5-58`) appear only when someone opens Analysis.
  - **Suggestion:** a background task that runs the digest after each auto-import and
    posts new alerts (a new recurring charge, a price rise, an unusual amount) to the
    message queue, and later to off-app delivery (2.4). (M)
- **Budgets.** There's no trace in `lib/expense`. A monthly budget per category, with
  progress on the Dashboard and an alert at 80% / 100%. (M–L [mig] [slot] [plan])
- **Per-card breakdown.** Accounts exist (`listAccounts`, `CreditCardAccount`) but
  Analysis doesn't split by card (`analysis-types.ts`). (S–M)
- **Performance.** Every section calls `listTransactions` with no filter or `LIMIT`
  (`expense-section.tsx:79, 112, 132, 142`; `analysis.ts:45`), and Transactions and Charts
  ship every row to the browser.
  - **Suggestion:** a date-range filter in the repository; default the Transactions list
    to the last N billing cycles; aggregate charts in SQL. (M)
- **Tests:**
  - `csv-import.ts` (234 lines) has none, including the pure money parser that handles
    `(45.00)` and a trailing minus. That's cheap and high value.
  - `auto-import-runner.ts` and `csv-folder.ts` have none either. (S)
- **CLI:** an `expense-import` command over `runExpenseAutoImport()`. It takes no
  arguments and never throws, which the registry calls "the single most CLI-ready entry
  point in the codebase" (`CLI_registry.md:2164`). Then transaction list/edit and the rule
  cleanup batch. (S, then M)

---

## 10. CSV Analysis

- **Split `csv-analytics-view.tsx` (1,797 lines).** The size is the main maintainability
  risk in this module. Split it along its sections (import, views, chart builder,
  compare). (M)
- **Phone:** its 3 grids (`:293, :433, :1750`) and `csv-compare-view.tsx` have no
  `compactLayout`. Decide list or cards per grid. (S)
- **CLI:** a `preview-csv` command is almost free, because `previewCsv` is pure. Chart
  presets and `updateEntry` are web only. (S)
- **Tests:** good; only the repositories lack them.

---

## 11. Picture Gallery

- **Persistent thumbnail cache.** `journal-photos/thumbnail.ts:27` says "nothing is cached
  or written". Every miss re-reads the original over SMB, and the HTTP cache is only an
  hour (`api/journal/photos/thumb/route.ts:49`).
  - **Suggestion:** a size-keyed disk cache on the NAS's local volume (not the archive,
    which is read-only by design), with an LRU cap and a cache-clear button in
    Configuration. (M)
- **Timeline browse.** Year → month → day, as a Gallery section of its own; today it
  borrows Journal's viewer. (M [slot])
- **Places map.** EXIF GPS is already parsed (`journal-photos/exif-all.ts`), but
  `pho_photo_index` (migration 0093:140) stores no coordinates, so this needs a column and
  a re-scan. It could reuse the Location Manager's map. (M–L [mig] [slot] [plan])
- **Archive-wide duplicate finder.** Culling already computes dHash per folder; run it
  across the archive as a background job and present the groups read-only. (M)
- **People.** Tag a person on a photo, using Journal's Persons (0189). (L [mig] [plan])
- **Tests:** albums, fav-photos and photo-download have one or two tests each; their
  repositories have none.

---

## 12. Music Library

- **Listening history is collected and never read.** `mus_play_events` (migration 0056:85,
  with indexes for "recent" and "per-track history") is written at `music/repository.ts:826`
  and never queried. Build on it:
  - **Recently played**, per user (S)
  - **Stats**: plays by day and week, top artists and genres, and "my most played" per
    user (the existing `play_count` on `mus_tracks` is household-wide) (M)
- **Lock-screen and headset controls.** `navigator.mediaSession` appears nowhere in `src`.
  Setting metadata, artwork and the play/pause/next/previous handlers gives phone
  lock-screen controls. (S–M)
- **Smart playlists.** Saved rules (genre, year, play count, never played, added since)
  that re-evaluate on open. Magic Playlists generate fixed lists, so this extends them. (M [mig])
- **Offline playlist cache.** There is no service worker (`app-version-watch.tsx:57`
  unregisters one). This is big and touches the PWA update story, so it comes last. (L [plan])
- **Performance:** fine at ~20k tracks: paged, indexed, streams cached for an hour. Deep
  `OFFSET` pages get slower, so keyset paging is a later nicety. (S)

---

## 13. Games

- **Per-game stats.** Only top and recent scores exist (`games/games.ts:86-98`). A stats
  screen next to `games-scores-view.tsx` could show games played, win %, best, current
  streak and average time; chess already has per-level records to model on. (M [mig])
- **Phone pass.** Only chess uses `useIsCompact`. Battleship, Bridge, Blackjack, Mahjong,
  Mahjong Match, Sudoku and Word Wizard have no touch-specific handling. Check each on a
  phone by eye and fix what doesn't fit. *(speculation until seen)* (S each)
- **Daily seed.** A daily puzzle for Sudoku and Minesweeper, the same for the whole
  household, with its own scoreboard line. (M)
- **Tests:** the best coverage in the app (42 source / 36 test). Nothing urgent.

---

## 14. Classroom

### Exam

- **Grades are never saved.** The Grader grades a batch and shows the results, but writes
  nothing (`exam-grader-view.tsx:12-18`). The header says this is deliberate until the
  table has been used on real scans.
  - **Suggestion:** once a few real batches have been graded, design `cls_exam_submissions`
    and a **Results** section (`plan_exam.md:378-383`): per-exam results, per-student
    history, and a link into the student's record. (L [mig] [slot] [plan])
- **OMR accuracy on real photos is still unproven** (`plan_exam.md:475-485`).
  - **Suggestion:** an `exams --grade <image>` CLI, so tuning against a folder of real
    scans doesn't need the browser, plus a deliberately skewed synthetic sheet as a test
    for the perspective step. (M)
- **Upload size.** The Grader sends the raw photo as base64 with no downscale on the
  phone. A high-resolution JPEG plus about 33% overhead can approach the 16 MB
  `bodySizeLimit` (`next.config.ts:66`). Downscale in the browser before sending.
  *(speculation, not tested)* (S)
- **Docs:** update `plan_exam.md` "Still open #1" (batch already works) and finish
  `modules.md` step 11.
- **Tests:** `exam/sheet-image-processor.ts`.

### Attendance

- **CLI:** 19 use-cases are web only (student and class CRUD, enrolment, roster import,
  `buildAttendanceDetailReport`). A `roster-import` and a student-record export would cover
  the most useful ones. (M)
- **Tests:** `attendance/action-icons.ts`.
- Left out of the compact-list rollout by Min's decision; no phone change suggested.

---

## 15. Household

The thinnest module. It has four sections, and "Receipts" is the HSA Tracker under
another name (`household-sections.ts:61-63`).

- **Meal plan and shopping list.** There's no trace in `lib/household`. Pick recipes for
  the week, then derive a shopping list from their ingredients, tickable on a phone. It
  could reuse the TODO list's tick model. (L [mig] [slot] [plan])
- **"Haven't made in a while".** Recipes count `made_count` but keep no last-made date.
  Add `last_made_at` and a sort or filter. (S [mig])
- **HSA year summary.** `unreimbursedCents` per year and type already exists
  (`hsa-grouping.ts:17-94`). A printable or exportable yearly summary for tax time is the
  natural next step. (S–M)
- **General receipts.** If "Receipts" should mean more than HSA (warranties, big
  purchases), decide whether that belongs here or in **Documents**, which already has
  attachments, OCR and templates. *Open question for Min.*
- **Docs:** household is missing from the CLI_registry inventory, although `recipes` and
  `hsa` CLIs exist.
- **Tests:** only `hsa-repository.ts` lacks them.

---

## 16. Tools

- **Camera Roll Sorter follow-ups** (`modules.md:2554-2580`):
  - Run state lives only in memory, so a restart loses the in-flight log. Persist a run
    history, as background tasks already do. (M [mig])
  - No undo or rename-back. A manifest per run would make both possible. (M)
  - Verify needs "keep originals" on; say so on the screen if it isn't already. (S)
  - HEIC/RAW files are sorted but not renamed, by Min's decision on 2026-12-02. Revisit
    only if it bites.
- **Tests:**
  - camera-roll: `file-store.ts`, `run.ts`, `browse.ts`, `root.ts`, `paths.ts`
  - sqlite-browser: `foreign-db.ts`, `file-store.ts`
  - csv-file-browser: `csv-table-store.ts`
  - calculator: `functions.ts`, `keypad.ts`

  Camera Roll moves files, so it needs them most. (M)
- **TODO lists.** Due dates and a "due today" line on the home card would make it useful
  as a household planner. *(speculation about demand)* (S–M [mig])

---

## 17. Not suggested

The following would contradict a standing decision, so they were left out on purpose:

- **Restyling `TreeNav` or `ModuleRail`**: neither shows on any normal screen.
- **A bottom tab row or compact-only nav in a module**: the shared bar owns that edge.
- **Compact list layout for Admin or Attendance**: Min said leave them.
- **A browser smoke gate**: removed for good on 2026-12-10. Min checks the UI by eye,
  and the smoke conflicted with his dev server.
- **Paid or metered APIs** (for example a paid quotes provider to replace Yahoo): check
  with Min first, per `CLAUDE.md`.
