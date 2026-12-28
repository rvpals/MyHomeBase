import type {
  BulkEntryEditData,
  EntryWriteData,
  JournalFilterWriteData,
  PersonWriteData,
  PrefillTemplateWriteData,
  TaxonomyComboGroupWriteData,
  TaxonomyComboWriteData,
  UpsertCategoryInput,
  UpsertTagInput,
} from "./schema";
import type {
  JournalCategory,
  JournalEntry,
  JournalEntryNeighbors,
  JournalFilter,
  JournalMonthCount,
  JournalPerson,
  JournalPersonEntryLink,
  JournalPersonTagMatch,
  JournalPrefillField,
  JournalPrefillTemplate,
  JournalTag,
  JournalTaxonomyCombo,
  JournalTaxonomyComboGroup,
  JournalTaxonomyCount,
  JournalTaxonomyIcon,
  JournalYearCount,
  RecycledJournalEntry,
  SavedJournalFilter,
} from "./types";
import type { JournalBodyScope } from "./body-length";
import type { DecodedImage } from "@/lib/shared/image-upload";
import type { TintColor } from "@/lib/shared/tint";

/**
 * The fields that make two journal entries the same entry on import.
 *
 * Content is deliberately excluded: a re-export whose body text was reflowed or
 * lightly edited is still the same entry, and including it would import a second
 * copy on every such change. The cost of that choice is that two entries sharing
 * a date, time and title are indistinguishable here — see
 * `countEntriesMatching` for how the importer keeps that safe.
 */
export interface JournalEntryMatchKey {
  date: string;
  time: string;
  title: string;
}

// The interface a journal use-case depends on. The real SQLite implementation
// is wired in at wiring.ts; tests wire in an in-memory fake. Use-cases never see
// the concrete class.
/** What a bulk edit actually did — see `bulkEditEntries`. */
export interface BulkEntryEditOutcome {
  /** Ids that were written. */
  updatedIds: number[];
  /** Ids that exist but are locked, so were left untouched. */
  skippedLockedIds: number[];
  /**
   * Ids that were locked and written anyway because the caller passed
   * `ignoreLocked`: unlocked, updated, then locked again. Also in `updatedIds`.
   */
  relockedIds: number[];
  /** Ids that no longer exist at all. */
  missingIds: number[];
}

/** What a bulk lock/unlock actually did — see `bulkSetEntriesLocked`. */
export interface BulkEntryLockOutcome {
  /** Ids whose lock state actually changed. */
  changedIds: number[];
  /** Ids that were already in the requested state. */
  unchangedIds: number[];
  /** Ids that no longer exist at all. */
  missingIds: number[];
}

/** What a bulk encrypt actually did — see `bulkEncryptEntries`. */
export interface BulkEncryptOutcome {
  /** Ids that were sealed. */
  encryptedIds: number[];
  /** Ids that exist but are locked, so were left untouched. */
  skippedLockedIds: number[];
  /** Ids that were already encrypted, so had nothing to do. */
  skippedEncryptedIds: number[];
  /** Ids that no longer exist at all. */
  missingIds: number[];
}

/**
 * How a bulk encrypt seals one row, plus the hint to store beside it.
 *
 * `seal` is a **function, not a password**: the crypto lives in
 * src/lib/journal/bulk-encrypt.ts and the repository only writes what it is
 * handed, so the password never reaches the persistence layer at all.
 */
export interface BulkEncryptRequest {
  seal: (title: string, content: string) => {
    titleEncrypted: string;
    contentEncrypted: string;
  };
  /** Stored in the clear, once per sealed entry. */
  hint: string;
}

