import {
  decodeImageUpload,
  type DecodedImage,
  type ImageUploadInput,
} from "@/lib/shared/image-upload";
import type { JournalBodyScope } from "./body-length";
import { decryptText, encryptText } from "@/lib/shared/encryption";
import { isSafeGeneratedIconSvg } from "./generated-icons";
import { fetchIconSvg } from "./icon-fetch";
import type { JournalRepository } from "./ports";
import type { TintColor } from "@/lib/shared/tint";
import {
  MAX_JOURNAL_ICON_BYTES,
  createEntrySchema,
  journalFilterSchema,
  saveJournalFilterSchema,
  updateEntrySchema,
  setCategoryColorSchema,
  upsertCategorySchema,
  upsertTagSchema,
} from "./schema";
import type {
  CreateEntryInput,
  SaveJournalFilterInput,
  SetCategoryColorInput,
  UpdateEntryInput,
  UpsertCategoryInput,
  UpsertTagInput,
} from "./schema";
import type {
  JournalCategory,
  JournalEntry,
  JournalEntryNeighbors,
  JournalFilter,
  JournalTag,
  JournalTaxonomyCount,
  JournalTaxonomyIcon,
  JournalYearCount,
  SavedJournalFilter,
  TodayInHistoryEntry,
} from "./types";

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2}-\d{2})$/;

// Trims, drops blanks, and de-duplicates a list of category/tag names while
// preserving first-seen order. This is where an importer's raw split result
// ("tag1", " tag2 ", "tag1", "") becomes a clean ["tag1", "tag2"].
function normalizeNames(names: string[]): string[] {
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const raw of names) {
    const name = raw.trim();
    if (name === "" || seen.has(name)) continue;
    seen.add(name);
    cleaned.push(name);
  }
  return cleaned;
}

export function listEntries(repo: JournalRepository): JournalEntry[] {
  return repo.listEntries();
}

/**
 * How many rows the Journal home's Recent entries card shows. Shared by the
 * page's first read and the bulk-action refresh, so a write hands back the same
 * slice the reader was looking at.
 */
export const RECENT_JOURNAL_ENTRY_LIMIT = 25;

/** The most recent entries, newest journal date first — for the module's overview list. */
export function listRecentEntries(
  repo: JournalRepository,
  limit = RECENT_JOURNAL_ENTRY_LIMIT,
): JournalEntry[] {
  if (!Number.isInteger(limit) || limit <= 0) {
    throw new Error(`listRecentEntries: limit must be a positive integer, got ${limit}.`);
  }
  return repo.listRecentEntries(limit);
}

/**
 * Entries matching `term`, newest journal date first, up to `limit`. The term is
 * matched case-insensitively as a substring of an entry's date, time, title,
 * content, place, categories, or tags — the search box on the home screen.
 * A blank term matches nothing rather than dumping the whole journal.
 */
/**
 * Every entry dated in [startDate, endDate] inclusive, oldest first — what the
 * Calendar screen reads for the period it is showing.
 *
 * Unbounded on purpose: the caller has already bounded the query by choosing a
 * range, and a LIMIT here would silently blank the busiest days of a month
 * rather than the least interesting ones. Use the range to control the cost.
 */
export function listEntriesInDateRange(
  repo: JournalRepository,
  startDate: string,
  endDate: string,
): JournalEntry[] {
  if (!ISO_DATE_PATTERN.test(startDate)) {
    throw new Error(`listEntriesInDateRange: startDate must be YYYY-MM-DD, got "${startDate}".`);
  }
  if (!ISO_DATE_PATTERN.test(endDate)) {
    throw new Error(`listEntriesInDateRange: endDate must be YYYY-MM-DD, got "${endDate}".`);
  }
  // ISO dates compare lexicographically, so this needs no parsing. An inverted
  // range is a caller bug, not an empty result: BETWEEN would quietly return
  // nothing and look like "no entries that month".
  if (endDate < startDate) {
    throw new Error(
      `listEntriesInDateRange: endDate "${endDate}" is before startDate "${startDate}".`,
    );
  }
  return repo.listEntriesInDateRange(startDate, endDate);
}

export function searchEntries(repo: JournalRepository, term: string, limit = 25): JournalEntry[] {
  const trimmed = term.trim();
  if (trimmed === "") return [];
  if (!Number.isInteger(limit) || limit <= 0) {
    throw new Error(`searchEntries: limit must be a positive integer, got ${limit}.`);
  }
  return repo.searchEntries(trimmed, limit);
}

