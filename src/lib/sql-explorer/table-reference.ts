import type { TableReferenceGroup, TableReferenceRow } from "./types";

/**
 * What each table is for, grouped by its module.
 *
 * Hand-written prose keyed off the three-letter prefix convention in
 * `coding-guide.md`. It is deliberately static rather than read from the
 * database: SQLite has nowhere to put a table comment, and the migration logs
 * that do explain each table aren't shipped to the browser.
 *
 * Keep in step with the migrations — a new table wants a line here. Anything
 * missed still shows up in the card under "Unclassified", so the reference can
 * fall behind but can never silently hide a table.
 */

/** Group headings use the module's short name, matching the nav rail. */
const GROUPS: TableReferenceGroup[] = [
  {
    prefix: "sys_",
    module: "Platform",
    summary: "Application chrome, accounts and settings — not a feature module.",
    tables: [
      ["sys_modules", "The module registry behind the nav rail and home carousel — slug, names, description, sequence, visibility, icon and carousel image."],
      ["sys_app_settings", "Application-wide key/value settings shared by every user (application name, colour theme, icon set, startup message, home widgets)."],
      ["sys_app_state", "Facts the application records about itself, one row per namespaced key (migrations/0200) — e.g. `journal.ics.last_event_date`, the latest calendar event any import wrote. Not settings: written one key at a time, never reset, no edit screen."],
      ["sys_module_settings","Per-module settings shared by all users, one row per module and key — the Stocks auto-refresh interval, the music scan extensions, and so on."],
      ["sys_user_preferences", "Per-user preferences, one row per user and key — favourite module, whether to open it at startup."],
      ["sys_calculator_history", "The Floating Calculator's tape: one row per completed calculation, per person, capped at the newest 50 each. The result is stored as the formatted string that was displayed, not as a number."],
      ["sys_users", "User accounts: username, full name, password hash, role, disabled flag, Google email and avatar."],
      ["sys_sessions", "Active login sessions — the opaque cookie id, its user and its expiry. Deleted on logout."],
      ["sys_user_module_access", "Join table granting one user access to one module."],
      ["sys_auth_events", "Append-only audit trail of every login, failed attempt and logout. Unreviewed failures raise the home-screen security warning."],
      ["sys_color_themes", "Colour themes as data — the nine colour tokens and three font keys per theme, built-ins included."],
      ["sys_daily_quotes", "The pool of quotes the home-screen daily-quote widget draws from."],
      ["sys_dashboard_texture", "Single row holding the home dashboard's background image and its opacity, tiling mode and blur."],
      ["sys_module_texture", "The same background-image treatment, one row per module, keyed by module slug."],
      ["sys_fav_photo", "Starred photographs shown by the Picture Gallery module, keyed by path relative to the photo root."],
      ["sys_messages", "The application-wide message queue — one household-wide row per notice, newest first. `read_at IS NULL` means unread; `source` names whatever filed it (an Investments monitor, say)."],
      ["sys_system_log", "What the application has been doing — one row per logged line (migrations/0167). `kind` is `debug` or `operational`, each behind its own switch in `sys_app_settings`; both are off by default. Not the message queue: nothing here reaches a reader."],
      ["sys_deployments", "One row per go-live on the NAS: when it shipped, the build metadata carried over from the build log, and the captured build output."],
      ["sys_scheduled_runs", "Last-run bookkeeping for background jobs, one row per job — when it last ran, its status and a rendered detail line."],
      ["sys_saved_sql_queries", "Named statements saved from this screen’s SQL Query tab — name, description, comma-joined tags and the SQL itself. Shared by every admin; saving under an existing name replaces that row."],
      ["sys_schema_migrations", "The migration tracker: one row per applied .sql file. Written by the migration runner — don't edit it by hand."],
    ],
  },
  {
    prefix: "inv_",
    module: "Investments",
    summary: "Brokerage accounts, holdings and the computed risk caches.",
    tables: [
      ["inv_investment_accounts", "The brokerage accounts a position or transaction belongs to, with initial and latest value."],
      ["inv_stock_positions", "Current holdings, keyed by account and ticker — quantity, prices, value, cost basis and unrealised gain/loss."],
      ["inv_stock_transactions", "Individual buy, sell and dividend transactions, deduplicated so re-importing a broker CSV is a safe no-op."],
      ["inv_daily_snapshots", "One row per calendar day of whole-portfolio value and gain/loss, split by stock, ETF and other."],
      ["inv_account_performance_records", "The manual performance history of one account — its total value on a given date."],
      ["inv_tax_lots", "Historical purchase lots for the Tax Lot Analyzer, with a flag saying whether the shares are already split-adjusted."],
      ["inv_tbill_purchases", "US Treasury Bill purchases — what was paid, what matures when, and what it pays out. Gain, gain %, days to maturity and yield are computed on read, never stored."],
      ["inv_stock_watch_lists", "Named watch lists."],
      ["inv_stock_watch_list_items", "The tickers on a watch list, with hypothetical shares, the price when added and an optional reminder."],
      ["inv_ticker_favorites", "One row per starred ticker, read back as a newest-first jump list on the dashboard."],
      ["inv_ticker_logos", "Cached ticker logos. A row with no image is a deliberate negative cache — \"looked, none exists\"."],
      ["inv_ticker_monitors", "Per-ticker alert conditions — on unrealized gain or loss, on the share price, or on a one-day move — evaluated after a price refresh. `is_triggered` is the fire-once latch that stops one condition filing a message on every run. `direction` applies only to the day-move type."],
      ["inv_ticker_profiles", "Cached sector and industry per ticker, plus a manual sector override that wins over the fetched value."],
      ["inv_ticker_risk_cache", "Computed risk figures for one ticker's Risks card — volatility, 52-week range, market correlation, annualised return."],
      ["inv_stock_volatility_cache", "Portfolio-wide volatility, one row per held ticker. Rebuilt wholesale by the analytics recompute."],
      ["inv_stock_correlation_cache", "Single row caching the latest portfolio correlation matrix as JSON."],
      ["inv_stock_sharpe_cache", "Single row caching the last Sharpe-ratio run — its inputs and its full results."],
    ],
  },
  {
    prefix: "csv_",
    module: "CSV Analysis",
    summary: "Two catalogue tables, plus one physical table per imported dataset created at runtime.",
    tables: [
      ["csv_analytics_entries", "The catalogue of imported datasets — display name, the physical table it owns, its column definitions and primary key."],
      ["csv_chart_presets", "Saved chart configurations for one dataset. Removed with the dataset."],
      ["csv_custom_views", "Named saved views over one dataset — the columns to show, the criteria to filter by, the order and the page size. Removed with the dataset."],
      ["csv_import_mappings", "The most recently used column mapping per import type, offered as the starting point next time."],
      ["csv_named_mappings", "Named, reusable column-mapping presets a user saves and picks by name."],
    ],
    note: "Any other csv_ table is imported data itself: one is created per dataset, named csv_ plus a slug of the name you gave it. Dropping one loses that dataset's rows.",
  },
  {
    prefix: "jrn_",
    module: "Journal",
    summary: "Entries and the taxonomy they hang off.",
    tables: [
      ["jrn_entries", "One journal entry — date, time, title, content, place and the weather at the time. Several per day are allowed."],
      ["jrn_categories", "The managed category list, keyed by name, each with a description and an icon."],
      ["jrn_tags", "The managed tag list. Tags can also be created inline while writing an entry."],
      ["jrn_entry_categories", "Join table pairing an entry with a category."],
      ["jrn_entry_tags", "Join table pairing an entry with a tag."],
      ["jrn_entry_locations", "GPS coordinates attached to an entry, with an optional readable place name."],
      ["jrn_saved_filters", "Named, reusable filters for the entry browser. The condition tree is JSON, compiled to a WHERE clause in code. `category_name` is a free-text label the Entries screen groups the filter list by ('' = uncategorised); there is no catalog table behind it."],
      ["jrn_prefill_templates", "Named sets of starting values for a new entry, each field either a literal or \"now\"."],
      ["jrn_taxonomy_combos", "Named pairings of categories and tags that an entry's two taxonomy fields can be replaced with in one click."],
      ["jrn_taxonomy_combo_groups", "Optional named groups (with an icon) that the taxonomy combos are gathered into; the combo picker opens on them."],
      ["jrn_recycled_entries", "Recycle bin for deleted journal entries (0079). entry_id remembers the id it had, so a restore can go back where it was."],
      ["jrn_recycled_entry_categories", "Categories of a recycled entry, keyed on the bin row so a restore is lossless."],
      ["jrn_recycled_entry_tags", "Tags of a recycled entry, keyed on the bin row."],
      ["jrn_recycled_entry_locations", "GPS locations of a recycled entry, keyed on the bin row."],
    ],
  },
  {
    prefix: "exp_",
    module: "Expense",
    summary: "Card transactions and the rules that tidy them after an import.",
    tables: [
      ["exp_transactions", "One card transaction — dates, account, raw description, category, amount, vendor and reconciliation status."],
      ["exp_creditcard_accounts", "The credit-card accounts a transaction belongs to, with credit line, statement close day and card image."],
      ["exp_categories", "The editable spending-category list, keyed by the name a transaction references."],
      ["exp_vendors", "The editable vendor list — an optional description and icon for a vendor name the rollup already groups on."],
      ["exp_post_import_rules", "The condition half of the post-import cleanup: a pattern to match a description against, with a priority."],
      ["exp_post_import_rule_actions", "The assignment half: the fields a matching rule sets. One condition, many assignments."],
      ["exp_rule_types", "The editable grouping for the rules list, keyed by the name a rule's type_name references. Display and filtering only — nothing in matching reads it."],
    ],
  },
  {
    prefix: "cls_",
    module: "Classroom",
    summary: "Roster, classes and saved attendance sessions, shared by every Classroom section. Records snapshot names as they were, so later edits don't rewrite history.",
    tables: [
      ["cls_students", "The student roster — names, school identifier, email and a note. Shared by Attendance and Exam."],
      ["cls_classes", "The classes attendance is taken for."],
      ["cls_class_enrollments", "Join table recording which students are in which class."],
      ["cls_attendance_records", "One class's register for one day — at most one row per class per date. Carries who recorded it and a local-clock HH:MM label."],
      ["cls_attendance_entries", "One student's present/absent status within one session."],
      ["cls_student_actions", "The configurable catalogue of per-student marks, such as Late or Extra Credit. Retired ones stay for history."],
      ["cls_attendance_entry_actions", "Records that a student got a particular mark in a particular session."],
      ["cls_exams", "One exam: the teacher's own exam ID, the class it is for, how many questions, which letters each offers, the points per correct answer, and the answer-sheet options (per-student names, student-ID bubble grid, signature line, professor, declaration)."],
      ["cls_exam_questions", "The answer key — one row per question per exam. A blank correct_choice means that question is not keyed yet, which is a legitimate saved state."],
    ],
  },
  {
    prefix: "mus_",
    module: "Music Library",
    summary: "The scanned catalogue, playlists and player state.",
    tables: [
      ["mus_tracks", "The scanned catalogue, one row per file — tags, duration, format, and the running play count."],
      ["mus_albums", "Albums grouped by the scanner, with cover art and a maintained track count."],
      ["mus_scan_runs", "One row per library scan — status, progress counters and the last error. This is what the scan progress display reads."],
      ["mus_track_lyrics", "Cached lyrics per track. A \"not found\" row is a negative cache, so a miss isn't refetched every play."],
      ["mus_track_video", "Cached YouTube video pick per track, fetched only when \"Find video\" is pressed. A miss stays retryable — YouTube can't say a song has no video, only that we didn't find one."],
      ["mus_playlists", "User playlists."],
      ["mus_playlist_tracks", "The tracks in a playlist, in order."],
      ["mus_magic_list", "Saved magic-list recipes — a target duration plus the filter criteria to fill it."],
      ["mus_magic_list_tracks", "The generated result of a magic list. Rewritten each time the list is regenerated."],
      ["mus_play_events", "Append-only play history, one row per play — the raw log behind play counts and \"recently played\"."],
      ["mus_play_queue", "The current play queue, in order."],
      ["mus_play_queue_state", "Single row holding transport state — the current entry, repeat mode and whether shuffle is on."],
    ],
  },
  {
    prefix: "gam_",
    module: "Games",
    summary: "",
    tables: [
      ["gam_scores", "The shared high-score board, one row per completed game. The list of games is code, not data."],
      ["gam_saved_runs", "Runs in progress a player can resume, one row per player per game key. Private to each player. Arrow Clearing and the chess autosave."],
      ["gam_chess_saves", "Chess games saved under a name, many per player. Private to each player. The moves, not a board snapshot, so loading replays them through the rules."],
      ["gam_chess_results", "Every finished chess game's result and level, per player. Separate from gam_scores because a loss, a draw and an assisted win all score 0."],
    ],
  },
  {
    prefix: "pho_",
    module: "Picture Gallery",
    summary:
      "Albums only. The photographs themselves live on the NAS and are read through the Journal's configured photo root; the kept ones are sys_fav_photo.",
    tables: [
      ["pho_albums", "One row per album — its name (unique, case-insensitively) and description. Deleting one never touches a photograph."],
      ["pho_album_photos", "Which photographs are in which album, and in what order. Stores archive paths, not bytes, so a picture can be in any number of albums."],
    ],
  },
  {
    prefix: "tol_",
    module: "Tools",
    summary:
      "The files uploaded to the module's two browsers. Metadata only — the files themselves live in upload roots on disk, not in this database.",
    tables: [
      ["tol_uploaded_databases", "One uploaded SQLite file: its original name, the generated name it was stored under, its size and who brought it. The file is opened over its own connection, never this one."],
      ["tol_uploaded_csv_files", "One uploaded CSV or text file: its original name, the two generated names it is stored under (the text as uploaded, and the SQLite sidecar its rows were loaded into), how it is read (delimiter, header row, column names as JSON), its row count and size, and who brought it. The sidecar is opened over its own connection, never this one."],
    ],
  },
  {
    prefix: "hsh_",
    module: "Household",
    summary:
      "The household's own paperwork: the recipe box and the HSA Tracker.",
    tables: [
      ["hsh_recipes", "One recipe: its name, description, ingredients and directions (one item per line, stored as text blocks), notes, how many times it has been made, a 1-10 rating (NULL means unrated, which is not the same as 1), a category (one per recipe, stored as typed and matched COLLATE NOCASE; blank means uncategorised, and there is no catalog table — the vocabulary is SELECT DISTINCT over this column), a source URL, and the dish photograph as a BLOB with its mime type. Reads for the list must select columns explicitly — a SELECT * pulls every photograph."],
      ["hsh_recipe_tags", "Which tags are on which recipe, one row per pair and unique on it. Tags are created inline as a recipe is written; there is no managed tag catalog, and names are lower-cased at the boundary so casing cannot fork one tag into several."],
      ["hsh_hsa_expenses", "One HSA expense: when it was recorded (date and time, editable), the amount in integer cents, the product or service, a type (Pharmacy, Medical, Dental, Vision, Transportation, Dependent Care, Other — enforced in code, not a CHECK), the payee, an optional date of service, the card it was paid with as a name snapshot (not an id, so renaming or deleting a card never rewrites history), a note, whether it was reimbursed, and where its receipt is filed — receipt_path is relative to the Household module's hsa_receipt_root setting (e.g. '2026/2026-10-03_CVS_$42.50_17.jpg'), alongside the mime type and the name the upload arrived under. The file itself lives on the NAS, not in this database; whether a receipt is attached is derived from receipt_path, never stored. "],
      ["hsh_hsa_cards", "The pick list behind an expense's Paid with box: one row per card, unique on its name case-insensitively, with an active flag so a retired card can be hidden without being deleted."],
    ],
  },
  {
    prefix: "ico_",
    module: "Icon customisation",
    summary: "Platform-wide, not a feature module.",
    tables: [
      ["ico_slot_overrides", "Custom icons per slot and icon set, held either as inline SVG or a raster image. No row means the set's default glyph renders."],
    ],
  },
];