export interface JournalRepository {
  // Entries — each create/update/delete writes the entry and its child rows
  // (categories, tags, locations) in a single transaction.
  listEntries(): JournalEntry[];
  /** The most recent `limit` entries, newest journal date first. */
  listRecentEntries(limit: number): JournalEntry[];
  /**
   * Every entry whose date falls on the given month and day, in any year,
   * newest first. `monthDay` is "MM-DD".
   */
  listEntriesByMonthDay(monthDay: string): JournalEntry[];
  /**
   * Every entry whose date falls in [startDate, endDate] inclusive, oldest
   * first. Both bounds are "YYYY-MM-DD". Unlike listEntriesByMonthDay this is a
   * range on the raw column, so it uses idx_jrn_entries_entry_date.
   */
  listEntriesInDateRange(startDate: string, endDate: string): JournalEntry[];
  /**
   * The nearest date strictly before (`prev`) or after (`next`) `fromDate` that
   * has at least one entry, or undefined when there is none that way. Both the
   * argument and the result are "YYYY-MM-DD".
   *
   * One indexed row rather than a range read: the calendar's jump buttons may
   * have to cross months of empty days, and loading those days to find out they
   * are empty would be the expensive way to learn it.
   */
  findAdjacentEntryDate(fromDate: string, direction: "prev" | "next"): string | undefined;
  /**
   * Entries whose date, time, title, content, place, categories, or tags match
   * `term` as a case-insensitive substring, newest journal date first, up to
   * `limit`. Empty/blank terms return [].
   */
  searchEntries(term: string, limit: number): JournalEntry[];
  /**
   * How many entries link to each saved place, keyed by `sys_locations.id`.
   *
   * One grouped read rather than a count per place: the Locations section lists
   * the whole library at once, and a query per row would be one round trip per
   * saved place on every render.
   *
   * Places with no entries are **absent from the map**, not present with a zero
   * — the journal cannot list the library (it does not own it), so the caller
   * holds the places and reads counts out of this. Missing means zero.
   */
  countEntriesBySavedLocation(): Map<number, number>;
  /**
   * Every entry with at least one pin pointing at `savedLocationId`, newest
   * journal date first.
   *
   * An entry carrying two pins at the same saved place is returned once: the
   * question is which entries happened there, not how many pins they hold.
   */
  listEntriesBySavedLocation(savedLocationId: number): JournalEntry[];
  /**
   * Entries matching a structured filter, newest journal date first, up to
   * `limit`. An empty filter (nothing that narrows) returns the same thing
   * `listRecentEntries` would.
   *
   * `bodyScope` narrows further, to entries whose body runs past a word count —
   * the Entries browser's "Substantial Entries" tab. It is a separate argument
   * rather than a condition inside `filter` because the filter schema drops
   * fields outside its allowlist; see the note at the top of body-length.ts.
   * Omitted or `"all"` adds nothing. `minWords` is the Preferences threshold
   * (`substantial_min_words`); omitted means the shipped default of ten.
   */
  findEntries(
    filter: JournalFilter,
    limit: number,
    bodyScope?: JournalBodyScope,
    minWords?: number,
  ): JournalEntry[];
  /**
   * The statement `findEntries` would run for these arguments, with its
   * parameters inlined for display. Backs the Entries grid's "Show SQL" dialog.
   *
   * **Never prepare the result** — it is a rendering of the query, not a
   * parameterised one. Both come from the same builder, so they cannot drift.
   */
  findEntriesSql(
    filter: JournalFilter,
    limit: number,
    bodyScope?: JournalBodyScope,
    minWords?: number,
  ): string;
  getEntryById(id: number): JournalEntry | undefined;
  /**
   * The entries immediately older and newer than `entryId` in (entry_date,
   * entry_time, id) order. Both are absent if the entry itself doesn't exist.
   */
  getEntryNeighbors(entryId: number): JournalEntryNeighbors;
  createEntry(input: EntryWriteData): JournalEntry;
  updateEntry(id: number, input: EntryWriteData): JournalEntry;
  deleteEntry(id: number): void;
  /**
   * Applies the same change to every id in `ids`, in one transaction, and reports
   * what happened per row.
   *
   * Deliberately **not** expressible as a loop of `updateEntry`: that one rewrites
   * the whole aggregate (including `jrn_entry_locations`), so using it to change a
   * tag would drop every entry's locations on the floor. This writes only the
   * child rows and columns the change names.
   *
   * Locked entries are **skipped, not written** — `updateEntry` refuses them, and
   * a bulk path that quietly edited them would be a way around the lock. They come
   * back in `skippedLockedIds` so the caller can say so rather than silently
   * under-reporting. (Bulk *delete* is the opposite and moves locked entries too;
   * see the note on `recycleEntries` — the bin preserves the lock, so that one is
   * recoverable rather than a bypass.)
   *
   * The one exception is `options.ignoreLocked`, the Bulk overwrite dialog's
   * "Ignore locked" box: each locked entry is then unlocked, written and locked
   * again inside the same transaction, so a failure can never leave it unlocked.
   * Those ids come back in `relockedIds` (and in `updatedIds`).
   */
  bulkEditEntries(
    ids: number[],
    changes: BulkEntryEditData,
    options?: { ignoreLocked?: boolean },
  ): BulkEntryEditOutcome;
  /**
   * How many stored entries carry this exact date, time and title — the CSV
   * importer's duplicate check.
   *
   * A **count**, not a yes/no, for the same reason
   * `countMatchingTransactions` is one: `entry_time` and `title` both default
   * to `''`, so a bulk export can legitimately hold several untimed, untitled
   * rows on one day. Only by comparing how many the file holds against how many
   * are stored can the importer insert the shortfall and stay idempotent on
   * re-import — a boolean would collapse all of them into one entry.
   *
   * Date, time and title are compared as stored, except that title is trimmed
   * on both sides. Case is significant: a re-titled entry is a different entry.
   */
  countEntriesMatching(key: JournalEntryMatchKey): number;
  /**
   * The ids of every entry matching `key`, oldest first — the same predicate
   * `countEntriesMatching` counts.
   *
   * The overwrite import needs the id, not just the tally, to update a matched
   * entry in place. Ordered by id so that when a key has several copies, the
   * Nth CSV row overwrites the Nth stored entry deterministically rather than
   * whichever one SQLite happened to return first.
   */
  findEntryIdsMatching(key: JournalEntryMatchKey): number[];
  /**
   * The ids of every entry carrying this `(source, external_id)` pair, oldest
   * first — the calendar importer's duplicate check (migration 0088).
   *
   * Separate from `findEntryIdsMatching` because the two importers match on
   * different keys on purpose: a CSV row has no stable identity, so it is
   * matched on date+time+title, while a calendar event has a UID that survives
   * being renamed or rescheduled. Matching an .ics on date+time+title would
   * duplicate every event the reader ever edited in Google Calendar.
   *
   * Returns [] for a blank `externalId` rather than every hand-written entry:
   * an event with no UID has no identity to match on, and the '' / '' pair is
   * shared by the whole hand-written journal.
   */
  findEntryIdsBySource(source: string, externalId: string): number[];
  /** How many entries the journal holds in total, locked ones included. */
  countAllEntries(): number;
  /**
   * How many of those entries are locked. A separate count rather than a filter
   * on `listEntries` so the "clear everything" confirmation can say what it is
   * about to take without loading every entry and its child rows to find out.
   */
  countLockedEntries(): number;
  /**
   * How many entries carry the Log category — the Log section's population.
   *
   * A COUNT with a join rather than `listLogEntries().length`: that read is
   * `LIMIT`ed (500 by default), so using it as a tally would silently report the
   * cap once the Log outgrew it. Matched case-insensitively on the trimmed name,
   * the same looseness as `isLogEntry` — a hand-typed "log" counts.
   */
  countLogEntries(): number;
  /**
   * Deletes every entry and its child rows in one transaction, and returns how
   * many entries went. The managed category and tag lists, their icons, and the
   * saved filters are left alone — this empties the journal, it does not reset
   * the module.
   *
   * Deliberately blind to `is_locked`: the lock guards a single entry against a
   * stray click on its own delete button, not against a deliberate "clear
   * everything" that the caller has already confirmed by count.
   */
  deleteAllEntries(): number;
  setEntryPinned(id: number, isPinned: boolean): JournalEntry;
  setEntryLocked(id: number, isLocked: boolean): JournalEntry;
  /**
   * Sets the lock on many entries at once, in one transaction.
   *
   * **Writes locked rows**, unlike `bulkEditEntries` which skips them. Changing
   * the lock is the operation here, so refusing a locked row would make an
   * unlock impossible — the same reason `setLocked` in journal.ts carries no
   * lock check.
   *
   * Touches `is_locked` and nothing else: no `updated_at` bump, no child rows. A
   * lock is a change of custody rather than of the entry.
   */
  bulkSetEntriesLocked(ids: number[], isLocked: boolean): BulkEntryLockOutcome;
  /**
   * Seals many entries in **one transaction** — all of them or none.
   *
   * A partial batch is the failure mode worth preventing here: the plaintext is
   * blanked in the same write that stores the ciphertext, so a crash halfway
   * through would leave some rows needing a password and no record of which.
   *
   * Locked and already-encrypted rows are skipped and reported, not written.
   */
  bulkEncryptEntries(ids: number[], request: BulkEncryptRequest): BulkEncryptOutcome;