/**
 * Entries matching a saved/structured filter, newest journal date first.
 *
 * Unlike `searchEntries`, a filter that narrows nothing returns **everything**
 * (up to `limit`) rather than nothing: the Entries browser's "All entries" option
 * is an empty filter, and a blank browse screen would be the wrong default there.
 */
export function findEntries(
  repo: JournalRepository,
  filter: JournalFilter,
  limit = 200,
  bodyScope: JournalBodyScope = "all",
  minWords?: number,
): JournalEntry[] {
  if (!Number.isInteger(limit) || limit <= 0) {
    throw new Error(`findEntries: limit must be a positive integer, got ${limit}.`);
  }
  // `bodyScope` is passed straight through rather than folded into `filter`:
  // the parse below drops any condition outside the schema's allowlist, so a
  // body-length condition inside the filter would vanish here without a word.
  // See the note at the top of body-length.ts.
  return repo.findEntries(journalFilterSchema.parse(filter), limit, bodyScope, minWords);
}

/**
 * The statement `findEntries` runs, with its parameters inlined for display.
 *
 * Parses the filter exactly as `findEntries` does, so what the reader is shown
 * reflects the same normalisation the real read applied — a condition the
 * schema drops is missing from both, rather than appearing only in the display.
 *
 * **Display only.** The result is not parameterised and must never be prepared.
 */
export function entriesSql(
  repo: JournalRepository,
  filter: JournalFilter,
  limit = 200,
  bodyScope: JournalBodyScope = "all",
  minWords?: number,
): string {
  if (!Number.isInteger(limit) || limit <= 0) {
    throw new Error(`entriesSql: limit must be a positive integer, got ${limit}.`);
  }
  return repo.findEntriesSql(journalFilterSchema.parse(filter), limit, bodyScope, minWords);
}

/**
 * The category that marks an entry as a logged activity rather than something
 * written — seeded by migration 0088, and the default the calendar import
 * applies.
 *
 * A constant, not a literal at each call site: the name is the natural key, and
 * a typo in one place would silently re-admit every logged entry into the Today
 * in History widget.
 */
export const LOG_CATEGORY_NAME = "Log";

/**
 * True when an entry carries the Log category, compared case-insensitively.
 *
 * Deliberately looser than the SQL path (`listLogEntries` / `listNonLogEntries`),
 * which matches the seeded name exactly. This one guards the Today in History
 * widget, where being wrong is asymmetric: letting a hand-typed "log" entry
 * through crowds out a written memory, while excluding one is invisible. The SQL
 * path backs a *browser*, where silently hiding a row whose category the reader
 * can read on screen would be the worse error.
 */
export function isLogEntry(entry: JournalEntry): boolean {
  return entry.categories.some(
    (category) => category.trim().toLowerCase() === LOG_CATEGORY_NAME.toLowerCase(),
  );
}

/**
 * Which population a filtered read is scoped to.
 *
 * `"all"` exists because the Entries browser's **Main tab now shows everything**,
 * Log entries included — previously it was `"exclude"`, and a tag whose entries
 * were all logged activities (a phone-call tag, say) counted on the Statistics
 * card but produced an empty Main list when the reader clicked it. The count was
 * right and the destination couldn't show it.
 */
export type JournalLogScope = "only" | "exclude" | "all";

/**
 * `filter` scoped to one population — the condition behind the Entries browser's
 * Main/Log tabs.
 *
 * `"all"` returns the filter **unchanged**, which is the whole reason this takes a
 * three-state scope rather than a boolean: "no Log condition" is not expressible
 * as either value of an `include` flag, and Main needs exactly that.
 *
 * For the other two the condition is added as its **own group** rather than as one
 * more condition inside the reader's groups. A saved filter may join its
 * conditions with OR, and pushing the Log test in beside them would make it one
 * more alternative rather than a requirement: `category hasAny Trip OR title ~
 * beach` would come back as `... OR category hasNone Log`, which matches nearly
 * everything. A separate group combined with the top-level AND is the only
 * arrangement that holds for both joins.
 *
 * Note those two force the top-level join to AND, so the Log tab can't leak: a
 * filter whose groups were OR-joined still cannot pull a non-Log entry into it.
 * `"all"` preserves the reader's own join, because it adds nothing to combine.
 */
export function withLogCondition(filter: JournalFilter, scope: JournalLogScope): JournalFilter {
  if (scope === "all") return filter;
  return {
    join: "AND",
    // Carried through: this rebuilds the *conditions* to bolt the Log category on,
    // and dropping the sort here would silently ignore the user's chosen order on
    // every Log and non-Log list.
    sort: filter.sort,
    groups: [
      ...filter.groups,
      {
        join: "AND",
        conditions: [
          {
            field: "category",
            operator: scope === "only" ? "hasAny" : "hasNone",
            values: [LOG_CATEGORY_NAME],
          },
        ],
      },
    ],
  };
}

