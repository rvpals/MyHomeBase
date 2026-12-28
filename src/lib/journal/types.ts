// Domain models for the MyJournal module. These are the shapes the rest of the
// app sees — the repository maps the flat jrn_ table rows into these and back.

// The seven theme faces. Imported rather than re-declared so the Content
// field's font preference cannot drift from the set the app actually loads.
import type { FontKey } from "@/lib/settings/themes";
import type { TintColor } from "@/lib/shared/tint";

// Weather is stored as four flattened columns on jrn_entries but modeled here as
// a single optional object: an entry either has weather or it doesn't.
export interface Weather {
  temp: number;
  unit: string;
  description: string;
  code: number;
}

export interface EntryLocation {
  id: number;
  entryId: number;
  latitude: number;
  longitude: number;
  locationName: string;
  /**
   * The full street address for this pin, or undefined when none was captured.
   *
   * The entry's own copy, written when the pin was added — not a live read of
   * `jrn_locations.address`. A library row corrected later does not change what
   * an entry says. See migration 0139.
   */
  streetAddress?: string;
  /**
   * The `sys_locations` row this pin was copied from, when it came from the
   * saved-location library. Undefined for a pin dropped on the map, imported
   * from a CSV or an .ics, or written before migration 0151.
   *
   * A pointer *beside* the copy above, never instead of it: the fields stay the
   * entry's own record of the day, and this answers the different question of
   * which entries happened at one saved place.
   *
   * **May point at a row that no longer exists.** There is no foreign key (see
   * migration 0151), so a reader must treat "not found" as ordinary rather than
   * as corruption — the entry itself is unaffected either way.
   */
  savedLocationId?: number;
  sortOrder: number;
}