/** Descriptions keyed by table name, flattened from the groups above. */
const DESCRIPTION_BY_TABLE = new Map<string, string>(
  GROUPS.flatMap((group) => group.tables.map(([name, description]): [string, string] => [name, description])),
);

/** The purpose of one table, or undefined when the reference doesn't cover it. */
export function describeTable(tableName: string): string | undefined {
  return DESCRIPTION_BY_TABLE.get(tableName);
}

/**
 * The reference grouped for display, limited to tables that actually exist.
 *
 * `existingTableNames` is what the database reports. A documented table that
 * isn't there is dropped (a module may never have been used); a real table the
 * reference doesn't know about is collected into a trailing "Unclassified"
 * group so it still appears.
 */
export function buildTableReference(existingTableNames: string[]): TableReferenceGroup[] {
  const existing = new Set(existingTableNames);

  const groups = GROUPS.map((group) => ({
    ...group,
    tables: group.tables.filter(([name]) => existing.has(name)),
  })).filter((group) => group.tables.length > 0);

  const unclassified: TableReferenceRow[] = existingTableNames
    .filter((name) => !DESCRIPTION_BY_TABLE.has(name))
    .slice()
    .sort()
    .map((name) => [name, describeUnclassified(name)]);

  if (unclassified.length > 0) {
    groups.push({
      prefix: "",
      module: "Unclassified",
      summary:
        "Not in the reference — a dataset created at runtime, or a table added since this list was last updated.",
      tables: unclassified,
    });
  }

  return groups;
}

function describeUnclassified(tableName: string): string {
  if (tableName.startsWith("csv_")) {
    return "An imported CSV dataset. Its columns and primary key are described by its row in csv_analytics_entries.";
  }
  return "No description recorded.";
}