/**
 * Which lock population a list is scoped to — the condition behind the Entries
 * browser's "All Entries" and "Unlocked Entries" tabs.
 *
 * Deliberately a separate three-state scope from `JournalLogScope` rather than a
 * boolean, for the same reason: "add no lock condition at all" is what the All
 * Entries tab needs, and that is not either value of an `unlocked` flag.
 */
export type JournalLockScope = "all" | "locked" | "unlocked";

/**
 * `filter` scoped to one lock population.
 *
 * Mirrors `withLogCondition` exactly, and for the same reasons — read the note
 * there first. The condition goes in as its **own group** combined with a
 * top-level AND, never as one more condition inside the reader's groups: a saved
 * filter may join its conditions with OR, and pushing `isLocked is false` in
 * beside them would make it one more *alternative*, so `category hasAny Trip OR
 * title ~ beach` would come back as `... OR isLocked is false` and pull in
 * locked entries the tab is defined to exclude. A separate AND group is the only
 * arrangement that holds for both joins, and it means the Unlocked tab cannot
 * leak a locked entry however the reader's filter is built.
 *
 * `"all"` returns the filter **unchanged** — it adds nothing to combine, so the
 * reader's own join is preserved.
 *
 * Composes with `withLogCondition` in either order: both append a group and both
 * force AND, so the result is the same set of groups either way.
 */
export function withLockedCondition(
  filter: JournalFilter,
  scope: JournalLockScope,
): JournalFilter {
  if (scope === "all") return filter;
  return {
    join: "AND",
    // Carried through for the same reason as withLogCondition: this rebuilds the
    // *conditions*, and dropping the sort would silently ignore the reader's
    // chosen order on every scoped list.
    sort: filter.sort,
    groups: [
      ...filter.groups,
      {
        join: "AND",
        conditions: [
          {
            field: "isLocked",
            operator: "is",
            // Boolean fields compare against the strings "true"/"false"; see the
            // `kind: "boolean"` branch of compileCondition in filters.ts.
            value: scope === "locked" ? "true" : "false",
          },
        ],
      },
    ],
  };
}

/**
 * Every entry carrying the Log category, newest journal date first — the Entries
 * browser's Log tab.
 *
 * Built on `findEntries` with a one-condition filter rather than a new query, so
 * the Log list is sorted, limited and SQL-built by exactly the same path the
 * Entries browser uses.
 *
 * Matches the seeded `Log` name **exactly**: `jrn_entry_categories.category_name`
 * is not declared COLLATE NOCASE, so the `IN (...)` this compiles to is a binary
 * comparison. That is intended rather than a limitation to route around — the
 * category is seeded once by migration 0088 and reused from the managed list, so
 * a stored "log" is a *different* category the reader made on purpose. See the
 * note on `isLogEntry`, which is looser, and why.
 */
export function listLogEntries(repo: JournalRepository, limit = 500): JournalEntry[] {
  return findEntries(repo, withLogCondition({ join: "AND", groups: [] }, "only"), limit);
}

/**
 * Every entry **not** carrying the Log category — the Entries browser's Main
 * tab, and the complement of `listLogEntries`.
 *
 * `hasNone` is the taxonomy operator's negative form — a correlated NOT EXISTS,
 * not a negated `hasAny` — so an entry carrying Log *and* three other categories
 * is still excluded.
 */
export function listNonLogEntries(repo: JournalRepository, limit = 500): JournalEntry[] {
  return findEntries(repo, withLogCondition({ join: "AND", groups: [] }, "exclude"), limit);
}

export function listFilters(repo: JournalRepository): SavedJournalFilter[] {
  return repo.listFilters();
}

export function getFilter(repo: JournalRepository, id: number): SavedJournalFilter | undefined {
  return repo.getFilterById(id);
}

/**
 * The categories saved filters are currently labelled with — the grouped mode's
 * option list and the builder's suggestions. No catalog backs this, so it is
 * exactly "what is in use right now".
 */
export function listFilterCategories(repo: JournalRepository): string[] {
  return repo.listFilterCategories();
}

/** Saves a named filter, replacing any existing one with the same name. */
export function saveFilter(
  repo: JournalRepository,
  input: SaveJournalFilterInput,
): SavedJournalFilter {
  return repo.saveFilter(saveJournalFilterSchema.parse(input));
}

export function deleteFilter(repo: JournalRepository, id: number): void {
  repo.deleteFilter(id);
}