  // Managed category list.
  listCategories(): JournalCategory[];
  getCategoryByName(name: string): JournalCategory | undefined;
  upsertCategory(input: UpsertCategoryInput): JournalCategory;
  /** Deletes the category and detaches it from every entry, in one transaction. */
  deleteCategory(name: string): void;
  /** Used only by the icon-serving route — never by anything rendering a list. */
  getCategoryIcon(name: string): JournalTaxonomyIcon | undefined;
  /** `undefined` clears the icon, leaving the category itself untouched. */
  setCategoryIcon(name: string, icon: DecodedImage | undefined): void;
  /** A tint key, or `""` to clear it. Leaves everything else on the category alone. */
  setCategoryColor(name: string, color: TintColor | ""): void;

  // Managed tag list.
  listTags(): JournalTag[];
  getTagByName(name: string): JournalTag | undefined;
  upsertTag(input: UpsertTagInput): JournalTag;
  /** Deletes the tag and detaches it from every entry, in one transaction. */
  deleteTag(name: string): void;
  /** Used only by the icon-serving route — never by anything rendering a list. */
  getTagIcon(name: string): JournalTaxonomyIcon | undefined;
  /** `undefined` clears the icon, leaving the tag itself untouched. */
  setTagIcon(name: string, icon: DecodedImage | undefined): void;

