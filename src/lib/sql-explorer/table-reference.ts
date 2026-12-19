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
      ["sys_scheduled_run_history", "One row per background-job pass — job key, when it started and finished, status and a detail line. The history behind sys_scheduled_runs' single last-run row."],
      ["sys_dashboard_textures", "The library of saved background images (up to 20) an admin can pick from for the dashboard — image, opacity, tiling mode and blur."],
      ["sys_card_frames", "The library of card frame images — the image, its nine-slice insets and how the middle is filled."],
      ["sys_card_frame", "Single row naming which card frame is selected. No row, or a missing frame, means cards render unframed."],
      ["sys_ip_allowlist", "IP addresses allowed past the access check, each with a label and who added it."],
      ["sys_ip_blacklist", "IP addresses refused outright, each with a label and who added it."],
      ["sys_site_visits", "Requests worth a second look — address, user agent, referer, path and why it was suspicious. Unreviewed rows raise the home-screen alert until acknowledged."],
      ["sys_scratchpad_categories", "The Scratchpad's tabs, shared by everyone."],
      ["sys_scratchpad_notes", "One person's Scratchpad note, filed under one tab. Private: every read is scoped to its user_id."],
      ["sys_user_shortcuts", "What goes in each person's home-screen shortcut cards — a link, a module or a module section, in order."],
      ["sys_menu_item_overrides", "Admin renames of menu items — title and hint. Sparse: a row exists only where something was changed, and reset-to-default deletes it."],
      ["sys_toolbars", "Personal toolbars — name, colours, which edge they sit on and whether they show."],
      ["sys_toolbar_items", "One row on a toolbar: a shortcut to a menu item, or a spacer, in order."],
      ["sys_locations", "The application's saved places — name, coordinates, address and description. Shared by any module that pins a place."],
      ["sys_location_categories", "The managed category list for saved places, with an optional icon."],
      ["sys_location_tags", "The managed tag list for saved places, with an optional icon."],
      ["sys_location_category_links", "Join table pairing a saved place with a category."],
      ["sys_location_tag_links", "Join table pairing a saved place with a tag."],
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
      ["inv_index_logos", "Cached market-index logos, same shape as inv_ticker_logos. A row with no image is a negative cache, retried after 30 days."],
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
      ["jrn_persons", "The people an entry can mention — names, date of birth, a description and a headshot photo."],
      ["jrn_entry_persons", "Join table pairing an entry with a person. Kept while the entry sits in the recycle bin, so a restore brings its people back."],
      ["jrn_reports", "Saved journal reports — which entries (a filter in query or SQL mode), the sort, the row cap, and whether it is built in. Encrypted entries are always excluded."],
      ["jrn_report_details", "The HTML parts of a report's layout, in order."],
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
      ["gam_pictionary_words", "The household's own Pictionary words, each with a difficulty tier. The built-in word list is code, not data."],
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
      ["pho_magic_list", "Saved magic-list recipes — a date range, size and dimension bounds, and how many photos to draw. A blank bound means no limit on that end."],
      ["pho_magic_list_photos", "The photos a magic list last drew, in order, by archive path. Rewritten whole on each re-roll."],
      ["pho_photo_index", "A cache of facts about photo files — size, dimensions, date taken — keyed by path, so a magic list is a query rather than a NAS walk. Safe to clear and rebuild."],
      ["pho_magic_scan_run", "Progress of the photo-index scan — counters, current file and last error. What the scan progress bar reads."],
    ],
  },
  {
    prefix: "tol_",
    module: "Tools",
    summary:
      "The household TODO lists, camera-roll and File Center favourites, and the files uploaded to the module's two browsers. Uploads are metadata only — the files themselves live in upload roots on disk, not in this database.",
    tables: [
      ["tol_uploaded_databases", "One uploaded SQLite file: its original name, the generated name it was stored under, its size and who brought it. The file is opened over its own connection, never this one."],
      ["tol_uploaded_csv_files", "One uploaded CSV or text file: its original name, the two generated names it is stored under (the text as uploaded, and the SQLite sidecar its rows were loaded into), how it is read (delimiter, header row, column names as JSON), its row count and size, and who brought it. The sidecar is opened over its own connection, never this one."],
      ["tol_todo_categories", "The TODO lists. Shared by everyone granted Tools — there is no private list."],
      ["tol_todo_items", "One TODO item on one list — title, notes, done flag and when it was done, and who added it."],
      ["tol_camera_roll_favorites", "Saved camera-roll folder paths, shared by the household. Each must sit inside the camera-roll root when saved."],
      ["tol_file_center_favorites", "File Center's favorite folders, shared by the household: a path relative to the File Center root, and an optional description."],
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
    prefix: "clp_",
    module: "Clips",
    summary:
      "Shared clips — pasted text, images and checklists — with their taxonomy, links to other modules' records, and a recycle bin.",
    tables: [
      ["clp_clips", "One clip — title and HTML body, optionally password-sealed (encrypted title and content plus a hint). Shared by everyone granted the module."],
      ["clp_clip_images", "Images pasted into a clip, as BLOBs served by their own route — never base64 inside the HTML."],
      ["clp_clip_items", "A clip's checklist lines, in order, with a done flag and when each was ticked."],
      ["clp_clip_links", "Links from a clip to another module's record (module + id). A link whose target is gone is a normal state, shown as such."],
      ["clp_categories", "The managed category list — what kind of thing a clip is — with an optional icon."],
      ["clp_tags", "The managed tag list — what a clip is about — with an optional icon."],
      ["clp_clip_categories", "Join table pairing a clip with a category."],
      ["clp_clip_tags", "Join table pairing a clip with a tag."],
      ["clp_recycled_clips", "Recycle bin for deleted clips. A sealed clip stays sealed in the bin; pin and colour are kept."],
      ["clp_recycled_clip_images", "Images of a recycled clip, copied in so a deleted clip's pictures stop being served. Emptying the bin reclaims the space."],
      ["clp_recycled_clip_items", "Checklist lines of a recycled clip, done times included."],
      ["clp_recycled_clip_links", "Links of a recycled clip, restored as they were."],
      ["clp_recycled_clip_categories", "Categories of a recycled clip, keyed on the bin row."],
      ["clp_recycled_clip_tags", "Tags of a recycled clip, keyed on the bin row."],
    ],
  },
  {
    prefix: "doc_",
    module: "Documents",
    summary:
      "The household's filed paperwork. Rows only — the attached files live in the configured document folder on the NAS.",
    tables: [
      ["doc_documents", "One document — title and description. Shared by everyone granted the module."],
      ["doc_attachments", "One file attached to a document — names, path inside the document folder, type and size. The bytes are on disk, not here."],
      ["doc_attachment_text", "Text extracted from an attachment (directly or by OCR) for search, one row per attachment, with how it was read and any error. A cache: safe to rebuild."],
      ["doc_categories", "The managed category list — what kind of document (Insurance, Warranty, Tax) — with an optional icon."],
      ["doc_tags", "The managed tag list — what a document is about — with an optional icon."],
      ["doc_document_categories", "Join table pairing a document with a category."],
      ["doc_document_tags", "Join table pairing a document with a tag."],
      ["doc_prefill_templates", "Named sets of starting values for a new document, as JSON."],
      ["doc_taxonomy_combos", "Named category-and-tag sets a document's taxonomy can be replaced with in one click."],
      ["doc_taxonomy_combo_groups", "Optional named groups (with an icon) the taxonomy combos are gathered into."],
      ["doc_recycled_documents", "Recycle bin for deleted documents, with the stamped _deleted folder its files were moved to."],
      ["doc_recycled_attachments", "Attachments of a recycled document, carrying their live path and content hash for the restore."],
      ["doc_recycled_document_categories", "Categories of a recycled document, keyed on the bin row."],
      ["doc_recycled_document_tags", "Tags of a recycled document, keyed on the bin row."],
    ],
  },
  {
    prefix: "cod_",
    module: "Code Library",
    summary: "Shared code snippets, their taxonomy and a recycle bin.",
    tables: [
      ["cod_snippets", "One snippet — title, code, language, pin and card colour. Shared by everyone granted the module."],
      ["cod_categories", "The managed category list for snippets."],
      ["cod_tags", "The managed tag list for snippets."],
      ["cod_snippet_categories", "Join table pairing a snippet with a category."],
      ["cod_snippet_tags", "Join table pairing a snippet with a tag."],
      ["cod_recycled_snippets", "Recycle bin for deleted snippets. Remembers the original id so a restore can go back where it was."],
      ["cod_recycled_snippet_categories", "Categories of a recycled snippet, keyed on the bin row."],
      ["cod_recycled_snippet_tags", "Tags of a recycled snippet, keyed on the bin row."],
    ],
  },
  {
    prefix: "vid_",
    module: "Video Library",
    summary:
      "The index to the video files on the NAS — the bytes never enter this database — plus collections, viewing state and a recycle bin.",
    tables: [
      ["vid_videos", "One video entry — code, title, description, duration, VR flag, language, captions and its thumbnail. Its files are in vid_video_files."],
      ["vid_video_files", "The file parts of a video, in order — path in the library folder, original name, size and duration."],
      ["vid_video_screenshots", "Screenshots of a video, by path, with dimensions and order."],
      ["vid_video_actors", "The actors on a video, in the order typed (lead first)."],
      ["vid_actors", "Optional actor profiles — description and headshot. Deleting one does not take the name off any video."],
      ["vid_categories", "The managed category list for videos, with an optional icon."],
      ["vid_tags", "The managed tag list for videos, with an optional icon."],
      ["vid_video_categories", "Join table pairing a video with a category."],
      ["vid_video_tags", "Join table pairing a video with a tag."],
      ["vid_albums", "Named albums of videos, shared by the household."],
      ["vid_album_videos", "Which videos are in which album, in order."],
      ["vid_favorite_videos", "One row per starred video, with an optional note."],
      ["vid_bookmarks", "Saved spots in a video — part, time and a note — any number per video."],
      ["vid_watch_positions", "Where each reader stopped in each video, so Play can offer to resume."],
      ["vid_saved_filters", "Named, reusable filters for the video browser, the condition tree as JSON, grouped by a free-text category label."],
      ["vid_prefill_templates", "Named sets of starting values for filing a new video, as JSON."],
      ["vid_taxonomy_combos", "Named category-and-tag sets a video's taxonomy can be replaced with in one click."],
      ["vid_taxonomy_combo_groups", "Optional named groups (with an icon) the taxonomy combos are gathered into."],
      ["vid_recycled_videos", "Recycle bin for deleted videos. The files stay where they are; only a purge that asks to may delete them."],
      ["vid_recycled_video_files", "File parts of a recycled video."],
      ["vid_recycled_video_screenshots", "Screenshots of a recycled video."],
      ["vid_recycled_video_actors", "Actors of a recycled video."],
      ["vid_recycled_video_categories", "Categories of a recycled video, keyed on the bin row."],
      ["vid_recycled_video_tags", "Tags of a recycled video, keyed on the bin row."],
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