export function getEntry(repo: JournalRepository, id: number): JournalEntry | undefined {
  return repo.getEntryById(id);
}

/**
 * The entries either side of `id` for previous/next navigation, in the same
 * order the entries list uses. `previous` is the older neighbour, `next` the
 * newer one; both are absent for an unknown id or at the ends of the journal.
 */
export function getEntryNeighbors(repo: JournalRepository, id: number): JournalEntryNeighbors {
  if (!Number.isInteger(id) || id <= 0) {
    throw new Error(`getEntryNeighbors: id must be a positive integer, got ${id}.`);
  }
  return repo.getEntryNeighbors(id);
}

/**
 * Entries from earlier years that fall on the same month and day as
 * `referenceDate` ("YYYY-MM-DD"), each paired with how many years ago it was.
 * The reference date is passed in rather than read from the clock so the result
 * is deterministic and testable.
 *
 * Entries in the reference year itself are excluded ("same month and day, but
 * not year"), as are any dated after it. Results are newest first, i.e.
 * ascending in yearsAgo. Note that on Feb 29 only other leap years can match.
 */
export function listTodayInHistory(
  repo: JournalRepository,
  referenceDate: string,
): TodayInHistoryEntry[] {
  const match = ISO_DATE_PATTERN.exec(referenceDate);
  if (!match) {
    throw new Error(`listTodayInHistory: referenceDate must be YYYY-MM-DD, got "${referenceDate}".`);
  }
  const referenceYear = Number(match[1]);
  const monthDay = match[2];

  return repo
    .listEntriesByMonthDay(monthDay)
    // Logged activities are excluded here and nowhere else. The widget is a
    // handful of slots for "what happened on this day years ago", and an
    // imported calendar can hold hundreds of routine events per date -- they
    // would crowd out every written entry the card exists to resurface.
    // Entries, Calendar and search still show them.
    .filter((entry) => !isLogEntry(entry))
    .map((entry) => ({ entry, yearsAgo: referenceYear - Number(entry.date.slice(0, 4)) }))
    .filter((candidate) => candidate.yearsAgo > 0)
    .sort((a, b) => a.yearsAgo - b.yearsAgo);
}

/**
 * Creates an entry with its categories, tags, and locations. Any referenced
 * category/tag that isn't in the managed lists yet is auto-registered first, so
 * imports never fail on unknown names.
 */
export function createEntry(repo: JournalRepository, input: CreateEntryInput): JournalEntry {
  const validated = createEntrySchema.parse(input);
  const categories = normalizeNames(validated.categories);
  const tags = normalizeNames(validated.tags);

  repo.registerCategoriesIfMissing(categories);
  repo.registerTagsIfMissing(tags);

  return repo.createEntry({ ...validated, categories, tags });
}

/**
 * Replaces an entry's contents. Refuses to touch a locked entry — the caller
 * must unlock it via setLocked first. Missing categories/tags are auto-registered
 * just like createEntry.
 */
export function updateEntry(
  repo: JournalRepository,
  id: number,
  input: UpdateEntryInput,
): JournalEntry {
  const existing = repo.getEntryById(id);
  if (!existing) throw new Error(`No journal entry with id ${id}.`);
  if (existing.isLocked) {
    throw new Error(`Journal entry ${id} is locked; unlock it before editing.`);
  }

  const validated = updateEntrySchema.parse(input);
  const categories = normalizeNames(validated.categories);
  const tags = normalizeNames(validated.tags);

  repo.registerCategoriesIfMissing(categories);
  repo.registerTagsIfMissing(tags);

  // `isLocked` is carried from the stored row, not from `validated`. The update
  // schema is the create schema, where it defaults to `false`, and the repository
  // writes `is_locked` unconditionally — so a caller that doesn't resend the flag
  // (none of them do) would silently unlock the entry it just edited. Today the
  // guard above means only an unlocked entry ever reaches this line, so the value
  // is `false` either way; pinning it here is what keeps that true if the guard is
  // ever relaxed. `setLocked` remains the only way to change a lock.
  //
  // The encryption columns are carried the same way and for a sharper version of
  // the same reason: they also default to blank in the schema, and writing those
  // defaults over a real entry would blank the ciphertext while leaving
  // `is_encrypted` set — the entry's text destroyed, with nothing on screen to
  // say so. `editEncryptedEntry` is the only path that may change them.
  return repo.updateEntry(id, {
    ...validated,
    categories,
    tags,
    isLocked: existing.isLocked,
    isEncrypted: existing.isEncrypted,
    titleEncrypted: existing.titleEncrypted,
    contentEncrypted: existing.contentEncrypted,
    passwordHint: existing.passwordHint,
    // An encrypted entry's plaintext columns stay blank. Without this a save
    // from a screen holding decrypted text would write that text straight back
    // in the clear — the one failure here that is both silent and unrecoverable.
    title: existing.isEncrypted ? "" : validated.title,
    content: existing.isEncrypted ? "" : validated.content,
  });
}