  // Saved entry filters for the Entries browser. `saveFilter` is an upsert by
  // name (UNIQUE (name) — migration 0043), so there's no separate create/update.
  listFilters(): SavedJournalFilter[];
  /**
   * The distinct categories in use, for the Filtering card's grouped mode and
   * the builder's datalist. Derived from the filters themselves — there is no
   * catalog table (migration 0152) — so a category stops existing when the last
   * filter carrying it is deleted or re-labelled.
   */
  listFilterCategories(): string[];
  getFilterById(id: number): SavedJournalFilter | undefined;
  saveFilter(input: JournalFilterWriteData): SavedJournalFilter;
  deleteFilter(id: number): void;

  // Insert-if-absent for names referenced by an entry, so saving/importing an
  // entry never fails on an unknown category/tag. Existing rows are left as-is
  // (descriptions are preserved).
  registerCategoriesIfMissing(names: string[]): void;
  registerTagsIfMissing(names: string[]): void;

  // The most-used tags/categories across all entries, highest count first, up to
  // `limit` — for the "Top Tags" / "Top Categories" lists.
  listTopTags(limit: number): JournalTaxonomyCount[];
  listTopCategories(limit: number): JournalTaxonomyCount[];

  /**
   * How many entries carry each category/tag name — *every* name that appears on
   * an entry, with no limit.
   *
   * Deliberately separate from `listTopCategories`/`listTopTags` rather than a
   * `limit`-less overload of them: those answer "the busiest few, biggest
   * first" for a dashboard card, and their required `limit` is the guard that
   * keeps a card from rendering two hundred rows. This answers "which managed
   * names does no entry use", which is only correct over the *whole* set — a
   * top-N read can't distinguish "unused" from "fell outside the cap", and a
   * caller passing a magic large number to fake it would be a silent
   * correctness bug the day the journal outgrew it.
   *
   * Names come back exactly as stored on the entry rows, un-normalized; folding
   * `"work"` and `"Work"` together is the use-case's job, not the query's.
   */
  countEntriesByCategory(): JournalTaxonomyCount[];
  countEntriesByTag(): JournalTaxonomyCount[];

  /**
   * Folds `sources` into `target`, in one transaction — the Meta Data card's
   * bulk Merge. Creates `target` in the managed list if it isn't there, moves
   * every entry pairing over, and deletes the source rows.
   *
   * **Why this is one repository method and not a loop of renames.**
   * `jrn_entry_categories` carries `UNIQUE (entry_id, category_name)`, so a
   * plain `UPDATE ... SET category_name = target` throws the moment one entry
   * carries two of the sources — which is the ordinary case when merging
   * near-duplicates. The implementation therefore *adds* the target pairing with
   * `INSERT OR IGNORE` and then deletes the source pairings, sidestepping the
   * unique index instead of fighting it. Getting that wrong is a constraint
   * error on real data, so it lives here once rather than at each caller.
   *
   * Atomic for the same reason: a half-done merge would leave entries pointing
   * at a managed row that had already been deleted.
   *
   * `target` may itself be one of `sources` (folding the others into one of
   * them); that source is then kept rather than deleted. Icon and description
   * handling is the use-case's call, not this method's — see `mergeTaxonomy`.
   *
   * Returns how many entries ended up carrying `target`.
   */
  mergeCategories(sources: string[], target: string): number;
  mergeTags(sources: string[], target: string): number;