// An entry is an aggregate: it carries its own categories, tags, and locations
// rather than exposing them as separate top-level lists. Images and icons are
// deferred until the view is built.
export interface JournalEntry {
  id: number;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM (may be empty)
  title: string;
  content: string;
  placeName: string;
  weather?: Weather;
  isPinned: boolean;
  /**
   * Guards *editing* only. It has never encrypted anything — see `isEncrypted`
   * for that. The two are independent: an entry can be locked, encrypted, both,
   * or neither.
   */
  isLocked: boolean;
  /**
   * Whether `title` and `content` live in the encrypted columns instead of the
   * plaintext ones (migration 0131).
   *
   * When true, `title` and `content` read as `""` and the real text is in
   * `titleEncrypted` / `contentEncrypted`, openable only with the entry's own
   * password. Everything else on the entry — date, place, weather, categories,
   * tags, locations, images — stays plaintext so the lists, calendar and filters
   * keep working.
   */
  isEncrypted: boolean;
  /**
   * `v1:salt:iv:tag:ciphertext` for the title, or `""` when not encrypted.
   * Separate blob from the content, with its own salt and IV.
   */
  titleEncrypted: string;
  /** `v1:salt:iv:tag:ciphertext` for the content, or `""` when not encrypted. */
  contentEncrypted: string;
  /**
   * A reminder shown beside the unlock prompt. **Stored in the clear** — it has
   * to be readable before anything can be decrypted, which is exactly why it
   * must never contain the password itself. `""` = no hint.
   */
  passwordHint: string;
  categories: string[]; // category names, referencing JournalCategory.name
  tags: string[]; // tag names, referencing JournalTag.name
  locations: EntryLocation[];
  /**
   * Where this entry came from: `""` written by hand, `"ics"` imported from an
   * iCalendar export, `"csv"` from the CSV importer. See migration 0088.
   */
  source: string;
  /**
   * The source's own id for this entry -- for `"ics"`, the VEVENT's UID. `""`
   * when the entry has no external identity. This is what makes re-importing
   * the same calendar export a no-op.
   */
  externalId: string;
  /**
   * The DESCRIPTION (plus any note prefix) the calendar importer last wrote into
   * `content`, verbatim — migration 0089.
   *
   * Lets a re-import tell the reader's own writing from the text it put there
   * itself: whatever of `content` is not this is theirs, and only this part is
   * replaced. `""` for a hand-written entry, and for anything imported before
   * 0089 — read as "all of the content is the reader's".
   */
  externalContent: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * The fields a **clone** carries over from an existing entry.
 *
 * Cloning answers "another one of these, on a different day": the reader has an
 * entry for a recurring event — a swimming practice, a weekly class — and wants
 * the next one without re-picking the same categories, tags and place.
 *
 * So this is deliberately the entry's *shape* and not its *substance*:
 *
 * - **Carried**: title, place name, categories, tags, locations — the fields
 *   that say what kind of event this is and where it happens.
 * - **Dropped**: date and time (the whole point is a new one), content (the
 *   writing is what differs between two instances of the same event), weather
 *   (tied to the original day, so copying it would assert something false about
 *   the new one), pinned/locked/encrypted state, and every identity field
 *   (`id`, `source`, `externalId`) — a clone is a new, independent entry, not a
 *   second reference to the original.
 *
 * Nothing links a clone back to what it was cloned from. The copy is complete
 * at the moment it is made, so editing or deleting the original never reaches
 * the clone — the same rule a prefill template follows.
 */
export interface JournalEntryCloneSeed {
  /** The entry this was taken from, for the New Entry screen's heading only. */
  sourceEntryId: number;
  title: string;
  placeName: string;
  categories: string[];
  tags: string[];
  /**
   * The source's pins, stripped of their row identity (`id`, `entryId`,
   * `sortOrder`) — those belong to the original's rows, and the clone's pins are
   * written fresh when it is saved.
   *
   * `savedLocationId` is kept when the original pin came from the saved-place
   * library, so the clone still answers "which entries happened here". That is
   * a pointer to a *place*, not to the source entry, so it carries no link back.
   */
  locations: JournalEntryCloneLocation[];
}

/** One pin on a clone seed: the entry's own copy of a place, with no row identity. */
export interface JournalEntryCloneLocation {
  latitude: number;
  longitude: number;
  locationName: string;
  streetAddress?: string;
  savedLocationId?: number;
}

export interface JournalCategory {
  name: string;
  description: string;
  /**
   * Mime type of the category's icon, or undefined when none is set. The bytes
   * themselves are fetched separately (see JournalTaxonomyIcon) so they never
   * travel with a category list.
   */
  iconMimeType?: string;
  /**
   * A key from the shared tint palette (`@/lib/shared/tint`), or absent for "no
   * colour". Drives the dot before the category's entries on the Calendar
   * screen. Migration 0172. Optional so code that builds a category by hand
   * needn't mention it.
   */
  color?: TintColor;
  createdAt: string;
  updatedAt: string;
}

export interface JournalTag {
  name: string;
  description: string;
  /** Same deal as JournalCategory.iconMimeType, for a tag's icon. */
  iconMimeType?: string;
  createdAt: string;
  updatedAt: string;
}

/** Raw icon bytes for one category or tag, read only by the icon-serving routes. */
export interface JournalTaxonomyIcon {
  data: Buffer;
  mimeType: string;
}

// --- Saved entry filters -----------------------------------------------------
//
// A filter is one level of AND/OR groups, each holding conditions joined by its
// own AND/OR — enough for "(A or B) and C" without becoming an arbitrary tree.
// Stored as JSON in jrn_saved_filters.filter_json; see migration 0043 for why.

/** The entry fields a condition can test. GPS/location is anticipated, not built. */
export type JournalFilterField =
  | "date"
  | "time"
  | "title"
  | "content"
  | "placeName"
  | "category"
  | "tag"
  // The people linked to the entry (jrn_entry_persons, migration 0189). Values are
  // person ids written as strings; a value that isn't all digits is matched
  // against the display name instead — see compilePersonCondition in filters.ts.
  | "person"
  | "isPinned"
  | "isLocked"
  // Whether the entry is sealed, not what it says: `is_encrypted` is its own
  // column, independent of `isLocked`. Filtering on it exposes which entries are
  // encrypted, never their contents — the ciphertext columns aren't filterable.
  | "isEncrypted";

export type JournalFilterOperator =
  | "contains"
  | "notContains"
  | "equals"
  | "before"
  | "after"
  | "between"
  | "hasAny"
  | "hasNone"
  | "is"
  | "isEmpty"
  | "isNotEmpty";

export type JournalFilterJoin = "AND" | "OR";

/**
 * One test against one field. Which of `value` / `valueTo` / `values` is used
 * depends on the operator: `between` takes both bounds, the taxonomy operators
 * take `values`, `isEmpty`/`isNotEmpty` take none, everything else takes `value`.
 *
 * A single flat shape rather than a discriminated union per operator, because the
 * builder UI swaps operators on a half-filled row and a union would force it to
 * discard whatever the user had already typed.
 */
export interface JournalFilterCondition {
  field: JournalFilterField;
  operator: JournalFilterOperator;
  /** Single value, or the lower bound of a `between`. Booleans use "true"/"false". */
  value?: string;
  /** Upper bound of a `between`. */
  valueTo?: string;
  /** Category/tag names, for `hasAny` / `hasNone`. */
  values?: string[];
}

export interface JournalFilterGroup {
  /** How this group's own conditions combine. */
  join: JournalFilterJoin;
  conditions: JournalFilterCondition[];
}

/**
 * The fields a filter can order by.
 *
 * Deliberately *not* `JournalFilterField`. Those two sets look alike and are not:
 * `category`/`tag` are multi-valued, so an entry carrying three tags has no single
 * sort key, and ordering by `content` is meaningless. `createdAt`/`updatedAt` run
 * the other way — worth sorting on, nothing anyone filters by. Keeping them apart
 * is what stops "sort by tag" typechecking into a query that can't mean anything.
 */
export type JournalSortField =
  | "date"
  | "time"
  | "title"
  | "placeName"
  | "isPinned"
  | "createdAt"
  | "updatedAt";

export const JOURNAL_SORT_FIELDS: readonly JournalSortField[] = [
  "date",
  "time",
  "title",
  "placeName",
  "isPinned",
  "createdAt",
  "updatedAt",
];

export type JournalSortDirection = "asc" | "desc";

/** One level of ordering. A filter holds a list; earlier terms win. */
export interface JournalSortTerm {
  field: JournalSortField;
  direction: JournalSortDirection;
}

export interface JournalFilter {
  /** How the groups combine with each other. */
  join: JournalFilterJoin;
  groups: JournalFilterGroup[];
  /**
   * Ordering, most significant first. Empty means the default
   * (newest entry_date, then entry_time, then id) — which is what every filter
   * saved before sorting existed reads back as, so their results don't move.
   */
  sort?: JournalSortTerm[];
}

/** A named filter as stored. */
export interface SavedJournalFilter {
  id: number;
  name: string;
  /**
   * Free-text label the Filtering card groups by, e.g. "CAR". `''` means
   * uncategorised, which every filter saved before migration 0152 is. There is
   * no catalog table behind this — see that migration's log for why.
   */
  category: string;
  /** The reader's own words about what the filter is for. `''` means none. */
  description: string;
  filter: JournalFilter;
  createdAt: string;
  updatedAt: string;
}

/**
 * A tag or category paired with how many entries carry it — the shape behind
 * the "Top Tags" / "Top Categories" lists on the journal home screen.
 */
export interface JournalTaxonomyCount {
  name: string;
  entryCount: number;
}

/**
 * A month paired with how many entries fall in it, grouped by year.
 */
export interface JournalMonthCount {
  month: number; // 1-12
  entryCount: number;
}

/**
 * A year with its entry count and a breakdown by month, for the "Count by years"
 * section on the journal home screen.
 */
export interface JournalYearCount {
  year: number;
  entryCount: number;
  months: JournalMonthCount[];
}

// Just enough of an entry to link to it (used for previous/next navigation).
export interface JournalEntryRef {
  id: number;
  date: string;
  title: string;
}

/**
 * The entries adjacent to one entry in the journal's standard order
 * (entry_date, entry_time, id). `previous` is the **older** neighbour and `next`
 * the **newer** one; either is absent at the ends of the journal.
 */
export interface JournalEntryNeighbors {
  previous?: JournalEntryRef;
  next?: JournalEntryRef;
}

// An entry from a previous year that shares today's month and day, paired with
// how long ago it was. Because the month/day match exactly, yearsAgo is a whole
// number of years — no partial-year rounding is involved.
export interface TodayInHistoryEntry {
  entry: JournalEntry;
  yearsAgo: number;
}

export type JournalTemperatureUnit = "celsius" | "fahrenheit";

/**
 * How large the Content field's cursive (Handwriting mode) text is drawn.
 *
 * The value is the **Tailwind size suffix**, not a pixel count. Tailwind compiles
 * its classes ahead of time, so an arbitrary number can't become a class at the
 * call site — `text-[${n}px]` produces no CSS at all. Storing the suffix keeps
 * every representable value a class that provably exists.
 *
 * The set starts at `xl` (20px) because that is the floor `design.md` sets for
 * `font-script`; there is deliberately no smaller member, so the floor is a
 * property of the type rather than a check someone has to remember.
 */
export type JournalHandwritingSize = "xl" | "2xl" | "3xl" | "4xl";

/**
 * How large the Content field's text is drawn with Handwriting **off**.
 *
 * The Tailwind size suffix, for the reason `JournalHandwritingSize` gives: an
 * arbitrary pixel count can't become a class at the call site, so storing the
 * suffix keeps every representable value a class that provably exists.
 *
 * A different set from the handwriting sizes, and deliberately overlapping only
 * at `xl`. This is ordinary body text in a form, so it starts at `sm` — the
 * size every other field on the entry form uses, and what this field was before
 * it was configurable — where the cursive set starts at the 20px script floor.
 */
export type JournalContentSize = "sm" | "base" | "lg" | "xl" | "2xl";

export interface JournalDefaultLocation {
  latitude: number;
  longitude: number;
  name: string;
}

// User preferences for the journal module, persisted as module settings rows.
export interface JournalPreferences {
  defaultLocation: JournalDefaultLocation | null;
  temperatureUnit: JournalTemperatureUnit;
  /**
   * Absolute path to the photo archive the entry viewer looks in for pictures taken on
   * an entry's date. `""` means not configured, and the photo card says so.
   *
   * A setting rather than an env var because the two environments need different values
   * (a UNC path from Windows in dev, `/volume1/...` on the NAS) and an env var can only
   * be changed by editing a file on the box and restarting the app — which is exactly
   * how this went wrong the first time. Stored per-install in sys_module_settings, so
   * each environment holds its own and neither needs a redeploy to fix a typo.
   */
  photoRoot: string;
  /**
   * Size of the Content field's text in Handwriting (cursive) mode. Does not
   * affect the field with Handwriting off — that stays the standard form-field
   * size so it matches Title and Place name.
   *
   * Per-module like every other preference here, so on a shared install it is
   * one setting for everyone rather than per-reader.
   */
  handwritingSize: JournalHandwritingSize;
  /**
   * The face the Content field uses with Handwriting **off**, or `null` to
   * follow the theme's own body font.
   *
   * One of the seven theme faces (`FONT_KEYS`), not the six script faces: this
   * is the field in its ordinary state, and design.md keeps script off anything
   * read at length. All seven are already loaded on every page, so this points
   * at a `--font-*` variable that exists rather than adding one.
   *
   * Null rather than a stored default because the alternative can never be
   * cleared: a new install would be pinned to whichever face shipped as the
   * default, and a theme switch would stop moving this field with it.
   */
  contentFont: FontKey | null;
  /**
   * Size of the Content field's text with Handwriting **off**. Does not affect
   * cursive mode, which has `handwritingSize`.
   *
   * Unlike the handwriting size this is **not** null-able: every value in the
   * set is a legal size and `sm` is what the field already used, so there is no
   * "unset" state to distinguish.
   */
  contentFontSize: JournalContentSize;
  /**
   * When true, the Calendar Import section pauses before writing anything and
   * shows what the journal already holds on each date it is about to import
   * into, so a date that already has an entry can be dropped from the run.
   *
   * Defaults to **false**: the import ran straight through before this existed,
   * and a preference that changes what a button does should be asked for rather
   * than arrive switched on.
   */
  reviewBeforeCalendarImport: boolean;
  /**
   * When true, a bulk action on ticked entries (Bulk Edit, Overwrite, Lock,
   * Unlock, Encrypt, Merge, Delete, Restore, Purge) leaves the ticks in place
   * after it succeeds instead of clearing them, so a second action can run on
   * the same rows. Rows the action removed from the list drop out of the
   * selection regardless — the grid prunes ticks for rows it no longer holds.
   *
   * Defaults to **false**: clearing was the behaviour before this existed.
   * Calendar Import and the Taxonomy screen ignore it (see journal-section.tsx).
   */
  keepSelectionAfterBulkAction: boolean;
  /**
   * "Keep draft for new entry". When true, the New Entry form keeps its unsaved
   * work as a draft (in the browser and on the server, migration 0219), fills
   * itself back in, and entering a Journal screen with a draft waiting asks
   * whether to continue it. When false, none of that happens; drafts already
   * stored are left alone and come back if it is turned on again.
   *
   * Defaults to **true**: drafts were always kept before this existed.
   */
  keepNewEntryDraft: boolean;
  /**
   * When true, the Topics section searches entry **bodies** as well as tags,
   * categories and titles.
   *
   * Defaults to **false**. Tag and category matches are deliberate — the
   * reader put them there — while a word appearing somewhere in a 400-word
   * body is often incidental, and a topic graph full of incidental matches is
   * a hairball nobody can read. Off by default means the precise answer comes
   * first and the wider net is a choice.
   *
   * The Topics screen always reports how many entries this setting is hiding,
   * so switching it on is an informed decision rather than a guess.
   */
  topicMatchBody: boolean;
  /**
   * Days of silence before the Topics timeline starts a new episode.
   *
   * Twelve entries tagged `HSA` across three years are not one topic — they
   * are three or four separate dealings with the same subject. This is the gap
   * that separates them. Clamped to 1..365 on read; see
   * `clampEpisodeGapDays`.
   */
  topicEpisodeGapDays: number;
  /**
   * The app-texture-library picture drawn behind the entry form's Content
   * field, or `null` for the hand-drawn `.paper-texture` sheet the field used
   * before this was configurable.
   *
   * A **pointer** into `sys_dashboard_textures` (migration 0113), never bytes —
   * the same trade `nav-texture` and the personal toolbars made, and the reason
   * this feature ships without a migration. The pointer resolves through that
   * library's own serving route, which is already session-gated and already
   * cache-busted.
   *
   * There is no foreign key (the schema has none anywhere), so deleting a
   * library picture leaves this pointer stale rather than cascading into the
   * journal. The resolver treats a stale pointer as "no texture" — see
   * `resolveJournalContentTexture`.
   */
  contentTextureId: number | null;
  /**
   * 0..1 — how strongly the Content background picture is drawn.
   *
   * The journal's **own** value, not the library row's, the same split
   * `nav_texture_opacity` and a personal toolbar's opacity make: a library
   * picture's opacity was tuned for whatever surface it last sat on, and the
   * Content field is a surface you write on, so it gets its own knob.
   *
   * Always a number rather than `number | null`, because unlike the pointer
   * and the colour there is no meaningful "unset" — a texture always draws at
   * some strength, and the default is a legal value rather than a fallback
   * standing in for an absent one.
   */
  contentTextureOpacity: number;
  /**
   * `#RRGGBB` for the Content field's text, or `null` to keep the theme's
   * `--ink`.
   *
   * Null rather than a stored `"#000000"` default, because design.md's rule is
   * that colors are theme tokens and not literal values: unset has to mean
   * "whatever this theme's ink is", or every dark theme would render the
   * Content field as black text on a dark sheet until somebody noticed. A
   * reader who wants literal black can still pick it.
   */
  contentTextColor: string | null;
  /**
   * Words the reader dismissed from the home screen's "most frequently used
   * words" ranking, via the (x) on each row.
   *
   * **Layered on top of** the built-in stopword list in `word-stats.ts`, not a
   * replacement for it: the built-ins are a property of English and stay the
   * floor, while this is one journal's own vocabulary. So the list only ever
   * holds what the reader actually dismissed, which is what keeps the manage
   * block in Preferences short enough to read.
   *
   * Stored normalized (lowercased, trimmed) because that is the form the
   * tokenizer compares against — see `normalizeExcludedWord`.
   */
  excludedWords: string[];
  /**
   * How many words the home screen's Top Words card ranks.
   *
   * 1..100, ten by default — what the card showed when its title was the fixed
   * "Top 10 Words". A number rather than `number | null` for the reason
   * `contentTextureOpacity` is: there is no meaningful "unset" state, since the
   * list always shows *some* number of rows and the default is itself a legal
   * value rather than a fallback standing in for an absent one.
   *
   * The ceiling is a readability limit, not a performance one: `topWords`
   * already tokenizes every entry's text whatever the limit, so raising it only
   * changes the final slice. A hundred rows is already far past the point the
   * card stops being a summary.
   *
   * Independent of {@link excludedWords} even though both govern the same card —
   * excluding a word changes *which* words rank, this changes how many of them
   * are shown.
   */
  topWordLimit: number;
  /**
   * How many words an entry's body must **exceed** to count as substantial —
   * the rule behind both the Entries browser's Substantial Entries tab and the
   * home screen's Random Journal card. Whole, 1..1000; ten when never set.
   */
  substantialMinWords: number;
}

// --- Prefill templates -------------------------------------------------------
//
// A named set of field values a new entry can be started from. Stored as JSON in
// jrn_prefill_templates.fields_json; see migration 0062 for why that isn't a
// child table, and why `mode` exists.

/** The entry fields a template can prefill. Deliberately narrower than the entry:
 *  locations and weather are excluded because the form already resolves both live
 *  from GPS, and a stored copy would be staler than one button press. */
export type JournalPrefillField =
  | "date"
  | "time"
  | "title"
  | "content"
  | "placeName"
  | "categories"
  | "tags";

/**
 * How a field's value is produced when the template is applied.
 *
 * `literal` uses `value` as typed. `now` resolves to the current date or time at
 * apply-time and is legal **only** on `date` and `time` — a stored literal date
 * would pin every new entry to a fixed day in the past.
 */
export type JournalPrefillMode = "literal" | "now";

/** One field of a template. `value` is "" whenever `mode` is `now`. */
export interface JournalPrefillFieldValue {
  field: JournalPrefillField;
  mode: JournalPrefillMode;
  value: string;
}

/** A named template as stored. */
export interface JournalPrefillTemplate {
  id: number;
  name: string;
  description: string;
  /** Disabled templates stay on the Templates screen but leave the entry form's
   *  dropdown. See 0062. */
  isEnabled: boolean;
  fields: JournalPrefillFieldValue[];
  /**
   * Presence, not bytes (migration 0176). The icon itself is read only by
   * `/api/journal/prefill-templates/<id>/icon`; everything rendering a list uses
   * this to choose between the artwork and an indent.
   */
  iconMimeType?: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * The subset of the New Entry form a template can fill. Plain strings throughout,
 * matching what the form's inputs hold — categories and tags are the delimited
 * text the form collects (comma / whitespace), not arrays, so applying a template
 * is a straight string set with no parsing in the view.
 */
export type JournalPrefillFormValues = Record<JournalPrefillField, string>;

// --- Taxonomy combos ---------------------------------------------------------
//
// A named pairing of categories and tags, applied to an entry's two taxonomy
// fields in one click. Stored as two JSON arrays in jrn_taxonomy_combos; see
// migration 0177 for why that isn't a pair of child tables, and why this is not
// just a prefill template with two fields.

/** A named combo as stored. */
export interface JournalTaxonomyCombo {
  id: number;
  name: string;
  description: string;
  /**
   * Category names, in the order the chips were added — which is the order they
   * are written back onto the entry. An empty array is a real value, not
   * "unset": applying such a combo clears the entry's categories.
   */
  categories: string[];
  /** Tag names, same contract as `categories`. */
  tags: string[];
  /**
   * The combo's group (migration 0197), joined at read, or `null` for Ungrouped.
   * Carried on the combo — rather than as a second list every entry editor would
   * need threading through — so the picker can build its group step from the
   * combos alone. A group holding no combo has nothing to offer there anyway.
   */
  group: JournalTaxonomyComboGroupRef | null;
  createdAt: string;
  updatedAt: string;
}

/** What a combo knows about its group: enough to show the group's tile. */
export interface JournalTaxonomyComboGroupRef {
  id: number;
  name: string;
  /** Presence only, as on `JournalPrefillTemplate.iconMimeType`; bytes come from a route. */
  iconMimeType?: string;
  /** The group's own `updated_at` — the icon URL's cache key. */
  updatedAt: string;
}

/** A combo group as stored (migration 0197). */
export interface JournalTaxonomyComboGroup extends JournalTaxonomyComboGroupRef {
  description: string;
  createdAt: string;
}

/**
 * One group's slice of the combos, as the picker and the Meta Data tab show it.
 * `group` is `null` for the Ungrouped bucket.
 */
export interface JournalTaxonomyComboSection {
  group: JournalTaxonomyComboGroupRef | null;
  combos: JournalTaxonomyCombo[];
}

/**
 * What applying a combo produces: the two lists an entry form should now hold.
 *
 * Arrays, not the delimited strings `JournalPrefillFormValues` uses, because both
 * editors hold their taxonomy as `string[]` for `TokenPicker` — a combo is picked
 * straight into those fields with no splitting on the way.
 */
export interface JournalTaxonomySelection {
  categories: string[];
  tags: string[];
}

/**
 * An entry sitting in the recycle bin (migration 0079).
 *
 * Extends the entry shape rather than replacing it so the registered
 * `JournalViewer` can render a recycled entry unchanged — the Recycled Entries
 * card opens the same viewer the calendar does. `id` is therefore the *original*
 * entry id, the one the viewer and its links expect.
 *
 * The bin's own row id is `recycledId`, which is what every recycle-bin
 * operation (restore, purge) is keyed on. Keeping the two apart matters: the
 * same original entry can be recycled, restored and recycled again, so
 * `recycledId` is unique here and `id` is not.
 */
export interface RecycledJournalEntry extends JournalEntry {
  /** `jrn_recycled_entries.id` — the handle for restore and purge. */
  recycledId: number;
  /** When it went into the bin. Orders the list, newest first. */
  deletedAt: string;
}

// --- Calendar (.ics) import --------------------------------------------------
//
// The shapes behind the Calendar Import section: a parsed calendar event, the
// filter that narrows a file's events down, the field presets applied to every
// imported one, and the plan shown before anything is written.
//
// Recurrence is reported, never expanded: a recurring series exports as one
// VEVENT and imports as one entry. `IcsEvent.isRecurring` exists so the UI can
// say that out loud.

/** One VEVENT, reduced to what a journal entry can be built from. */
export interface IcsEvent {
  /** The VEVENT's UID. `""` if the file omitted it — see `IcsImportPlanRow`. */
  uid: string;
  /** SUMMARY — becomes the entry's title. */
  summary: string;
  /** DESCRIPTION — becomes the entry's content. */
  description: string;
  /** LOCATION — becomes the entry's place name, unless a preset overrides it. */
  location: string;
  /** DTSTART's date, YYYY-MM-DD. */
  date: string;
  /** DTSTART's time, HH:MM. `""` for an all-day event. */
  time: string;
  isAllDay: boolean;
  /** DTEND's date, or `""` when the event had no DTEND. */
  endDate: string;
  /** DTEND's time, or `""`. */
  endTime: string;
  /** True when the VEVENT carried an RRULE, so only its first occurrence imports. */
  isRecurring: boolean;
  /** X-WR-CALNAME from the file, or `""`. Same for every event in one file. */
  calendarName: string;
}

/**
 * How the wizard's step 2 narrows a file down. Every field is optional and they
 * combine with AND — an empty filter matches every event.
 */
export interface IcsImportFilter {
  /** Inclusive lower bound on the event date, YYYY-MM-DD. `""` = unbounded. */
  fromDate?: string;
  /** Inclusive upper bound, YYYY-MM-DD. `""` = unbounded. */
  toDate?: string;
  /** Case-insensitive substring the summary must contain. `""` = no constraint. */
  summaryContains?: string;
  /** Case-insensitive substring the summary must NOT contain. */
  summaryExcludes?: string;
  /** When true, drop events with an empty SUMMARY — they'd import untitled. */
  requireSummary?: boolean;
  /** When false, drop all-day events, keeping only timed ones. Default true. */
  includeAllDay?: boolean;
}

/**
 * The fields applied to every imported entry, set once in the wizard's step 3.
 *
 * Categories and tags are *added* to every entry. `placeName` is an override:
 * when non-empty it replaces the event's LOCATION, which is the escape hatch
 * for a calendar whose location field holds a full postal address.
 */
export interface IcsImportPresets {
  categories: string[];
  tags: string[];
  /** Replaces LOCATION when non-empty. */
  placeName?: string;
  /** Prepended to the event's DESCRIPTION as the entry's content, if set. */
  notePrefix?: string;
  /**
   * On an event already imported, keep the fields the reader owns rather than
   * replacing the whole entry (migration 0089). Default **true**.
   *
   * The calendar's own fields (title, date, time, place) are overwritten either
   * way. What this protects is the reader's half of `content`, their pin and
   * lock, their weather and GPS points, and any category or tag they added by
   * hand — those merge with the presets instead of being replaced.
   *
   * `false` restores the pre-0089 behaviour: a matched event is replaced whole.
   */
  preserveLocalEdits?: boolean;
  /**
   * What to do when an event has already been imported. Default `"refresh"`,
   * which is what this importer did before the setting existed.
   *
   * Distinct from `preserveLocalEdits`, which is a question about *how* to
   * refresh — this one decides whether to refresh at all. With `"skip"` or
   * `"duplicate"` the stored entry is never updated, so `preserveLocalEdits`
   * has nothing to act on and is ignored.
   */
  duplicateAction?: IcsDuplicateAction;
}

/**
 * What to do with an event whose UID is already on an imported entry.
 *
 * Only ever consulted for a *matched* event — an event the journal has never
 * seen is created whatever this says, because there is no duplicate to have an
 * opinion about.
 *
 * - `refresh` — update that entry in place. The default, and what this importer
 *   did before the setting existed: a calendar event renamed or moved should
 *   carry its entry with it rather than leaving a stale copy behind.
 * - `skip` — leave the stored entry entirely alone. For re-running an export to
 *   pick up only what is new, without touching anything already imported.
 * - `duplicate` — write a second entry anyway. Deliberately *not* idempotent:
 *   running the same file twice under this setting yields two entries, then
 *   three. It exists because a reader who has deleted an imported entry's
 *   content and wants a clean copy back has no other route, but it is the one
 *   option that can grow the journal without bound, so the UI says so.
 */
export type IcsDuplicateAction = "refresh" | "skip" | "duplicate";

/** What an import would do with one event. */
export type IcsImportAction = "create" | "update" | "skip";

/** One event's resolution, shown in the selection table before the import runs. */
export interface IcsImportPlanRow {
  /** Index into the *filtered* event list — the selection key. */
  eventIndex: number;
  action: IcsImportAction;
  /** The entry this row would overwrite. Set only when `action` is "update". */
  entryId?: number;
  /** The event itself, for display. */
  event: IcsEvent;
  /** Why this row will be skipped. Set only when `action` is "skip". */
  blockedReason?: string;
}

export interface IcsImportPlan {
  rows: IcsImportPlanRow[];
  createCount: number;
  updateCount: number;
  skipCount: number;
}

// --- Reviewing what a calendar import would land on top of -------------------
//
// Driven by the `reviewBeforeCalendarImport` preference. The importer matches a
// calendar event on its UID, so it already knows whether *that event* was
// imported before — what it cannot know is whether the reader wrote something
// of their own on the same day. This is that second question, asked per date.

/** One existing entry, reduced to what the review dialog reads out. */
export interface IcsImportReviewEntry {
  id: number;
  /** HH:MM, or `""` for an untimed entry. */
  time: string;
  title: string;
  /**
   * The entry's content, **possibly shortened** — see `REVIEW_CONTENT_LIMIT`.
   * `isContentTruncated` says which, so the dialog can offer the rest.
   */
  content: string;
  isContentTruncated: boolean;
  /** True when this entry came from a calendar import rather than being written. */
  isFromCalendar: boolean;
  /**
   * True when the entry is locked.
   *
   * Carried so the dialog's quick-edit can disable itself rather than offering
   * an edit that `updateEntry` would refuse. The importer already skips a locked
   * entry for the same reason.
   */
  isLocked: boolean;
  /**
   * True when the entry is encrypted (migration 0131).
   *
   * Same job as `isLocked` above and for a sharper reason: the quick-edit writes
   * a title and content straight back, and this dialog has no password, so an
   * edit here could only ever write blanks over text nobody can read. The title
   * and content below are the *blanked* columns for such an entry, which is why
   * the dialog shows a placeholder instead.
   */
  isEncrypted: boolean;
}

/**
 * One incoming calendar event, reduced to what the review dialog reads out.
 *
 * The mirror of `IcsImportReviewEntry`: the dialog puts the two side by side,
 * so they carry the same fields where the two sides have the same thing to say
 * (time, title, an excerpted body) and differ only where they genuinely differ.
 */
export interface IcsImportReviewEvent {
  /** Position in the *filtered* event list — the same index the selection ticks. */
  eventIndex: number;
  /** HH:MM, or `""` for an all-day event. */
  time: string;
  isAllDay: boolean;
  /** SUMMARY. `""` when the file gave none — the dialog shows "(untitled)". */
  title: string;
  /**
   * DESCRIPTION, **possibly shortened** — same limit as the existing side's
   * `content`, so neither column can dwarf the other.
   */
  content: string;
  isContentTruncated: boolean;
  /** LOCATION, or `""`. Shown because a preset place would override it. */
  location: string;
  /**
   * True when this event's UID is already on an imported entry, so importing
   * refreshes that entry rather than adding a second one.
   *
   * This is what separates "you're about to gain an entry on a day that already
   * has one" from "this is your own earlier import coming back" — the second is
   * usually not a clash at all. Always false for an event with no UID: without
   * one there is no identity to match, so it can only create.
   */
  willRefresh: boolean;
}

/** One date the import would write into, and what the journal already holds there. */
export interface IcsImportReviewGroup {
  /** YYYY-MM-DD. */
  date: string;
  /** The existing entries on that date, oldest first. Never empty. */
  existingEntries: IcsImportReviewEntry[];
  /**
   * The selected events landing on that date, in file order. Never empty.
   *
   * The detailed other half of the comparison. `selectedEventCount` and
   * `selectedEventTitles` are the same events summarised, kept because the CLI
   * prints them and nothing is gained by making it derive them.
   */
  incomingEvents: IcsImportReviewEvent[];
  /** How many of the selected events fall on this date — what "don't import" drops. */
  selectedEventCount: number;
  /** Those events' titles, oldest first, so the dialog can say what is at stake. */
  selectedEventTitles: string[];
}

/**
 * The answer to "is there anything to review?", for one ticked selection.
 *
 * `groups` holds only the dates that already have entries — a date the journal
 * has never seen needs no decision and imports straight through, which is what
 * keeps this dialog short on a fresh calendar.
 */
export interface IcsImportReview {
  groups: IcsImportReviewGroup[];
  /** Distinct dates the selected events cover, reviewed or not. */
  totalDateCount: number;
  /** Selected events on dates with no existing entry — these just import. */
  unaffectedEventCount: number;
}

// --- Persons (migration 0189) -------------------------------------------------

/**
 * A person an entry can be about — managed on Meta Data → Person and linked to
 * entries through jrn_entry_persons.
 *
 * Carries `headshotMimeType` (presence) rather than the bytes, the same split as
 * `JournalCategory.iconMimeType`: the bytes are served by their own route, so no
 * list read drags every headshot along.
 */
export interface JournalPerson {
  id: number;
  firstName: string;
  lastName: string;
  /** Never blank — "First Last" when the writer left it empty. */
  displayName: string;
  /** YYYY-MM-DD, or "" when not known. */
  dateOfBirth: string;
  description: string;
  /** Set when a headshot is stored; undefined otherwise. */
  headshotMimeType?: string;
  /** How many live entries (recycle bin excluded) link to this person. */
  linkedEntryCount: number;
  createdAt: string;
  updatedAt: string;
}

/**
 * One row of the "Map existing tag → person" preview: an entry carrying the tag,
 * and whether it already links to the chosen person.
 */
export interface JournalPersonTagMatch {
  entryId: number;
  entryDate: string;
  entryTime: string;
  /** The display title — the placeholder for an encrypted entry, never its ciphertext. */
  title: string;
  isAlreadyLinked: boolean;
}

/** A person link as a metadata backup carries it: the entry's id and date. */
export interface JournalPersonEntryLink {
  entryId: number;
  /** Checked on restore, so a link is never re-attached to a different entry that happens to hold the id. */
  entryDate: string;
}