/** Deletes an entry and its child rows. Refuses a locked entry, same as update. */
export function deleteEntry(repo: JournalRepository, id: number): void {
  const existing = repo.getEntryById(id);
  if (!existing) throw new Error(`No journal entry with id ${id}.`);
  if (existing.isLocked) {
    throw new Error(`Journal entry ${id} is locked; unlock it before deleting.`);
  }
  repo.deleteEntry(id);
}

/** What the journal holds right now — the numbers the clear-all warning quotes. */
export interface JournalEntryTally {
  totalCount: number;
  /** How many of `totalCount` are locked. Locked entries are cleared too. */
  lockedCount: number;
  /**
   * How many of `totalCount` carry the Log category. Overlaps `lockedCount` —
   * the three numbers are separate views of one population, not a breakdown
   * that sums to the total.
   */
  logCount: number;
  /**
   * How many entries sit in the recycle bin. Unlike the other three this one is
   * *not* a view of `totalCount` — binned rows live in `jrn_recycled_entries`
   * and have already left the journal, so it counts a disjoint population.
   */
  recycledCount: number;
}

export function countAllEntries(repo: JournalRepository): JournalEntryTally {
  return {
    totalCount: repo.countAllEntries(),
    lockedCount: repo.countLockedEntries(),
    logCount: repo.countLogEntries(),
    recycledCount: repo.countRecycledEntries(),
  };
}

/**
 * Empties the journal: every entry and its categories, tags and locations go,
 * locked ones included. Returns how many entries were deleted.
 *
 * Unlike `deleteEntry` this does not refuse a locked entry — see
 * `JournalRepository.deleteAllEntries` for why. The managed category and tag
 * lists, their uploaded icons, the saved filters, the CSV mappings and the
 * prefill templates all survive, so a cleared journal can be re-imported into
 * the same setup.
 */
export function clearAllEntries(repo: JournalRepository): { deletedCount: number } {
  return { deletedCount: repo.deleteAllEntries() };
}

export function setPinned(repo: JournalRepository, id: number, isPinned: boolean): JournalEntry {
  if (!repo.getEntryById(id)) throw new Error(`No journal entry with id ${id}.`);
  return repo.setEntryPinned(id, isPinned);
}

// Not blocked when the entry is locked — this is the only way to unlock one.
export function setLocked(repo: JournalRepository, id: number, isLocked: boolean): JournalEntry {
  if (!repo.getEntryById(id)) throw new Error(`No journal entry with id ${id}.`);
  return repo.setEntryLocked(id, isLocked);
}

// --- Encryption (migration 0131) ---------------------------------------------
//
// One password per entry. The same password may be reused across entries, but
// each is sealed independently — there is no vault, no master key, and nothing
// that can open two entries at once.
//
// **Nothing here stores the password or anything derived from it** other than the
// ciphertext. Forgetting it destroys that entry permanently; the UI says so
// before it happens. `isLocked` is a separate, unrelated edit guard.

/** An entry's decrypted text, returned for display and never written back. */
export interface DecryptedEntryText {
  title: string;
  content: string;
}

/**
 * Seals an entry's title and content under `password`.
 *
 * The plaintext columns are blanked in the same write that stores the ciphertext,
 * so there is no window in which both exist. Everything else — date, place,
 * weather, categories, tags, locations and images — stays readable, because that
 * is what the lists, the calendar and the filters are built from.
 *
 * `hint` is stored **in the clear** and must never contain the password; the form
 * that collects it says so.
 */
export function encryptEntry(
  repo: JournalRepository,
  id: number,
  password: string,
  hint = "",
): JournalEntry {
  const existing = repo.getEntryById(id);
  if (!existing) throw new Error(`No journal entry with id ${id}.`);
  if (existing.isLocked) {
    throw new Error(`Journal entry ${id} is locked; unlock it before encrypting.`);
  }
  if (existing.isEncrypted) throw new Error(`Journal entry ${id} is already encrypted.`);
  if (password === "") throw new Error("A password is required to encrypt an entry.");

  return repo.updateEntry(id, {
    ...toWriteData(existing),
    title: "",
    content: "",
    isEncrypted: true,
    // Separate blobs, each with its own salt and IV — never one key over two
    // plaintexts with a shared IV.
    titleEncrypted: encryptText(existing.title, password),
    contentEncrypted: encryptText(existing.content, password),
    passwordHint: hint,
  });
}