  /**
   * How many **distinct** entries carry any of `names` — what a merge of those
   * names into one would leave behind.
   *
   * Its own method rather than a sum over `countEntriesByCategory`, because
   * summing double-counts: merging two near-duplicates, the ordinary case, has
   * entries carrying both, and `7 + 4` would promise 11 where the answer is 9.
   * This number is shown in the confirm the reader decides on, so it has to be
   * the real one. `COUNT(DISTINCT entry_id)` is the whole implementation.
   */
  countDistinctEntriesWithCategories(names: string[]): number;
  countDistinctEntriesWithTags(names: string[]): number;

  // Entry counts grouped by year and month, newest year first, months DESC within each year.
  countEntriesByYearAndMonth(): JournalYearCount[];

  // Prefill templates (migration 0062). `savePrefillTemplate` covers both create
  // and update — the input carries an optional id — because the editor is one
  // form either way and a split would duplicate its validation.
  listPrefillTemplates(): JournalPrefillTemplate[];
  getPrefillTemplateById(id: number): JournalPrefillTemplate | undefined;
  getPrefillTemplateByName(name: string): JournalPrefillTemplate | undefined;
  savePrefillTemplate(input: PrefillTemplateWriteData): JournalPrefillTemplate;
  deletePrefillTemplate(id: number): void;
  setPrefillTemplateEnabled(id: number, isEnabled: boolean): JournalPrefillTemplate;

  /**
   * A template's icon bytes (migration 0176). Used **only** by the serving route
   * — everything rendering a list reads `iconMimeType` off the domain type
   * instead, which is why `PREFILL_TEMPLATE_COLUMNS` omits the blob.
   */
  getPrefillTemplateIcon(id: number): JournalTaxonomyIcon | undefined;
  /** `undefined` removes the icon, leaving the template itself untouched. */
  setPrefillTemplateIcon(id: number, icon: DecodedImage | undefined): void;

  // Taxonomy combos (migration 0177). Same create-or-update shape as the prefill
  // templates above, and for the same reason: the editor is one form either way.
  listTaxonomyCombos(): JournalTaxonomyCombo[];
  getTaxonomyComboById(id: number): JournalTaxonomyCombo | undefined;
  getTaxonomyComboByName(name: string): JournalTaxonomyCombo | undefined;
  saveTaxonomyCombo(input: TaxonomyComboWriteData): JournalTaxonomyCombo;
  deleteTaxonomyCombo(id: number): void;

  // Combo groups (migration 0197). Same create-or-update shape as the combos.
  listTaxonomyComboGroups(): JournalTaxonomyComboGroup[];
  getTaxonomyComboGroupById(id: number): JournalTaxonomyComboGroup | undefined;
  getTaxonomyComboGroupByName(name: string): JournalTaxonomyComboGroup | undefined;
  saveTaxonomyComboGroup(input: TaxonomyComboGroupWriteData): JournalTaxonomyComboGroup;
  /** Deletes the group and moves its combos to Ungrouped, in one transaction. */
  deleteTaxonomyComboGroup(id: number): void;
  /** Used only by the icon route and the metadata backup — never by a list. */
  getTaxonomyComboGroupIcon(id: number): JournalTaxonomyIcon | undefined;
  /** `undefined` removes the icon, leaving the group itself untouched. */
  setTaxonomyComboGroupIcon(id: number, icon: DecodedImage | undefined): void;

  /**
   * The distinct values already used for one prefill-able field, most-used first,
   * up to `limit` — the autocomplete list behind the template editor's value box.
   *
   * Only the free-text fields are answerable here (`title`, `content`,
   * `placeName`); categories and tags have their own managed lists, and date/time
   * have nothing worth suggesting. Anything else returns [].
   */
  listDistinctFieldValues(field: JournalPrefillField, limit: number): string[];

  // Recycle bin (migration 0079). "Deleting" a duplicate moves it here, so a
  // mis-checked box is recoverable.

  /**
   * Moves `ids` out of jrn_entries and into the bin, with their categories,
   * tags and locations, in one transaction. Returns how many entries moved.
   *
   * Ids that don't exist are skipped rather than throwing: the list the user
   * ticked was rendered from a snapshot, and an entry deleted from another tab
   * in the meantime is the outcome they asked for, not an error.
   *
   * Blind to `is_locked` on purpose — the bin is what makes that safe. See the
   * migration log.
   */
  recycleEntries(ids: number[]): number;
  /** Everything in the bin, newest deleted first. */
  listRecycledEntries(): RecycledJournalEntry[];
  /**
   * Moves rows back into jrn_entries by their `recycledId`, with children, in
   * one transaction. Returns how many were restored.
   *
   * Each entry goes back at its original id when that id is still free,
   * otherwise at a fresh one. Unknown ids are skipped, same reasoning as
   * `recycleEntries`.
   */
  restoreRecycledEntries(recycledIds: number[]): number;
  /** Removes rows from the bin permanently, with children. Returns the count. */
  deleteRecycledEntriesForever(recycledIds: number[]): number;
  /** Empties the bin, children included. Returns how many entries went. */
  emptyRecycleBin(): number;
  /** How many entries the bin holds — for the confirm dialog's count. */
  countRecycledEntries(): number;

}