/**
 * Creates an entry already sealed — the New Entry screen's "Save entry
 * encrypted".
 *
 * One write, not create-then-encrypt. Doing it in two steps would put the
 * plaintext title and content on disk in between, and a failure after the first
 * step would leave an entry the writer believes is encrypted and isn't. Here the
 * text is encrypted **before** `createEntry` is called, so the plaintext columns
 * are never written at all.
 *
 * Everything else about the entry — date, place, weather, categories, tags,
 * locations — is created exactly as an ordinary entry's would be, including the
 * auto-registration of unknown category and tag names.
 */
export function createEncryptedEntry(
  repo: JournalRepository,
  input: CreateEntryInput,
  password: string,
  hint = "",
): JournalEntry {
  if (password === "") throw new Error("A password is required to encrypt an entry.");

  // Parsed first so the defaults are applied and `title`/`content` are strings
  // rather than possibly-undefined — the same shape createEntry would see.
  const validated = createEntrySchema.parse(input);

  return createEntry(repo, {
    ...validated,
    title: "",
    content: "",
    isEncrypted: true,
    titleEncrypted: encryptText(validated.title, password),
    contentEncrypted: encryptText(validated.content, password),
    passwordHint: hint,
  });
}

/**
 * Opens an entry for reading. **Writes nothing.**
 *
 * Throws `WrongPasswordError` from `@/lib/shared/encryption` when the password is wrong —
 * which is also what a tampered blob produces, since GCM cannot tell the two
 * apart and inventing a distinction would mean trusting something other than the
 * authentication tag.
 */
export function decryptEntry(
  repo: JournalRepository,
  id: number,
  password: string,
): DecryptedEntryText {
  const existing = repo.getEntryById(id);
  if (!existing) throw new Error(`No journal entry with id ${id}.`);
  if (!existing.isEncrypted) throw new Error(`Journal entry ${id} is not encrypted.`);

  return {
    title: decryptText(existing.titleEncrypted, password),
    content: decryptText(existing.contentEncrypted, password),
  };
}

/**
 * Saves new text into an entry that stays encrypted.
 *
 * The password is verified by decrypting the stored blobs first, so a wrong one
 * fails **before** anything is written — otherwise a typo would re-seal the entry
 * under a password the reader doesn't know, destroying it.
 *
 * Re-encrypts with a **fresh salt and IV**. Reusing the previous IV under the
 * same key would leak the relationship between the old and new text.
 */
export function editEncryptedEntry(
  repo: JournalRepository,
  id: number,
  password: string,
  text: DecryptedEntryText,
): JournalEntry {
  const existing = repo.getEntryById(id);
  if (!existing) throw new Error(`No journal entry with id ${id}.`);
  if (existing.isLocked) {
    throw new Error(`Journal entry ${id} is locked; unlock it before editing.`);
  }
  if (!existing.isEncrypted) throw new Error(`Journal entry ${id} is not encrypted.`);

  // Proves the password opens this entry. Throws before any write if it doesn't.
  decryptText(existing.titleEncrypted, password);

  return repo.updateEntry(id, {
    ...toWriteData(existing),
    title: "",
    content: "",
    isEncrypted: true,
    titleEncrypted: encryptText(text.title, password),
    contentEncrypted: encryptText(text.content, password),
    passwordHint: existing.passwordHint,
  });
}

/**
 * Decrypts an entry permanently, restoring its plaintext title and content and
 * clearing the blobs, the flag and the hint.
 *
 * The reverse of `encryptEntry`, and the step to take before rolling migration
 * 0131 back — a rollback with entries still encrypted destroys their only copy.
 */
export function removeEntryEncryption(
  repo: JournalRepository,
  id: number,
  password: string,
): JournalEntry {
  const existing = repo.getEntryById(id);
  if (!existing) throw new Error(`No journal entry with id ${id}.`);
  if (existing.isLocked) {
    throw new Error(`Journal entry ${id} is locked; unlock it before decrypting.`);
  }
  if (!existing.isEncrypted) throw new Error(`Journal entry ${id} is not encrypted.`);

  // Both blobs are opened before anything is written: a half-restored entry
  // would be worse than one that stays sealed.
  const title = decryptText(existing.titleEncrypted, password);
  const content = decryptText(existing.contentEncrypted, password);

  return repo.updateEntry(id, {
    ...toWriteData(existing),
    title,
    content,
    isEncrypted: false,
    titleEncrypted: "",
    contentEncrypted: "",
    passwordHint: "",
  });
}

/**
 * An entry as the repository's whole-aggregate write shape.
 *
 * `updateEntry` replaces everything, so each encryption use-case has to resend
 * the fields it isn't changing. Written out here once rather than spread across
 * four call sites that could each forget a different one.
 */
function toWriteData(entry: JournalEntry) {
  return {
    date: entry.date,
    time: entry.time,
    title: entry.title,
    content: entry.content,
    placeName: entry.placeName,
    weather: entry.weather,
    isPinned: entry.isPinned,
    isLocked: entry.isLocked,
    categories: entry.categories,
    tags: entry.tags,
    locations: entry.locations.map((location) => ({
      latitude: location.latitude,
      longitude: location.longitude,
      locationName: location.locationName,
      streetAddress: location.streetAddress,
    })),
    source: entry.source,
    externalId: entry.externalId,
    externalContent: entry.externalContent,
  };
}

export function listCategories(repo: JournalRepository): JournalCategory[] {
  return repo.listCategories();
}

export function upsertCategory(
  repo: JournalRepository,
  input: UpsertCategoryInput,
): JournalCategory {
  const validated = upsertCategorySchema.parse(input);
  return repo.upsertCategory(validated);
}

// Removing a category from the managed list also detaches it from every entry
// (the repository does both in one transaction).
export function deleteCategory(repo: JournalRepository, name: string): void {
  repo.deleteCategory(name);
}

/**
 * Stores the icon shown beside a category wherever it's listed. The category
 * must already exist — creating one as a side effect of an upload would let a
 * typo add a category nobody asked for.
 */
export function setCategoryIcon(
  repo: JournalRepository,
  name: string,
  input: ImageUploadInput,
): void {
  if (!repo.getCategoryByName(name)) throw new Error(`No category named "${name}".`);
  repo.setCategoryIcon(name, decodeImageUpload(input, MAX_JOURNAL_ICON_BYTES));
}

/**
 * Sets the colour a category's entries wear on the Calendar screen — a tint key,
 * or `""` to clear it. Same rule as the icon: the category must already exist,
 * so a typo in the CLI can't create one.
 */
export function setCategoryColor(repo: JournalRepository, input: SetCategoryColorInput): void {
  const { name, color } = setCategoryColorSchema.parse(input);
  if (!repo.getCategoryByName(name)) throw new Error(`No category named "${name}".`);
  repo.setCategoryColor(name, color);
}

/**
 * Category name → its tint key, for every category that has one. The Calendar
 * reads this to colour each entry's dot; categories with no colour are left out
 * rather than mapped to "", so a lookup miss means "use the default".
 */
export function categoryColorMap(
  categories: readonly JournalCategory[],
): Record<string, TintColor> {
  const map: Record<string, TintColor> = {};
  for (const category of categories) {
    if (category.color !== undefined) map[category.name] = category.color;
  }
  return map;
}

/** Removes a category's icon, leaving the category itself untouched. */
export function clearCategoryIcon(repo: JournalRepository, name: string): void {
  if (!repo.getCategoryByName(name)) throw new Error(`No category named "${name}".`);
  repo.setCategoryIcon(name, undefined);
}

/** Used only by the icon-serving route — never by anything rendering a list. */
export function getCategoryIcon(
  repo: JournalRepository,
  name: string,
): JournalTaxonomyIcon | undefined {
  return repo.getCategoryIcon(name);
}

export function listTags(repo: JournalRepository): JournalTag[] {
  return repo.listTags();
}

export function upsertTag(repo: JournalRepository, input: UpsertTagInput): JournalTag {
  const validated = upsertTagSchema.parse(input);
  return repo.upsertTag(validated);
}

// Removing a tag from the managed list also detaches it from every entry.
export function deleteTag(repo: JournalRepository, name: string): void {
  repo.deleteTag(name);
}

/** Stores the icon shown beside a tag wherever it's listed. Same rule as setCategoryIcon. */
export function setTagIcon(repo: JournalRepository, name: string, input: ImageUploadInput): void {
  if (!repo.getTagByName(name)) throw new Error(`No tag named "${name}".`);
  repo.setTagIcon(name, decodeImageUpload(input, MAX_JOURNAL_ICON_BYTES));
}

/** Removes a tag's icon, leaving the tag itself untouched. */
export function clearTagIcon(repo: JournalRepository, name: string): void {
  if (!repo.getTagByName(name)) throw new Error(`No tag named "${name}".`);
  repo.setTagIcon(name, undefined);
}