/**
 * Persons and their entry links (migration 0189).
 *
 * A port of its own rather than more methods on `JournalRepository`: person links
 * are not part of the entry aggregate (see the migration), so nothing that writes
 * an entry needs to know they exist, and `JournalRepository` is already the
 * largest interface in the app.
 *
 * Every read that counts or lists entries joins `jrn_entries`, so an entry
 * sitting in the recycle bin — whose links are deliberately kept — is invisible.
 */
export interface JournalPersonRepository {
  /** Every person, display name A→Z, with live linked-entry counts. */
  listPersons(): JournalPerson[];
  getPersonById(id: number): JournalPerson | undefined;
  /** Case-insensitive, matching the table's NOCASE unique index. */
  getPersonByDisplayName(displayName: string): JournalPerson | undefined;
  createPerson(input: PersonWriteData): JournalPerson;
  updatePerson(id: number, input: PersonWriteData): JournalPerson;
  /** Deletes the person and every link to it, in one transaction. */
  deletePerson(id: number): void;

  /** Used only by the serving route — never by anything rendering a list. */
  getPersonHeadshot(id: number): DecodedImage | undefined;
  /** `undefined` clears the headshot, leaving the person untouched. */
  setPersonHeadshot(id: number, image: DecodedImage | undefined): void;

  /** The people linked to one entry, display name A→Z. */
  listPersonsForEntry(entryId: number): JournalPerson[];
  /** Replaces an entry's links with exactly `personIds`, in one transaction. */
  replaceEntryPersons(entryId: number, personIds: number[]): void;
  /**
   * Adds links from `personId` to each of `entryIds`; existing links are left
   * alone (INSERT OR IGNORE). Ids that aren't live entries are skipped. Returns
   * how many links were actually created.
   */
  linkPersonToEntries(personId: number, entryIds: number[]): number;

  /**
   * Every live entry carrying `tagName` (exact, as stored), newest first, each
   * flagged with whether it already links to `personId`.
   */
  listTagMatchesForPerson(tagName: string, personId: number): JournalPersonTagMatch[];

  /** Every live link `personId` has, with each entry's date — for the metadata backup. */
  listEntryLinksForPerson(personId: number): JournalPersonEntryLink[];
  /** The date of a live entry, or undefined when there is none at that id. */
  getEntryDate(entryId: number): string | undefined;
}

/** What one GET of a calendar feed came back with. */
export interface CalendarFeedResponse {
  status: number;
  text: string;
}

/**
 * Fetches a calendar feed (Google's secret iCal address) over HTTPS.
 *
 * A port so `fetchCalendarFeed` stays testable offline, like `LyricsClient`.
 * The adapter must **not** follow redirects and must stop reading at
 * `maxBytes`: the URL has already been checked against Google's host, and a
 * redirect would take the request somewhere that check never saw.
 *
 * Throws `CalendarFeedTooLargeError` past `maxBytes`; any other throw is a
 * network failure or timeout.
 */
export interface CalendarFeedClient {
  get(url: string, limits: { timeoutMs: number; maxBytes: number }): Promise<CalendarFeedResponse>;
}

/** One user's draft as stored: the JSON and its stamp, unparsed. See `getJournalDraft`. */
export interface StoredJournalDraft {
  draftJson: string;
  savedAt: string;
}

/**
 * The New Entry form's unsaved draft, one per user (migration 0219). Its own port:
 * a draft is not an entry, and nothing that reads or writes entries needs it. The
 * repository stores text; `draft.ts` decides what a valid draft is.
 */
export interface JournalDraftRepository {
  getDraft(userId: number): StoredJournalDraft | undefined;
  /** Inserts or replaces the user's one draft. */
  saveDraft(userId: number, draft: StoredJournalDraft): void;
  /** No-op when the user has none. */
  deleteDraft(userId: number): void;
}