/**
 * Builds an icon for a name and returns it as storable bytes.
 *
 * Sources a real drawn glyph from the Iconify icon set when the name maps to one,
 * falling back to a locally drawn glyph (and finally a letter tile) offline or
 * when a name maps to nothing — so this never fails for want of a network.
 *
 * Deliberately not routed through `decodeImageUpload`: that validator's job is to
 * refuse a *user-supplied* image, and it excludes SVG precisely because uploaded
 * SVG served from our own origin is a stored-XSS vector. These bytes are either
 * ours or rewritten by us onto our own template, and `isSafeGeneratedIconSvg`
 * re-checks the exact string on its way to the DB — so the upload allowlist stays
 * closed while generated icons get their own, stricter check.
 */
async function buildFetchedIcon(name: string): Promise<DecodedImage> {
  const { svg, mimeType } = await fetchIconSvg(name);
  if (!isSafeGeneratedIconSvg(svg)) {
    throw new Error("The generated icon failed its safety check and was not saved.");
  }
  return { data: Buffer.from(svg, "utf8"), mimeType };
}

/**
 * Generates a category's icon from its name — the flash button in the
 * Categories & Tags editor.
 *
 * Replaces any existing icon, which is the point: the button is how you swap a
 * hand-uploaded icon for a generated one. The UI confirms first when there's
 * already an icon to lose.
 */
export async function generateCategoryIcon(repo: JournalRepository, name: string): Promise<void> {
  if (!repo.getCategoryByName(name)) throw new Error(`No category named "${name}".`);
  repo.setCategoryIcon(name, await buildFetchedIcon(name));
}

/** Generates a tag's icon from its name. Same rules as generateCategoryIcon. */
export async function generateTagIcon(repo: JournalRepository, name: string): Promise<void> {
  if (!repo.getTagByName(name)) throw new Error(`No tag named "${name}".`);
  repo.setTagIcon(name, await buildFetchedIcon(name));
}

/** What a batch icon fill did. */
export interface GenerateIconsSummary {
  generated: number;
  failed: number;
}

/** Which lists a batch icon fill should cover. Omit for both. */
export type TaxonomyKind = "category" | "tag";

/**
 * Fills in an icon for every category and tag that hasn't got one, or for just
 * one of the two lists when `kind` says so.
 *
 * Exists because the per-row button doesn't scale: a real journal accumulates
 * a couple of hundred tags, and none of them start with an icon. Missing-only by
 * design — a hand-uploaded icon is a deliberate choice and this must not
 * silently replace it; the per-row button is still how you overwrite one.
 *
 * Sequential rather than parallel: this is a courtesy to a free public API, and
 * the whole run is a background click, not something a reader waits on.
 */
export async function generateMissingTaxonomyIcons(
  repo: JournalRepository,
  kind?: TaxonomyKind,
): Promise<GenerateIconsSummary> {
  let generated = 0;
  let failed = 0;

  if (kind !== "tag") {
    for (const category of repo.listCategories()) {
      if (category.iconMimeType) continue;
      try {
        repo.setCategoryIcon(category.name, await buildFetchedIcon(category.name));
        generated += 1;
      } catch {
        // One bad name shouldn't abandon the other 200.
        failed += 1;
      }
    }
  }

  if (kind !== "category") {
    for (const tag of repo.listTags()) {
      if (tag.iconMimeType) continue;
      try {
        repo.setTagIcon(tag.name, await buildFetchedIcon(tag.name));
        generated += 1;
      } catch {
        failed += 1;
      }
    }
  }

  return { generated, failed };
}

/** Used only by the icon-serving route — never by anything rendering a list. */
export function getTagIcon(repo: JournalRepository, name: string): JournalTaxonomyIcon | undefined {
  return repo.getTagIcon(name);
}

/** The most-used tags across all entries, highest count first, up to `limit`. */
export function listTopTags(repo: JournalRepository, limit = 10): JournalTaxonomyCount[] {
  if (!Number.isInteger(limit) || limit <= 0) {
    throw new Error(`listTopTags: limit must be a positive integer, got ${limit}.`);
  }
  return repo.listTopTags(limit);
}

/** The most-used categories across all entries, highest count first, up to `limit`. */
export function listTopCategories(repo: JournalRepository, limit = 10): JournalTaxonomyCount[] {
  if (!Number.isInteger(limit) || limit <= 0) {
    throw new Error(`listTopCategories: limit must be a positive integer, got ${limit}.`);
  }
  return repo.listTopCategories(limit);
}

/** Entry counts by year and month, newest year first, months DESC within each year. */
export function countEntriesByYearAndMonth(repo: JournalRepository): JournalYearCount[] {
  return repo.countEntriesByYearAndMonth();
}
