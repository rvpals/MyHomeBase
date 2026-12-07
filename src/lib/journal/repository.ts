import type Database from "better-sqlite3";
import type {
  BulkEncryptOutcome,
  BulkEncryptRequest,
  BulkEntryEditOutcome,
  BulkEntryLockOutcome,
  JournalEntryMatchKey,
  JournalRepository,
} from "./ports";
import { applyLocationChange, applyNameChange } from "./bulk-edit";
import {
  entryLocationSchema,
  journalCategorySchema,
  journalEntrySchema,
  journalTagSchema,
} from "./schema";
import type { DecodedImage } from "@/lib/shared/image-upload";
import { toTintColor, type TintColor } from "@/lib/shared/tint";
import { displayTitle } from "@/lib/shared/encryption";
import { buildBodyLengthSql, type JournalBodyScope } from "./body-length";
import { buildEntriesSql, describeEntriesSql } from "./entries-sql";
import { LOG_CATEGORY_NAME } from "./journal";
import {
  parseStoredComboNames,
  parseStoredJournalFilter,
  parseStoredPrefillFields,
} from "./schema";
import type {
  BulkEntryEditData,
  EntryWriteData,
  JournalFilterWriteData,
  PrefillTemplateWriteData,
  TaxonomyComboGroupWriteData,
  TaxonomyComboWriteData,
  UpsertCategoryInput,
  UpsertTagInput,
} from "./schema";
import type {
  EntryLocation,
  JournalCategory,
  JournalEntry,
  JournalEntryNeighbors,
  JournalEntryRef,
  JournalFilter,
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

interface EntryRow {
  id: number;
  entry_date: string;
  entry_time: string;
  title: string;
  content: string;
  place_name: string;
  weather_temp: number | null;
  weather_unit: string | null;
  weather_description: string | null;
  weather_code: number | null;
  is_pinned: number;
  is_locked: number;
  // Migration 0131. Optional on the row type because the recycle-bin select and
  // a few projections below don't carry them; `mapEntry` defaults each one.
  is_encrypted?: number;
  title_encrypted?: string;
  content_encrypted?: string;
  password_hint?: string;
  source: string;
  external_id: string;
  external_content: string;
  created_at: string;
  updated_at: string;
}

interface LocationRow {
  id: number;
  entry_id: number;
  latitude: number;
  longitude: number;
  location_name: string;
  // Migration 0139. NULL for every row written before it, and for any pin
  // added without an address lookup.
  street_address?: string | null;
  // Migration 0151. NULL for every row written before it, and for any pin not
  // picked from the saved-location library.
  saved_location_id?: number | null;
  sort_order: number;
}

interface PairingRow {
  entry_id: number;
  name: string;
}

// The bin's parent row (migration 0079). Same columns as EntryRow plus the two
// the bin owns: `entry_id` (the id it had in jrn_entries) and `deleted_at`.
interface RecycledEntryRow extends EntryRow {
  entry_id: number;
  deleted_at: string;
}

// Child rows in the bin key on the bin's own id, not the original entry id.
interface RecycledPairingRow {
  recycled_entry_id: number;
  name: string;
}

interface RecycledLocationRow {
  id: number;
  recycled_entry_id: number;
  latitude: number;
  longitude: number;
  location_name: string;
  sort_order: number;
}

interface TaxonomyRow {
  name: string;
  description: string;
  icon_image_mime_type: string | null;
  created_at: string;
  updated_at: string;
}

/** A category row also carries its colour (migration 0172); a tag row doesn't. */
interface CategoryRow extends TaxonomyRow {
  color: string;
}

// Spelled out rather than SELECT *, so adding a column later can't silently
// widen every read of this table. Migration 0176 is exactly the case this guards
// against: `icon_image_mime_type` is here because callers need to know whether an
// icon exists, and `icon_image` is deliberately NOT — those bytes have one reader,
// the serving route, and listing them here would ship them into every Templates
// render and into the New Entry form's props.
const PREFILL_TEMPLATE_COLUMNS =
  "SELECT id, name, description, is_enabled, fields_json, icon_image_mime_type, created_at, updated_at";

interface PrefillTemplateRow {
  id: number;
  name: string;
  description: string;
  is_enabled: number;
  fields_json: string;
  icon_image_mime_type: string | null;
  created_at: string;
  updated_at: string;
}

// parseStoredPrefillFields is deliberately forgiving (see its doc): a row whose
// JSON can't be read comes back with no fields rather than throwing, so one bad
// template doesn't take the Templates screen down with it.
function prefillTemplateToDomain(row: PrefillTemplateRow): JournalPrefillTemplate {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    isEnabled: row.is_enabled === 1,
    fields: parseStoredPrefillFields(row.fields_json),
    // Presence, not bytes (migration 0176). `?? undefined` rather than the raw
    // null, because the domain type says "absent", and `null` would make every
    // caller choose between two falsy spellings of the same thing.
    iconMimeType: row.icon_image_mime_type ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Same reasoning as PREFILL_TEMPLATE_COLUMNS: spelled out, no SELECT *. */
// LEFT JOINs the group (migration 0197) so each combo carries its group's name and
// icon presence — never the icon bytes. Callers append `WHERE`/`ORDER BY` using the
// `c.` alias. A `group_id` naming a group that no longer exists reads as Ungrouped.
const TAXONOMY_COMBO_COLUMNS = `SELECT c.id, c.name, c.description, c.categories_json, c.tags_json,
       c.created_at, c.updated_at,
       g.id AS group_id, g.name AS group_name,
       g.icon_image_mime_type AS group_icon_mime_type, g.updated_at AS group_updated_at
  FROM jrn_taxonomy_combos c
  LEFT JOIN jrn_taxonomy_combo_groups g ON g.id = c.group_id`;

interface TaxonomyComboRow {
  id: number;
  name: string;
  description: string;
  categories_json: string;
  tags_json: string;
  created_at: string;
  updated_at: string;
  group_id: number | null;
  group_name: string | null;
  group_icon_mime_type: string | null;
  group_updated_at: string | null;
}

/** Same reasoning as PREFILL_TEMPLATE_COLUMNS: no `icon_image` in a list read. */
const TAXONOMY_COMBO_GROUP_COLUMNS =
  "SELECT id, name, description, icon_image_mime_type, created_at, updated_at";

interface TaxonomyComboGroupRow {
  id: number;
  name: string;
  description: string;
  icon_image_mime_type: string | null;
  created_at: string;
  updated_at: string;
}

function taxonomyComboGroupToDomain(row: TaxonomyComboGroupRow): JournalTaxonomyComboGroup {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    iconMimeType: row.icon_image_mime_type ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// parseStoredComboNames is deliberately forgiving (see its doc): a row whose JSON
// can't be read comes back with an empty list rather than throwing, so one bad
// combo doesn't take the Meta Data screen down with it.
function taxonomyComboToDomain(row: TaxonomyComboRow): JournalTaxonomyCombo {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    categories: parseStoredComboNames(row.categories_json),
    tags: parseStoredComboNames(row.tags_json),
    group:
      row.group_id !== null && row.group_name !== null
        ? {
            id: row.group_id,
            name: row.group_name,
            iconMimeType: row.group_icon_mime_type ?? undefined,
            updatedAt: row.group_updated_at ?? "",
          }
        : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

interface SavedFilterRow {
  id: number;
  name: string;
  category_name: string;
  description: string;
  filter_json: string;
  created_at: string;
  updated_at: string;
}

/**
 * Every saved-filter read names the same columns. One constant so the four of
 * them cannot drift — adding migration 0152's two columns to three of four
 * SELECTs would have left `saveFilter`'s read-back returning a filter whose
 * category was undefined.
 */
const SAVED_FILTER_COLUMNS =
  "id, name, category_name, description, filter_json, created_at, updated_at";

// parseStoredJournalFilter is deliberately forgiving (see its doc): a row whose
// JSON can't be read comes back as an empty filter rather than throwing, so one
// bad row can't take down the Entries screen.
function savedFilterToDomain(row: SavedFilterRow): SavedJournalFilter {
  return {
    id: row.id,
    name: row.name,
    // `?? ""` on both: the columns are NOT NULL DEFAULT '' so SQLite cannot
    // return null, but a row hand-edited in the SQL Explorer can, and the UI
    // groups on this value rather than null-checking it.
    category: row.category_name ?? "",
    description: row.description ?? "",
    filter: parseStoredJournalFilter(row.filter_json),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

// Every normal category/tag read names its columns and omits icon_image, so the
// icon bytes never ride along with a list or a page render. Only
// getCategoryIcon/setCategoryIcon (and the tag equivalents) touch that column.
const TAXONOMY_COLUMNS = "name, description, icon_image_mime_type, created_at, updated_at";
/** Categories add `color` (migration 0172). Tags have no such column. */
const CATEGORY_COLUMNS = `${TAXONOMY_COLUMNS}, color`;

function locationToDomain(row: LocationRow): EntryLocation {
  return entryLocationSchema.parse({
    id: row.id,
    entryId: row.entry_id,
    latitude: row.latitude,
    longitude: row.longitude,
    locationName: row.location_name,
    streetAddress: row.street_address ?? undefined,
    savedLocationId: row.saved_location_id ?? undefined,
    sortOrder: row.sort_order,
  });
}

function categoryToDomain(row: CategoryRow): JournalCategory {
  // An unknown stored key (a palette entry since removed) reads as no colour
  // rather than failing the parse and taking the whole category list with it.
  const color = toTintColor(row.color);
  return journalCategorySchema.parse({
    name: row.name,
    description: row.description,
    iconMimeType: row.icon_image_mime_type ?? undefined,
    color: color === "" ? undefined : color,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
}

function tagToDomain(row: TaxonomyRow): JournalTag {
  return journalTagSchema.parse({
    name: row.name,
    description: row.description,
    iconMimeType: row.icon_image_mime_type ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
}

function entryToDomain(
  row: EntryRow,
  categories: string[],
  tags: string[],
  locations: EntryLocation[],
): JournalEntry {
  // weather_temp is the anchor: an entry with weather always has a temperature,
  // so its presence tells us whether to build the weather object at all.
  const weather =
    row.weather_temp === null
      ? undefined
      : {
          temp: row.weather_temp,
          unit: row.weather_unit ?? "",
          description: row.weather_description ?? "",
          code: row.weather_code ?? 0,
        };

  return journalEntrySchema.parse({
    id: row.id,
    date: row.entry_date,
    time: row.entry_time,
    title: row.title,
    content: row.content,
    placeName: row.place_name,
    weather,
    isPinned: row.is_pinned === 1,
    isLocked: row.is_locked === 1,
    isEncrypted: row.is_encrypted === 1,
    titleEncrypted: row.title_encrypted ?? "",
    contentEncrypted: row.content_encrypted ?? "",
    passwordHint: row.password_hint ?? "",
    categories,
    tags,
    locations,
    source: row.source,
    externalId: row.external_id,
    externalContent: row.external_content,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
}

// The real repository. Every jrn_ table access lives here; swapping the database
// (or faking it in tests) leaves the use-cases untouched.
export class SqliteJournalRepository implements JournalRepository {
  constructor(private db: Database.Database) {}

  listEntries(): JournalEntry[] {
    const rows = this.db
      .prepare(
        "SELECT * FROM jrn_entries ORDER BY entry_date DESC, entry_time DESC, id DESC",
      )
      .all() as EntryRow[];

    // Every entry, so the child reads need no id filter.
    return this.hydrateEntries(rows, "all");
  }

  listRecentEntries(limit: number): JournalEntry[] {
    const rows = this.db
      .prepare(
        "SELECT * FROM jrn_entries ORDER BY entry_date DESC, entry_time DESC, id DESC LIMIT ?",
      )
      .all(limit) as EntryRow[];
    return this.hydrateEntries(rows);
  }

  listEntriesByMonthDay(monthDay: string): JournalEntry[] {
    // entry_date is stored as YYYY-MM-DD text, so the month/day is a fixed-offset
    // substring. This can't use idx_jrn_entries_entry_date (it's not a prefix
    // match), but the table is small enough that a scan is fine here.
    const rows = this.db
      .prepare(
        `SELECT * FROM jrn_entries
         WHERE substr(entry_date, 6, 5) = ?
         ORDER BY entry_date DESC, entry_time DESC, id DESC`,
      )
      .all(monthDay) as EntryRow[];

    return this.hydrateEntries(rows);
  }

  listEntriesInDateRange(startDate: string, endDate: string): JournalEntry[] {
    // A BETWEEN on entry_date itself, so idx_jrn_entries_entry_date applies —
    // the reason the calendar reads a range rather than filtering listEntries()
    // in memory. Ascending, because a calendar reads top-to-bottom through time.
    const rows = this.db
      .prepare(
        `SELECT * FROM jrn_entries
         WHERE entry_date BETWEEN ? AND ?
         ORDER BY entry_date ASC, entry_time ASC, id ASC`,
      )
      .all(startDate, endDate) as EntryRow[];

    return this.hydrateEntries(rows);
  }

  findAdjacentEntryDate(fromDate: string, direction: "prev" | "next"): string | undefined {
    // One column, one row, off idx_jrn_entries_entry_date — the index makes this
    // a seek to the neighbouring key rather than a scan, however far away the
    // next entry happens to be. DISTINCT is unnecessary: LIMIT 1 on an ordered
    // read already collapses a day that holds several entries to one date.
    const row = this.db
      .prepare(
        direction === "prev"
          ? `SELECT entry_date FROM jrn_entries
             WHERE entry_date < ?
             ORDER BY entry_date DESC
             LIMIT 1`
          : `SELECT entry_date FROM jrn_entries
             WHERE entry_date > ?
             ORDER BY entry_date ASC
             LIMIT 1`,
      )
      .get(fromDate) as { entry_date: string } | undefined;

    return row?.entry_date;
  }

  searchEntries(term: string, limit: number): JournalEntry[] {
    // LIKE is ASCII case-insensitive by default. The term is escaped so a user
    // typing "%", "_", or "\" searches for the literal character rather than a
    // wildcard — and the ESCAPE clause tells SQLite that "\" is the escape char.
    const escaped = term.replace(/[\\%_]/g, (ch) => `\\${ch}`);
    const pattern = `%${escaped}%`;
    // An encrypted entry's title and content columns are blank (migration 0131),
    // so matching them would be meaningless -- and matching a blank against a
    // '%%' search would sweep every encrypted entry into the results. Its date,
    // time, place and taxonomy are still plaintext and still searchable, so the
    // entry stays findable by everything except the words inside it.
    const rows = this.db
      .prepare(
        `SELECT e.*
         FROM jrn_entries e
         WHERE e.entry_date LIKE ? ESCAPE '\\'
            OR e.entry_time LIKE ? ESCAPE '\\'
            OR (e.is_encrypted = 0 AND e.title LIKE ? ESCAPE '\\')
            OR (e.is_encrypted = 0 AND e.content LIKE ? ESCAPE '\\')
            OR e.place_name LIKE ? ESCAPE '\\'
            OR EXISTS (SELECT 1 FROM jrn_entry_categories c
                       WHERE c.entry_id = e.id AND c.category_name LIKE ? ESCAPE '\\')
            OR EXISTS (SELECT 1 FROM jrn_entry_tags t
                       WHERE t.entry_id = e.id AND t.tag_name LIKE ? ESCAPE '\\')
         ORDER BY e.entry_date DESC, e.entry_time DESC, e.id DESC
         LIMIT ?`,
      )
      .all(pattern, pattern, pattern, pattern, pattern, pattern, pattern, limit) as EntryRow[];

    return this.hydrateEntries(rows);
  }

  countEntriesBySavedLocation(): Map<number, number> {
    // COUNT(DISTINCT entry_id), not COUNT(*): an entry carrying two pins at the
    // same saved place is one entry that happened there, not two.
    //
    // The NOT NULL is what lets this ride idx_jrn_entry_locations_saved_location_id
    // rather than scanning every pin ever written -- and every pin predating
    // migration 0151, plus every map-dropped and imported one, is NULL.
    const rows = this.db
      .prepare(
        `SELECT saved_location_id AS id, COUNT(DISTINCT entry_id) AS total
         FROM jrn_entry_locations
         WHERE saved_location_id IS NOT NULL
         GROUP BY saved_location_id`,
      )
      .all() as { id: number; total: number }[];

    return new Map(rows.map((row) => [row.id, row.total]));
  }

  listEntriesBySavedLocation(savedLocationId: number): JournalEntry[] {
    // EXISTS rather than a JOIN: an entry with two pins at this place must come
    // back once, and a join would duplicate the row before hydration ever saw it.
    const rows = this.db
      .prepare(
        `SELECT e.*
         FROM jrn_entries e
         WHERE EXISTS (
           SELECT 1 FROM jrn_entry_locations l
           WHERE l.entry_id = e.id AND l.saved_location_id = ?
         )
         ORDER BY e.entry_date DESC, e.entry_time DESC, e.id DESC`,
      )
      .all(savedLocationId) as EntryRow[];

    return this.hydrateEntries(rows);
  }

  findEntries(
    filter: JournalFilter,
    limit: number,
    bodyScope: JournalBodyScope = "all",
    minWords?: number,
  ): JournalEntry[] {
    // Assembled by buildEntriesSql rather than inline, so the statement the
    // "Show SQL" dialog displays is literally the one that ran. See
    // entries-sql.ts.
    const { sql, params } = buildEntriesSql(filter, limit, bodyScope, minWords);
    // Named params throughout: buildFilterSql generates its own keys, and
    // `__limit` and the body-length threshold are prefixed so they can't
    // collide with one of them.
    const rows = this.db.prepare(sql).all(params) as EntryRow[];

    return this.hydrateEntries(rows);
  }

  findEntriesSql(
    filter: JournalFilter,
    limit: number,
    bodyScope: JournalBodyScope = "all",
    minWords?: number,
  ): string {
    // Display only — the parameters are inlined here, never prepared. findEntries
    // above runs the same statement with them bound.
    return describeEntriesSql(filter, limit, bodyScope, minWords);
  }

  pickRandomSubstantialEntry(minWords: number, excludeId?: number): JournalEntry | undefined {
    // The same length term the Substantial Entries tab ANDs in (body-length.ts),
    // so the card can only ever show an entry that tab would list. Log entries
    // are dropped with the loose TRIM/LOWER match `countLogEntries` uses, for the
    // reason `listTodayInHistory` drops them: routine imported events would crowd
    // out the written memories the card exists to resurface.
    //
    // ORDER BY RANDOM() scans every matching row, which Daily Quote also accepts:
    // one indexed-table scan per home-screen landing on a household-sized journal.
    const body = buildBodyLengthSql("substantial", minWords)!;
    const row = this.db
      .prepare(
        `SELECT e.* FROM jrn_entries e
         WHERE ${body.sql}
           AND NOT EXISTS (
             SELECT 1 FROM jrn_entry_categories c
             WHERE c.entry_id = e.id AND LOWER(TRIM(c.category_name)) = LOWER(@__logCategory)
           )
           AND e.id <> @__excludeId
         ORDER BY RANDOM()
         LIMIT 1`,
      )
      // 0 when nothing is excluded: ids are AUTOINCREMENT rowids from 1, so it
      // matches no row and the statement stays one fixed string.
      .get({ ...body.params, __logCategory: LOG_CATEGORY_NAME, __excludeId: excludeId ?? 0 }) as
      | EntryRow
      | undefined;

    return row ? this.hydrateEntries([row])[0] : undefined;
  }

  listFilters(): SavedJournalFilter[] {
    // Ordered by category then name, so the grouped mode's options come out in
    // the order it renders them and the flat mode still sees each category's
    // filters alphabetically within it. The flat dropdown re-sorts by name in
    // the view, which is cheap for a list this size.
    const rows = this.db
      .prepare(
        `SELECT ${SAVED_FILTER_COLUMNS} FROM jrn_saved_filters
         ORDER BY category_name COLLATE NOCASE ASC, name ASC`,
      )
      .all() as SavedFilterRow[];
    return rows.map(savedFilterToDomain);
  }

  listFilterCategories(): string[] {
    // Distinct non-blank categories, case-insensitively, keeping the spelling of
    // whichever row sorts first. MIN(name) is not what we want here — GROUP BY on
    // the NOCASE collation collapses "CAR"/"Car" to one group, and MIN picks a
    // stable representative rather than an arbitrary one.
    const rows = this.db
      .prepare(
        `SELECT MIN(category_name) AS name FROM jrn_saved_filters
         WHERE category_name <> ''
         GROUP BY category_name COLLATE NOCASE
         ORDER BY name COLLATE NOCASE ASC`,
      )
      .all() as { name: string }[];
    return rows.map((row) => row.name);
  }

  getFilterById(id: number): SavedJournalFilter | undefined {
    const row = this.db
      .prepare(`SELECT ${SAVED_FILTER_COLUMNS} FROM jrn_saved_filters WHERE id = ?`)
      .get(id) as SavedFilterRow | undefined;
    return row ? savedFilterToDomain(row) : undefined;
  }

  saveFilter(input: JournalFilterWriteData): SavedJournalFilter {
    // Upsert by name — UNIQUE (name) makes this one statement instead of a
    // create/update pair. See migration 0043. The category and description are
    // part of what a re-save replaces: editing a filter and clearing its category
    // has to actually clear it, so these are assigned unconditionally rather
    // than being coalesced with what is already stored.
    this.db
      .prepare(
        `INSERT INTO jrn_saved_filters (name, category_name, description, filter_json)
         VALUES (@name, @category, @description, @filterJson)
         ON CONFLICT(name) DO UPDATE SET
           category_name = excluded.category_name,
           description   = excluded.description,
           filter_json   = excluded.filter_json`,
      )
      .run({
        name: input.name,
        category: input.category,
        description: input.description,
        filterJson: JSON.stringify(input.filter),
      });

    const saved = this.db
      .prepare(`SELECT ${SAVED_FILTER_COLUMNS} FROM jrn_saved_filters WHERE name = ?`)
      .get(input.name) as SavedFilterRow | undefined;
    if (!saved) throw new Error(`Failed to read back saved filter "${input.name}".`);
    return savedFilterToDomain(saved);
  }

  deleteFilter(id: number): void {
    this.db.prepare("DELETE FROM jrn_saved_filters WHERE id = ?").run(id);
  }

  getEntryById(id: number): JournalEntry | undefined {
    const row = this.db.prepare("SELECT * FROM jrn_entries WHERE id = ?").get(id) as
      | EntryRow
      | undefined;
    if (!row) return undefined;
    return entryToDomain(
      row,
      this.categoryNamesFor(id),
      this.tagNamesFor(id),
      this.locationsFor(id),
    );
  }

  getEntryNeighbors(entryId: number): JournalEntryNeighbors {
    const anchor = this.db
      .prepare("SELECT id, entry_date, entry_time FROM jrn_entries WHERE id = ?")
      .get(entryId) as Pick<EntryRow, "id" | "entry_date" | "entry_time"> | undefined;
    if (!anchor) return {};

    // SQLite row-value comparison ((a,b,c) < (?,?,?)) gives the exact tuple
    // ordering the list uses, without spelling out the nested OR chain.
    const older = this.db
      .prepare(
        `SELECT id, entry_date, title, is_encrypted FROM jrn_entries
         WHERE (entry_date, entry_time, id) < (?, ?, ?)
         ORDER BY entry_date DESC, entry_time DESC, id DESC
         LIMIT 1`,
      )
      .get(anchor.entry_date, anchor.entry_time, anchor.id) as
      | { id: number; entry_date: string; title: string; is_encrypted: number }
      | undefined;

    const newer = this.db
      .prepare(
        `SELECT id, entry_date, title, is_encrypted FROM jrn_entries
         WHERE (entry_date, entry_time, id) > (?, ?, ?)
         ORDER BY entry_date ASC, entry_time ASC, id ASC
         LIMIT 1`,
      )
      .get(anchor.entry_date, anchor.entry_time, anchor.id) as
      | { id: number; entry_date: string; title: string; is_encrypted: number }
      | undefined;

    // The neighbour strip names the entry either side of this one, so an
    // encrypted neighbour shows the placeholder rather than its blanked title
    // column (migration 0131).
    const toRef = (row: {
      id: number;
      entry_date: string;
      title: string;
      is_encrypted: number;
    }): JournalEntryRef => ({
      id: row.id,
      date: row.entry_date,
      title: displayTitle(row.title, row.is_encrypted === 1),
    });

    return {
      previous: older ? toRef(older) : undefined,
      next: newer ? toRef(newer) : undefined,
    };
  }

  createEntry(input: EntryWriteData): JournalEntry {
    const insertEntry = this.db.prepare(
      `INSERT INTO jrn_entries
         (entry_date, entry_time, title, content, place_name,
          weather_temp, weather_unit, weather_description, weather_code,
          is_pinned, is_locked, is_encrypted, title_encrypted, content_encrypted,
          password_hint, source, external_id, external_content)
       VALUES
         (@date, @time, @title, @content, @placeName,
          @weatherTemp, @weatherUnit, @weatherDescription, @weatherCode,
          @isPinned, @isLocked, @isEncrypted, @titleEncrypted, @contentEncrypted,
          @passwordHint, @source, @externalId, @externalContent)`,
    );

    const id = this.db.transaction(() => {
      const result = insertEntry.run(entryParams(input));
      const entryId = Number(result.lastInsertRowid);
      this.replaceChildren(entryId, input);
      return entryId;
    })();

    const created = this.getEntryById(id);
    if (!created) throw new Error("Failed to read back newly created journal entry.");
    return created;
  }

  updateEntry(id: number, input: EntryWriteData): JournalEntry {
    const updateEntryRow = this.db.prepare(
      `UPDATE jrn_entries SET
         entry_date = @date, entry_time = @time, title = @title, content = @content,
         place_name = @placeName, weather_temp = @weatherTemp, weather_unit = @weatherUnit,
         weather_description = @weatherDescription, weather_code = @weatherCode,
         is_pinned = @isPinned, is_locked = @isLocked,
         is_encrypted = @isEncrypted, title_encrypted = @titleEncrypted,
         content_encrypted = @contentEncrypted, password_hint = @passwordHint,
         source = @source, external_id = @externalId,
         external_content = @externalContent
       WHERE id = @id`,
    );

    this.db.transaction(() => {
      updateEntryRow.run({ ...entryParams(input), id });
      this.replaceChildren(id, input);
    })();

    const updated = this.getEntryById(id);
    if (!updated) throw new Error(`Failed to read back updated journal entry ${id}.`);
    return updated;
  }

  deleteEntry(id: number): void {
    this.db.transaction(() => {
      this.db.prepare("DELETE FROM jrn_entry_categories WHERE entry_id = ?").run(id);
      this.db.prepare("DELETE FROM jrn_entry_tags WHERE entry_id = ?").run(id);
      this.db.prepare("DELETE FROM jrn_entry_locations WHERE entry_id = ?").run(id);
      // Person links (migration 0189) are not part of the aggregate and survive
      // a *recycle*, but an outright delete has nothing to come back to.
      this.db.prepare("DELETE FROM jrn_entry_persons WHERE entry_id = ?").run(id);
      this.db.prepare("DELETE FROM jrn_entries WHERE id = ?").run(id);
    })();
  }

  countEntriesMatching(key: JournalEntryMatchKey): number {
    // Rides idx_jrn_entries_match_key (migration 0072) on all three columns.
    // TRIM on the stored side too: a title that arrived with trailing space from
    // an earlier import must still match the same title read cleanly today.
    //
    // Encrypted entries are excluded (migration 0131): their title column is
    // blank, so an import of an untitled event on the same date and time would
    // otherwise "match" one and overwrite text nobody can read to check.
    const row = this.db
      .prepare(
        `SELECT COUNT(*) AS matches FROM jrn_entries
         WHERE entry_date = @date
           AND entry_time = @time
           AND is_encrypted = 0
           AND TRIM(title) = @title`,
      )
      .get({ ...key, title: key.title.trim() }) as { matches: number };
    return row.matches;
  }

  findEntryIdsMatching(key: JournalEntryMatchKey): number[] {
    // Same predicate and same index as countEntriesMatching — kept literally
    // identical so the overwrite import can never target a row the duplicate
    // check would not have counted.
    const rows = this.db
      .prepare(
        `SELECT id FROM jrn_entries
         WHERE entry_date = @date
           AND entry_time = @time
           AND is_encrypted = 0
           AND TRIM(title) = @title
         ORDER BY id`,
      )
      .all({ ...key, title: key.title.trim() }) as { id: number }[];
    return rows.map((row) => row.id);
  }

  findEntryIdsBySource(source: string, externalId: string): number[] {
    // A blank external id matches nothing on purpose: '' is what every
    // hand-written entry carries, so querying it would return the entire
    // journal and the importer would treat each new event as a duplicate of
    // some unrelated entry. Guarded here rather than at the call site so no
    // future caller can reintroduce that.
    if (externalId.trim() === "") return [];

    // Rides idx_jrn_entries_source_external (migration 0088).
    const rows = this.db
      .prepare(
        `SELECT id FROM jrn_entries
         WHERE source = ? AND external_id = ?
         ORDER BY id`,
      )
      .all(source, externalId.trim()) as { id: number }[];
    return rows.map((row) => row.id);
  }

  countAllEntries(): number {
    const row = this.db.prepare("SELECT COUNT(*) AS total FROM jrn_entries").get() as {
      total: number;
    };
    return row.total;
  }

  countLockedEntries(): number {
    const row = this.db
      .prepare("SELECT COUNT(*) AS total FROM jrn_entries WHERE is_locked = 1")
      .get() as { total: number };
    return row.total;
  }

  countLogEntries(): number {
    // TRIM/LOWER on the stored name so a hand-typed "log " counts the same as the
    // seeded "Log" — `isLogEntry` is this loose, and a tile disagreeing with the
    // Log section's own row count would read as a bug. DISTINCT because an entry
    // could in principle carry both "Log" and "log" as separate managed names.
    const row = this.db
      .prepare(
        `SELECT COUNT(DISTINCT c.entry_id) AS total
           FROM jrn_entry_categories c
          WHERE LOWER(TRIM(c.category_name)) = LOWER(?)`,
      )
      .get(LOG_CATEGORY_NAME) as { total: number };
    return row.total;
  }

  deleteAllEntries(): number {
    // Counted inside the transaction so the number reported back is the number
    // actually deleted, not a tally taken before a concurrent write.
    return this.db.transaction(() => {
      const { total } = this.db.prepare("SELECT COUNT(*) AS total FROM jrn_entries").get() as {
        total: number;
      };
      this.db.prepare("DELETE FROM jrn_entry_categories").run();
      this.db.prepare("DELETE FROM jrn_entry_tags").run();
      this.db.prepare("DELETE FROM jrn_entry_locations").run();
      // Only the links of live entries: binned entries keep theirs (migration
      // 0189) and this clears the journal, not the recycle bin.
      this.db
        .prepare(
          `DELETE FROM jrn_entry_persons
            WHERE entry_id NOT IN (SELECT entry_id FROM jrn_recycled_entries)`,
        )
        .run();
      this.db.prepare("DELETE FROM jrn_entries").run();
      return total;
    })();
  }

  setEntryPinned(id: number, isPinned: boolean): JournalEntry {
    this.db
      .prepare("UPDATE jrn_entries SET is_pinned = ? WHERE id = ?")
      .run(isPinned ? 1 : 0, id);
    const updated = this.getEntryById(id);
    if (!updated) throw new Error(`Failed to read back journal entry ${id}.`);
    return updated;
  }

  setEntryLocked(id: number, isLocked: boolean): JournalEntry {
    this.db
      .prepare("UPDATE jrn_entries SET is_locked = ? WHERE id = ?")
      .run(isLocked ? 1 : 0, id);
    const updated = this.getEntryById(id);
    if (!updated) throw new Error(`Failed to read back journal entry ${id}.`);
    return updated;
  }

  bulkSetEntriesLocked(ids: number[], isLocked: boolean): BulkEntryLockOutcome {
    const outcome: BulkEntryLockOutcome = { changedIds: [], unchangedIds: [], missingIds: [] };
    if (ids.length === 0) return outcome;

    const readRow = this.db.prepare("SELECT id, is_locked FROM jrn_entries WHERE id = ?");
    const setLock = this.db.prepare("UPDATE jrn_entries SET is_locked = ? WHERE id = ?");
    const target = isLocked ? 1 : 0;

    this.db.transaction(() => {
      for (const id of ids) {
        const row = readRow.get(id) as { id: number; is_locked: number } | undefined;
        if (!row) {
          outcome.missingIds.push(id);
          continue;
        }
        // Rows already in the target state are reported, not re-written. The
        // UPDATE would be harmless, but counting it as a change would let
        // "Locked 40 entries" describe a selection that was already locked.
        if (row.is_locked === target) {
          outcome.unchangedIds.push(id);
          continue;
        }
        setLock.run(target, id);
        outcome.changedIds.push(id);
      }
    })();

    return outcome;
  }

  listCategories(): JournalCategory[] {
    const rows = this.db
      .prepare(`SELECT ${CATEGORY_COLUMNS} FROM jrn_categories ORDER BY name ASC`)
      .all() as CategoryRow[];
    return rows.map(categoryToDomain);
  }

  getCategoryByName(name: string): JournalCategory | undefined {
    const row = this.db
      .prepare(`SELECT ${CATEGORY_COLUMNS} FROM jrn_categories WHERE name = ?`)
      .get(name) as CategoryRow | undefined;
    return row ? categoryToDomain(row) : undefined;
  }

  setCategoryColor(name: string, color: TintColor | ""): void {
    this.db.prepare("UPDATE jrn_categories SET color = ? WHERE name = ?").run(color, name);
  }

  getCategoryIcon(name: string): JournalTaxonomyIcon | undefined {
    const row = this.db
      .prepare("SELECT icon_image, icon_image_mime_type FROM jrn_categories WHERE name = ?")
      .get(name) as { icon_image: Buffer | null; icon_image_mime_type: string | null } | undefined;
    if (!row || !row.icon_image || !row.icon_image_mime_type) return undefined;
    return { data: row.icon_image, mimeType: row.icon_image_mime_type };
  }

  setCategoryIcon(name: string, icon: DecodedImage | undefined): void {
    this.db
      .prepare("UPDATE jrn_categories SET icon_image = ?, icon_image_mime_type = ? WHERE name = ?")
      .run(icon?.data ?? null, icon?.mimeType ?? null, name);
  }

  upsertCategory(input: UpsertCategoryInput): JournalCategory {
    this.db
      .prepare(
        `INSERT INTO jrn_categories (name, description) VALUES (@name, @description)
         ON CONFLICT(name) DO UPDATE SET description = excluded.description`,
      )
      .run(input);
    const saved = this.getCategoryByName(input.name);
    if (!saved) throw new Error(`Failed to read back upserted category "${input.name}".`);
    return saved;
  }

  deleteCategory(name: string): void {
    this.db.transaction(() => {
      this.db.prepare("DELETE FROM jrn_entry_categories WHERE category_name = ?").run(name);
      this.db.prepare("DELETE FROM jrn_categories WHERE name = ?").run(name);
    })();
  }

  listTags(): JournalTag[] {
    const rows = this.db
      .prepare(`SELECT ${TAXONOMY_COLUMNS} FROM jrn_tags ORDER BY name ASC`)
      .all() as TaxonomyRow[];
    return rows.map(tagToDomain);
  }

  getTagByName(name: string): JournalTag | undefined {
    const row = this.db
      .prepare(`SELECT ${TAXONOMY_COLUMNS} FROM jrn_tags WHERE name = ?`)
      .get(name) as TaxonomyRow | undefined;
    return row ? tagToDomain(row) : undefined;
  }

  getTagIcon(name: string): JournalTaxonomyIcon | undefined {
    const row = this.db
      .prepare("SELECT icon_image, icon_image_mime_type FROM jrn_tags WHERE name = ?")
      .get(name) as { icon_image: Buffer | null; icon_image_mime_type: string | null } | undefined;
    if (!row || !row.icon_image || !row.icon_image_mime_type) return undefined;
    return { data: row.icon_image, mimeType: row.icon_image_mime_type };
  }

  setTagIcon(name: string, icon: DecodedImage | undefined): void {
    this.db
      .prepare("UPDATE jrn_tags SET icon_image = ?, icon_image_mime_type = ? WHERE name = ?")
      .run(icon?.data ?? null, icon?.mimeType ?? null, name);
  }

  upsertTag(input: UpsertTagInput): JournalTag {
    this.db
      .prepare(
        `INSERT INTO jrn_tags (name, description) VALUES (@name, @description)
         ON CONFLICT(name) DO UPDATE SET description = excluded.description`,
      )
      .run(input);
    const saved = this.getTagByName(input.name);
    if (!saved) throw new Error(`Failed to read back upserted tag "${input.name}".`);
    return saved;
  }

  deleteTag(name: string): void {
    this.db.transaction(() => {
      this.db.prepare("DELETE FROM jrn_entry_tags WHERE tag_name = ?").run(name);
      this.db.prepare("DELETE FROM jrn_tags WHERE name = ?").run(name);
    })();
  }

  registerCategoriesIfMissing(names: string[]): void {
    if (names.length === 0) return;
    const insert = this.db.prepare("INSERT OR IGNORE INTO jrn_categories (name) VALUES (?)");
    this.db.transaction(() => {
      for (const name of names) insert.run(name);
    })();
  }

  registerTagsIfMissing(names: string[]): void {
    if (names.length === 0) return;
    const insert = this.db.prepare("INSERT OR IGNORE INTO jrn_tags (name) VALUES (?)");
    this.db.transaction(() => {
      for (const name of names) insert.run(name);
    })();
  }

  listTopTags(limit: number): JournalTaxonomyCount[] {
    return this.db
      .prepare(
        `SELECT tag_name AS name, COUNT(*) AS entryCount
         FROM jrn_entry_tags
         GROUP BY tag_name
         ORDER BY entryCount DESC, name ASC
         LIMIT ?`,
      )
      .all(limit) as JournalTaxonomyCount[];
  }

  listTopCategories(limit: number): JournalTaxonomyCount[] {
    return this.db
      .prepare(
        `SELECT category_name AS name, COUNT(*) AS entryCount
         FROM jrn_entry_categories
         GROUP BY category_name
         ORDER BY entryCount DESC, name ASC
         LIMIT ?`,
      )
      .all(limit) as JournalTaxonomyCount[];
  }

  // Both unlimited by design — see the port. Ordered by name so the caller gets
  // a stable list without re-sorting; the counts are what matter, not the rank.
  countEntriesByCategory(): JournalTaxonomyCount[] {
    return this.db
      .prepare(
        `SELECT category_name AS name, COUNT(*) AS entryCount
         FROM jrn_entry_categories
         GROUP BY category_name
         ORDER BY name ASC`,
      )
      .all() as JournalTaxonomyCount[];
  }

  countEntriesByTag(): JournalTaxonomyCount[] {
    return this.db
      .prepare(
        `SELECT tag_name AS name, COUNT(*) AS entryCount
         FROM jrn_entry_tags
         GROUP BY tag_name
         ORDER BY name ASC`,
      )
      .all() as JournalTaxonomyCount[];
  }

  countDistinctEntriesWithCategories(names: string[]): number {
    return this.countDistinctEntriesWith("category", names);
  }

  countDistinctEntriesWithTags(names: string[]): number {
    return this.countDistinctEntriesWith("tag", names);
  }

  /**
   * DISTINCT, not a sum — see the port. Names are compared case-insensitively
   * so this agrees with the merge about which pairings it is about to touch.
   */
  private countDistinctEntriesWith(kind: "category" | "tag", names: string[]): number {
    if (names.length === 0) return 0;
    const pairTable = kind === "category" ? "jrn_entry_categories" : "jrn_entry_tags";
    const nameColumn = kind === "category" ? "category_name" : "tag_name";
    const placeholders = names.map(() => "?").join(", ");

    const row = this.db
      .prepare(
        `SELECT COUNT(DISTINCT entry_id) AS entryCount FROM ${pairTable}
         WHERE LOWER(TRIM(${nameColumn})) IN (${placeholders})`,
      )
      .get(...names.map((name) => name.trim().toLowerCase())) as { entryCount: number };
    return row.entryCount;
  }

  mergeCategories(sources: string[], target: string): number {
    return this.mergeTaxonomy("category", sources, target);
  }

  mergeTags(sources: string[], target: string): number {
    return this.mergeTaxonomy("tag", sources, target);
  }

  /**
   * The shared body of mergeCategories/mergeTags — the two differ only in which
   * pair of tables they touch.
   *
   * The ordering matters and is the whole point of the method:
   *
   *  1. Ensure `target` exists in the managed list (`INSERT OR IGNORE`, so an
   *     existing row keeps its description and icon — see `mergeTaxonomy`).
   *  2. `INSERT OR IGNORE` a `(entry_id, target)` pairing for every entry
   *     carrying any source. OR IGNORE is what makes the merge safe against
   *     `UNIQUE (entry_id, <name>)`: an entry already carrying the target, or
   *     carrying two sources at once, simply keeps its single row instead of
   *     raising a constraint error.
   *  3. Delete the source pairings — but never the target's own, which is why
   *     the delete excludes `target` rather than just listing `sources`.
   *  4. Delete the source rows from the managed list, again excluding `target`
   *     so that merging a name into itself keeps it.
   *
   * Steps 2 and 3 cannot be collapsed into an `UPDATE`; that is exactly the
   * constraint violation the port's comment describes.
   */
  private mergeTaxonomy(kind: "category" | "tag", sources: string[], target: string): number {
    const pairTable = kind === "category" ? "jrn_entry_categories" : "jrn_entry_tags";
    const nameColumn = kind === "category" ? "category_name" : "tag_name";
    const listTable = kind === "category" ? "jrn_categories" : "jrn_tags";

    const run = this.db.transaction(() => {
      // The name the reader typed is the name that survives, exactly as typed —
      // the merge never substitutes a different spelling for it.
      const resolvedTarget = target;
      this.db.prepare(`INSERT OR IGNORE INTO ${listTable} (name) VALUES (?)`).run(resolvedTarget);

      // Everything except the exact row we are keeping.
      //
      // Compared by **exact stored name**, not case-insensitively. Merging
      // "Work" and "WORK" is the case that forces this: SQLite's TEXT primary
      // key is case-sensitive, so those are two distinct rows that normalize
      // alike. A case-insensitive filter dropped *both* from the doomed list,
      // skipped the merge entirely, and left "WORK" sitting there with its
      // entries. Only the exact target may be excluded here.
      const doomed = sources.filter((source) => source !== resolvedTarget);

      if (doomed.length > 0) {
        const placeholders = doomed.map(() => "?").join(", ");

        // Step 2. The SELECT picks the entries carrying a source; OR IGNORE
        // absorbs every collision described above.
        this.db
          .prepare(
            `INSERT OR IGNORE INTO ${pairTable} (entry_id, ${nameColumn})
             SELECT DISTINCT entry_id, ? FROM ${pairTable} WHERE ${nameColumn} IN (${placeholders})`,
          )
          .run(resolvedTarget, ...doomed);

        // Step 3.
        this.db
          .prepare(`DELETE FROM ${pairTable} WHERE ${nameColumn} IN (${placeholders})`)
          .run(...doomed);

        // Step 4.
        this.db.prepare(`DELETE FROM ${listTable} WHERE name IN (${placeholders})`).run(...doomed);
      }

      const row = this.db
        .prepare(`SELECT COUNT(*) AS entryCount FROM ${pairTable} WHERE ${nameColumn} = ?`)
        .get(resolvedTarget) as { entryCount: number };
      return row.entryCount;
    });

    return run();
  }

  countEntriesByYearAndMonth(): JournalYearCount[] {
    const yearRows = this.db
      .prepare(
        `SELECT CAST(STRFTIME('%Y', entry_date) AS INTEGER) AS year, COUNT(*) AS entryCount
         FROM jrn_entries
         GROUP BY year
         ORDER BY year DESC`,
      )
      .all() as Array<{ year: number; entryCount: number }>;

    return yearRows.map((yearRow) => {
      const monthRows = this.db
        .prepare(
          `SELECT CAST(STRFTIME('%m', entry_date) AS INTEGER) AS month, COUNT(*) AS entryCount
           FROM jrn_entries
           WHERE CAST(STRFTIME('%Y', entry_date) AS INTEGER) = ?
           GROUP BY month
           ORDER BY month DESC`,
        )
        .all(yearRow.year) as Array<{ month: number; entryCount: number }>;

      return {
        year: yearRow.year,
        entryCount: yearRow.entryCount,
        months: monthRows,
      };
    });
  }

  // --- prefill templates (migration 0062) -----------------------------------

  listPrefillTemplates(): JournalPrefillTemplate[] {
    const rows = this.db
      .prepare(`${PREFILL_TEMPLATE_COLUMNS} FROM jrn_prefill_templates ORDER BY name ASC`)
      .all() as PrefillTemplateRow[];
    return rows.map(prefillTemplateToDomain);
  }

  getPrefillTemplateById(id: number): JournalPrefillTemplate | undefined {
    const row = this.db
      .prepare(`${PREFILL_TEMPLATE_COLUMNS} FROM jrn_prefill_templates WHERE id = ?`)
      .get(id) as PrefillTemplateRow | undefined;
    return row ? prefillTemplateToDomain(row) : undefined;
  }

  getPrefillTemplateByName(name: string): JournalPrefillTemplate | undefined {
    // NOCASE matches idx_jrn_prefill_templates_name, so this finds "gym" for
    // "Gym" — which is what the uniqueness check in the use-case needs.
    const row = this.db
      .prepare(
        `${PREFILL_TEMPLATE_COLUMNS} FROM jrn_prefill_templates WHERE name = ? COLLATE NOCASE`,
      )
      .get(name) as PrefillTemplateRow | undefined;
    return row ? prefillTemplateToDomain(row) : undefined;
  }

  // Create and update in one method: the input's optional id decides which. An
  // update rewrites every column, matching how the editor works — it loads the
  // whole template and saves the whole template, so there is no partial write.
  savePrefillTemplate(input: PrefillTemplateWriteData): JournalPrefillTemplate {
    const params = {
      name: input.name,
      description: input.description,
      isEnabled: input.isEnabled ? 1 : 0,
      fieldsJson: JSON.stringify(input.fields),
    };

    if (input.id !== undefined) {
      this.db
        .prepare(
          `UPDATE jrn_prefill_templates
              SET name = @name,
                  description = @description,
                  is_enabled = @isEnabled,
                  fields_json = @fieldsJson
            WHERE id = @id`,
        )
        .run({ ...params, id: input.id });
      const updated = this.getPrefillTemplateById(input.id);
      if (!updated) throw new Error(`Prefill template ${input.id} no longer exists.`);
      return updated;
    }

    const result = this.db
      .prepare(
        `INSERT INTO jrn_prefill_templates (name, description, is_enabled, fields_json)
         VALUES (@name, @description, @isEnabled, @fieldsJson)`,
      )
      .run(params);
    const created = this.getPrefillTemplateById(Number(result.lastInsertRowid));
    if (!created) throw new Error(`Failed to read back prefill template "${input.name}".`);
    return created;
  }

  deletePrefillTemplate(id: number): void {
    this.db.prepare("DELETE FROM jrn_prefill_templates WHERE id = ?").run(id);
  }

  setPrefillTemplateEnabled(id: number, isEnabled: boolean): JournalPrefillTemplate {
    this.db
      .prepare("UPDATE jrn_prefill_templates SET is_enabled = ? WHERE id = ?")
      .run(isEnabled ? 1 : 0, id);
    const updated = this.getPrefillTemplateById(id);
    if (!updated) throw new Error(`Prefill template ${id} no longer exists.`);
    return updated;
  }

  // The only read of `icon_image` anywhere (migration 0176) — see
  // PREFILL_TEMPLATE_COLUMNS for why nothing else touches it.
  getPrefillTemplateIcon(id: number): JournalTaxonomyIcon | undefined {
    const row = this.db
      .prepare("SELECT icon_image, icon_image_mime_type FROM jrn_prefill_templates WHERE id = ?")
      .get(id) as { icon_image: Buffer | null; icon_image_mime_type: string | null } | undefined;
    if (!row || !row.icon_image || !row.icon_image_mime_type) return undefined;
    return { data: row.icon_image, mimeType: row.icon_image_mime_type };
  }

  setPrefillTemplateIcon(id: number, icon: DecodedImage | undefined): void {
    this.db
      .prepare(
        "UPDATE jrn_prefill_templates SET icon_image = ?, icon_image_mime_type = ? WHERE id = ?",
      )
      .run(icon?.data ?? null, icon?.mimeType ?? null, id);
  }

  // --- taxonomy combos (migration 0177) --------------------------------------

  listTaxonomyCombos(): JournalTaxonomyCombo[] {
    const rows = this.db
      .prepare(`${TAXONOMY_COMBO_COLUMNS} ORDER BY c.name ASC`)
      .all() as TaxonomyComboRow[];
    return rows.map(taxonomyComboToDomain);
  }

  getTaxonomyComboById(id: number): JournalTaxonomyCombo | undefined {
    const row = this.db
      .prepare(`${TAXONOMY_COMBO_COLUMNS} WHERE c.id = ?`)
      .get(id) as TaxonomyComboRow | undefined;
    return row ? taxonomyComboToDomain(row) : undefined;
  }

  getTaxonomyComboByName(name: string): JournalTaxonomyCombo | undefined {
    // NOCASE matches idx_jrn_taxonomy_combos_name, so this finds "gym" for "Gym"
    // — the same rule getPrefillTemplateByName follows.
    const row = this.db
      .prepare(`${TAXONOMY_COMBO_COLUMNS} WHERE c.name = ? COLLATE NOCASE`)
      .get(name) as TaxonomyComboRow | undefined;
    return row ? taxonomyComboToDomain(row) : undefined;
  }

  saveTaxonomyCombo(input: TaxonomyComboWriteData): JournalTaxonomyCombo {
    // The arrays are serialised here rather than by the use-case, because JSON is
    // this table's storage detail — the port speaks in string[].
    const row = {
      name: input.name,
      description: input.description,
      categories_json: JSON.stringify(input.categories),
      tags_json: JSON.stringify(input.tags),
    };

    if (input.id !== undefined) {
      // An omitted `groupId` leaves the stored group alone (see the schema), so
      // the column is only written when the caller said something about it.
      const setGroup = input.groupId !== undefined;
      this.db
        .prepare(
          `UPDATE jrn_taxonomy_combos
              SET name = @name, description = @description,
                  categories_json = @categories_json, tags_json = @tags_json
                  ${setGroup ? ", group_id = @group_id" : ""}
            WHERE id = @id`,
        )
        .run(setGroup ? { ...row, group_id: input.groupId ?? null, id: input.id } : { ...row, id: input.id });
      const updated = this.getTaxonomyComboById(input.id);
      if (!updated) throw new Error(`Taxonomy combo ${input.id} no longer exists.`);
      return updated;
    }

    const result = this.db
      .prepare(
        `INSERT INTO jrn_taxonomy_combos (name, description, categories_json, tags_json, group_id)
         VALUES (@name, @description, @categories_json, @tags_json, @group_id)`,
      )
      .run({ ...row, group_id: input.groupId ?? null });
    const created = this.getTaxonomyComboById(Number(result.lastInsertRowid));
    if (!created) throw new Error(`Failed to read back taxonomy combo "${input.name}".`);
    return created;
  }

  deleteTaxonomyCombo(id: number): void {
    this.db.prepare("DELETE FROM jrn_taxonomy_combos WHERE id = ?").run(id);
  }

  // --- taxonomy combo groups (migration 0197) --------------------------------

  listTaxonomyComboGroups(): JournalTaxonomyComboGroup[] {
    const rows = this.db
      .prepare(
        `${TAXONOMY_COMBO_GROUP_COLUMNS} FROM jrn_taxonomy_combo_groups ORDER BY name COLLATE NOCASE ASC`,
      )
      .all() as TaxonomyComboGroupRow[];
    return rows.map(taxonomyComboGroupToDomain);
  }

  getTaxonomyComboGroupById(id: number): JournalTaxonomyComboGroup | undefined {
    const row = this.db
      .prepare(`${TAXONOMY_COMBO_GROUP_COLUMNS} FROM jrn_taxonomy_combo_groups WHERE id = ?`)
      .get(id) as TaxonomyComboGroupRow | undefined;
    return row ? taxonomyComboGroupToDomain(row) : undefined;
  }

  getTaxonomyComboGroupByName(name: string): JournalTaxonomyComboGroup | undefined {
    const row = this.db
      .prepare(
        `${TAXONOMY_COMBO_GROUP_COLUMNS} FROM jrn_taxonomy_combo_groups WHERE name = ? COLLATE NOCASE`,
      )
      .get(name) as TaxonomyComboGroupRow | undefined;
    return row ? taxonomyComboGroupToDomain(row) : undefined;
  }

  saveTaxonomyComboGroup(input: TaxonomyComboGroupWriteData): JournalTaxonomyComboGroup {
    if (input.id !== undefined) {
      this.db
        .prepare(
          "UPDATE jrn_taxonomy_combo_groups SET name = @name, description = @description WHERE id = @id",
        )
        .run({ name: input.name, description: input.description, id: input.id });
      const updated = this.getTaxonomyComboGroupById(input.id);
      if (!updated) throw new Error(`Combo group ${input.id} no longer exists.`);
      return updated;
    }
    const result = this.db
      .prepare(
        "INSERT INTO jrn_taxonomy_combo_groups (name, description) VALUES (@name, @description)",
      )
      .run({ name: input.name, description: input.description });
    const created = this.getTaxonomyComboGroupById(Number(result.lastInsertRowid));
    if (!created) throw new Error(`Failed to read back combo group "${input.name}".`);
    return created;
  }

  deleteTaxonomyComboGroup(id: number): void {
    // Its combos move to Ungrouped rather than going with it (Min, 2026-12-06).
    this.db.transaction(() => {
      this.db.prepare("UPDATE jrn_taxonomy_combos SET group_id = NULL WHERE group_id = ?").run(id);
      this.db.prepare("DELETE FROM jrn_taxonomy_combo_groups WHERE id = ?").run(id);
    })();
  }

  getTaxonomyComboGroupIcon(id: number): JournalTaxonomyIcon | undefined {
    const row = this.db
      .prepare(
        "SELECT icon_image, icon_image_mime_type FROM jrn_taxonomy_combo_groups WHERE id = ?",
      )
      .get(id) as { icon_image: Buffer | null; icon_image_mime_type: string | null } | undefined;
    if (!row || !row.icon_image || !row.icon_image_mime_type) return undefined;
    return { data: row.icon_image, mimeType: row.icon_image_mime_type };
  }

  setTaxonomyComboGroupIcon(id: number, icon: DecodedImage | undefined): void {
    this.db
      .prepare(
        "UPDATE jrn_taxonomy_combo_groups SET icon_image = ?, icon_image_mime_type = ? WHERE id = ?",
      )
      .run(icon?.data ?? null, icon?.mimeType ?? null, id);
  }

  listDistinctFieldValues(field: JournalPrefillField, limit: number): string[] {
    // An allowlist mapping field -> column, not string interpolation of the
    // field name: this value reaches SQL, and an allowlist makes the injection
    // question unanswerable rather than merely unlikely.
    //
    // Only the free-text columns are here. Categories and tags have their own
    // managed lists (listCategories/listTags) which the editor uses instead, and
    // suggesting a previously-used date would be actively unhelpful.
    const COLUMNS: Partial<Record<JournalPrefillField, string>> = {
      title: "title",
      content: "content",
      placeName: "place_name",
    };
    const column = COLUMNS[field];
    if (!column) return [];

    // Most-used first, so the suggestion list opens with the value most likely
    // wanted. Blanks are excluded — an empty suggestion is not a suggestion.
    const rows = this.db
      .prepare(
        `SELECT ${column} AS value, COUNT(*) AS uses
           FROM jrn_entries
          WHERE ${column} <> ''
          GROUP BY ${column}
          ORDER BY uses DESC, value ASC
          LIMIT ?`,
      )
      .all(limit) as { value: string }[];
    return rows.map((row) => row.value);
  }

  // --- internal helpers -----------------------------------------------------

  // Wipes an entry's child rows and re-inserts them from the input. Called only
  // inside createEntry/updateEntry transactions; sort_order follows array order.
  // --- Bulk edit (Entries screen, Main and Log tabs) -------------------------

  /**
   * Applies one change to many entries in a single transaction.
   *
   * Row by row rather than set-based SQL, because `add`/`remove` are folds over
   * what each entry already carries — there is no one `UPDATE ... WHERE id IN
   * (...)` that expresses "append this tag unless it's already there, matching
   * case-insensitively". The loop is bounded by the selection (500 rows at the
   * grid's cap), all inside one transaction, so it is one round trip's worth of
   * lock-holding rather than 500.
   *
   * Only the named child tables and columns are written. `jrn_entry_locations`
   * is deliberately never touched here, which is the whole reason this does not
   * go through `replaceChildren`: that one wipes locations, and a bulk tag edit
   * that silently dropped every entry's map pins would be a data-loss bug.
   */
  bulkEditEntries(
    ids: number[],
    changes: BulkEntryEditData,
    options: { ignoreLocked?: boolean } = {},
  ): BulkEntryEditOutcome {
    const outcome: BulkEntryEditOutcome = {
      updatedIds: [],
      skippedLockedIds: [],
      relockedIds: [],
      missingIds: [],
    };
    if (ids.length === 0) return outcome;
    const ignoreLocked = options.ignoreLocked === true;

    const readRow = this.db.prepare("SELECT id, is_locked FROM jrn_entries WHERE id = ?");
    const setLock = this.db.prepare("UPDATE jrn_entries SET is_locked = ? WHERE id = ?");
    const setPlaceName = this.db.prepare("UPDATE jrn_entries SET place_name = ? WHERE id = ?");
    // Bumps `updated_at` via the jrn_entries_set_updated_at trigger (0027). A
    // categories/tags-only change writes nothing to jrn_entries, so without this
    // no-op the trigger never fires and an entry edited in bulk would still claim
    // the timestamp it had before. Assigning id to itself is the cheapest way to
    // say "this row changed" without altering a value.
    //
    // The trigger's own UPDATE does not re-fire it: SQLite's `recursive_triggers`
    // defaults OFF and nothing here turns it on. `updateEntry` above depends on
    // exactly the same thing, so this is not a new assumption.
    const touch = this.db.prepare("UPDATE jrn_entries SET id = id WHERE id = ?");

    const deleteCategories = this.db.prepare("DELETE FROM jrn_entry_categories WHERE entry_id = ?");
    const insertCategory = this.db.prepare(
      "INSERT INTO jrn_entry_categories (entry_id, category_name) VALUES (?, ?)",
    );
    const deleteTags = this.db.prepare("DELETE FROM jrn_entry_tags WHERE entry_id = ?");
    const insertTag = this.db.prepare(
      "INSERT INTO jrn_entry_tags (entry_id, tag_name) VALUES (?, ?)",
    );
    const deleteLocations = this.db.prepare(
      "DELETE FROM jrn_entry_locations WHERE entry_id = ?",
    );
    // The same column list `writeChildRows` inserts, `saved_location_id`
    // included -- a pin added in bulk from the library must count in Journal ->
    // Saved Locations exactly as one picked on the entry form does.
    const insertLocation = this.db.prepare(
      `INSERT INTO jrn_entry_locations
         (entry_id, latitude, longitude, location_name, street_address,
          saved_location_id, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );

    this.db.transaction(() => {
      for (const id of ids) {
        const row = readRow.get(id) as { id: number; is_locked: number } | undefined;
        if (!row) {
          outcome.missingIds.push(id);
          continue;
        }
        // The lock is enforced here as well as in the use-case because this is
        // the layer that would actually do the writing. See the note on the port.
        const wasLocked = row.is_locked === 1;
        if (wasLocked && !ignoreLocked) {
          outcome.skippedLockedIds.push(id);
          continue;
        }
        // "Ignore locked": unlock, write as usual, lock again below. All inside
        // this transaction, so a throw rolls the unlock back with the write.
        if (wasLocked) setLock.run(0, id);

        if (changes.categories) {
          const next = applyNameChange(this.categoryNamesFor(id), changes.categories);
          deleteCategories.run(id);
          for (const name of next) insertCategory.run(id, name);
        }
        if (changes.tags) {
          const next = applyNameChange(this.tagNamesFor(id), changes.tags);
          deleteTags.run(id);
          for (const name of next) insertTag.run(id, name);
        }
        if (changes.locations) {
          // Delete-and-reinsert, like the two lists above. The rows carry no
          // identity worth preserving -- `sort_order` is the array position and
          // `id` is never referenced -- so rewriting the set is simpler than
          // diffing it, and `applyLocationChange` has already decided which pins
          // survive.
          const next = applyLocationChange(this.locationsFor(id), changes.locations);
          deleteLocations.run(id);
          next.forEach((location, index) => {
            insertLocation.run(
              id,
              location.latitude,
              location.longitude,
              // Already a string: applyLocationChange returns parsed locations,
              // where the schema's default has been applied.
              location.locationName,
              location.streetAddress ?? null,
              location.savedLocationId ?? null,
              index,
            );
          });
        }
        if (changes.placeName !== undefined) setPlaceName.run(changes.placeName, id);
        else touch.run(id);

        if (wasLocked) {
          setLock.run(1, id);
          outcome.relockedIds.push(id);
        }
        outcome.updatedIds.push(id);
      }
    })();

    return outcome;
  }

  bulkEncryptEntries(ids: number[], request: BulkEncryptRequest): BulkEncryptOutcome {
    const outcome: BulkEncryptOutcome = {
      encryptedIds: [],
      skippedLockedIds: [],
      skippedEncryptedIds: [],
      missingIds: [],
    };
    if (ids.length === 0) return outcome;

    const readRow = this.db.prepare(
      "SELECT id, title, content, is_locked, is_encrypted FROM jrn_entries WHERE id = ?",
    );
    // Only the six encryption columns. `updateEntry` rewrites the whole
    // aggregate including child rows, so reusing it here would delete and
    // reinsert every entry's categories, tags and locations to change two
    // fields — the same argument bulkEditEntries makes above.
    //
    // The plaintext is blanked in this one statement, so there is never a
    // moment on disk where both the plaintext and the ciphertext exist.
    const sealRow = this.db.prepare(
      `UPDATE jrn_entries SET
         title = '', content = '',
         is_encrypted = 1,
         title_encrypted = @titleEncrypted,
         content_encrypted = @contentEncrypted,
         password_hint = @passwordHint
       WHERE id = @id`,
    );

    // One transaction for the whole batch, deliberately: a half-sealed
    // selection would leave rows needing a password with no record of which.
    // better-sqlite3 rolls back automatically if the callback throws, which is
    // what carries a mid-batch cipher failure back out as "nothing happened".
    this.db.transaction(() => {
      for (const id of ids) {
        const row = readRow.get(id) as
          | { id: number; title: string; content: string; is_locked: number; is_encrypted: number }
          | undefined;
        if (!row) {
          outcome.missingIds.push(id);
          continue;
        }
        if (row.is_locked === 1) {
          outcome.skippedLockedIds.push(id);
          continue;
        }
        if (row.is_encrypted === 1) {
          outcome.skippedEncryptedIds.push(id);
          continue;
        }

        const sealed = request.seal(row.title, row.content);
        sealRow.run({
          id,
          titleEncrypted: sealed.titleEncrypted,
          contentEncrypted: sealed.contentEncrypted,
          passwordHint: request.hint,
        });
        outcome.encryptedIds.push(id);
      }
    })();

    return outcome;
  }

  // --- Recycle bin (migration 0079) ------------------------------------------
  //
  // An entry is four tables. Every operation below copies or removes all four in
  // one transaction, so a crash mid-move can't leave an entry half in the bin.

  recycleEntries(ids: number[]): number {
    if (ids.length === 0) return 0;

    const insertParent = this.db.prepare(
      // The encryption columns travel with the entry (migration 0131). Leaving
      // them out would bin the blanked title and content and drop the ciphertext,
      // so a restored entry would be unreadable forever with nothing to say why.
      `INSERT INTO jrn_recycled_entries (
         entry_id, entry_date, entry_time, title, content, place_name,
         weather_temp, weather_unit, weather_description, weather_code,
         is_pinned, is_locked, is_encrypted, title_encrypted, content_encrypted,
         password_hint, source, external_id, external_content,
         created_at, updated_at
       )
       SELECT id, entry_date, entry_time, title, content, place_name,
              weather_temp, weather_unit, weather_description, weather_code,
              is_pinned, is_locked, is_encrypted, title_encrypted, content_encrypted,
              password_hint, source, external_id, external_content,
              created_at, updated_at
       FROM jrn_entries WHERE id = ?`,
    );
    // The children are re-keyed onto the new parent id, which is why each entry
    // is moved one at a time rather than in a single set-based INSERT..SELECT:
    // last_insert_rowid() is only unambiguous for a single-row insert.
    const copyCategories = this.db.prepare(
      `INSERT INTO jrn_recycled_entry_categories (recycled_entry_id, category_name)
       SELECT ?, category_name FROM jrn_entry_categories WHERE entry_id = ?`,
    );
    const copyTags = this.db.prepare(
      `INSERT INTO jrn_recycled_entry_tags (recycled_entry_id, tag_name)
       SELECT ?, tag_name FROM jrn_entry_tags WHERE entry_id = ?`,
    );
    const copyLocations = this.db.prepare(
      `INSERT INTO jrn_recycled_entry_locations
         (recycled_entry_id, latitude, longitude, location_name, sort_order)
       SELECT ?, latitude, longitude, location_name, sort_order
       FROM jrn_entry_locations WHERE entry_id = ?`,
    );

    let moved = 0;
    this.db.transaction(() => {
      for (const id of ids) {
        // An id that has already gone contributes no row here, so the whole
        // move for it is skipped — the count the caller reports stays honest.
        const result = insertParent.run(id);
        if (result.changes === 0) continue;

        const recycledId = Number(result.lastInsertRowid);
        copyCategories.run(recycledId, id);
        copyTags.run(recycledId, id);
        copyLocations.run(recycledId, id);

        // Reuses the same child-table list the ordinary delete uses, so the two
        // paths can't drift on which tables an entry owns.
        this.db.prepare("DELETE FROM jrn_entry_categories WHERE entry_id = ?").run(id);
        this.db.prepare("DELETE FROM jrn_entry_tags WHERE entry_id = ?").run(id);
        this.db.prepare("DELETE FROM jrn_entry_locations WHERE entry_id = ?").run(id);
        this.db.prepare("DELETE FROM jrn_entries WHERE id = ?").run(id);
        moved += 1;
      }
    })();

    return moved;
  }

  listRecycledEntries(): RecycledJournalEntry[] {
    const rows = this.db
      .prepare(
        // deleted_at DESC rides idx_jrn_recycled_entries_deleted_at; id DESC
        // breaks the tie, because a bulk delete stamps one second on every row.
        "SELECT * FROM jrn_recycled_entries ORDER BY deleted_at DESC, id DESC",
      )
      .all() as RecycledEntryRow[];

    return this.hydrateRecycledEntries(rows);
  }

  restoreRecycledEntries(recycledIds: number[]): number {
    if (recycledIds.length === 0) return 0;

    const readParent = this.db.prepare("SELECT * FROM jrn_recycled_entries WHERE id = ?");
    const idTaken = this.db.prepare("SELECT 1 FROM jrn_entries WHERE id = ?");
    // Two inserts, differing only in whether they name `id`: restoring at the
    // original id keeps any existing reference to that entry working, and
    // letting SQLite assign one is the fallback when the id has been taken.
    const insertAtId = this.db.prepare(
      `INSERT INTO jrn_entries (
         id, entry_date, entry_time, title, content, place_name,
         weather_temp, weather_unit, weather_description, weather_code,
         is_pinned, is_locked, is_encrypted, title_encrypted, content_encrypted,
         password_hint, source, external_id, external_content,
         created_at, updated_at
       ) VALUES (
         @id, @entry_date, @entry_time, @title, @content, @place_name,
         @weather_temp, @weather_unit, @weather_description, @weather_code,
         @is_pinned, @is_locked, @is_encrypted, @title_encrypted, @content_encrypted,
         @password_hint, @source, @external_id, @external_content,
         @created_at, @updated_at
       )`,
    );
    const insertFresh = this.db.prepare(
      `INSERT INTO jrn_entries (
         entry_date, entry_time, title, content, place_name,
         weather_temp, weather_unit, weather_description, weather_code,
         is_pinned, is_locked, is_encrypted, title_encrypted, content_encrypted,
         password_hint, source, external_id, external_content,
         created_at, updated_at
       ) VALUES (
         @entry_date, @entry_time, @title, @content, @place_name,
         @weather_temp, @weather_unit, @weather_description, @weather_code,
         @is_pinned, @is_locked, @is_encrypted, @title_encrypted, @content_encrypted,
         @password_hint, @source, @external_id, @external_content,
         @created_at, @updated_at
       )`,
    );
    const restoreCategories = this.db.prepare(
      `INSERT INTO jrn_entry_categories (entry_id, category_name)
       SELECT ?, category_name FROM jrn_recycled_entry_categories
       WHERE recycled_entry_id = ?`,
    );
    const restoreTags = this.db.prepare(
      `INSERT INTO jrn_entry_tags (entry_id, tag_name)
       SELECT ?, tag_name FROM jrn_recycled_entry_tags WHERE recycled_entry_id = ?`,
    );
    const restoreLocations = this.db.prepare(
      `INSERT INTO jrn_entry_locations (entry_id, latitude, longitude, location_name, sort_order)
       SELECT ?, latitude, longitude, location_name, sort_order
       FROM jrn_recycled_entry_locations WHERE recycled_entry_id = ? ORDER BY sort_order ASC`,
    );
    const repointPersonLinks = this.db.prepare(
      "UPDATE OR IGNORE jrn_entry_persons SET entry_id = ? WHERE entry_id = ?",
    );

    let restored = 0;
    this.db.transaction(() => {
      for (const recycledId of recycledIds) {
        const row = readParent.get(recycledId) as RecycledEntryRow | undefined;
        if (!row) continue;

        const params = {
          entry_date: row.entry_date,
          entry_time: row.entry_time,
          title: row.title,
          content: row.content,
          place_name: row.place_name,
          weather_temp: row.weather_temp,
          weather_unit: row.weather_unit,
          weather_description: row.weather_description,
          weather_code: row.weather_code,
          is_pinned: row.is_pinned,
          is_locked: row.is_locked,
          // Migration 0131. Defaulted rather than asserted: a row binned before
          // the migration has these columns but no meaningful value, and an
          // entry restored from one is simply a normal plaintext entry.
          is_encrypted: row.is_encrypted ?? 0,
          title_encrypted: row.title_encrypted ?? "",
          content_encrypted: row.content_encrypted ?? "",
          password_hint: row.password_hint ?? "",
          // These three are named by both INSERTs above but were never bound --
          // a pre-existing gap, not something 0131 introduced. better-sqlite3
          // throws on a missing named parameter, so restore could not have been
          // working; binding them here is the fix. Defaulted the same way the
          // provenance columns default everywhere else (migration 0088).
          source: row.source ?? "",
          external_id: row.external_id ?? "",
          external_content: row.external_content ?? "",
          created_at: row.created_at,
          updated_at: row.updated_at,
        };

        const canKeepId = idTaken.get(row.entry_id) === undefined;
        const result = canKeepId
          ? insertAtId.run({ ...params, id: row.entry_id })
          : insertFresh.run(params);
        const newEntryId = canKeepId ? row.entry_id : Number(result.lastInsertRowid);

        restoreCategories.run(newEntryId, recycledId);
        restoreTags.run(newEntryId, recycledId);
        restoreLocations.run(newEntryId, recycledId);
        // Person links stayed under the original id while the entry was binned
        // (migration 0189). Only the fresh-id fallback needs them re-pointed.
        if (!canKeepId) repointPersonLinks.run(newEntryId, row.entry_id);

        // Out of the bin: the entry lives in jrn_entries again, and leaving the
        // row here would let it be restored a second time.
        this.deleteRecycledRows(recycledId);
        restored += 1;

        // The managed category/tag lists are deliberately NOT re-registered. A
        // recycled entry's names were registered when it was first written, and
        // deleteCategory/deleteTag detach names from live entries only — so a
        // name can only be missing if the user deliberately deleted it, and
        // silently resurrecting it here would undo that.
      }
    })();

    return restored;
  }

  deleteRecycledEntriesForever(recycledIds: number[]): number {
    if (recycledIds.length === 0) return 0;

    const readEntryId = this.db.prepare("SELECT entry_id FROM jrn_recycled_entries WHERE id = ?");
    let deleted = 0;
    this.db.transaction(() => {
      for (const recycledId of recycledIds) {
        const row = readEntryId.get(recycledId) as { entry_id: number } | undefined;
        if (row === undefined) continue;
        this.deletePersonLinksOfBinnedEntry(row.entry_id);
        this.deleteRecycledRows(recycledId);
        deleted += 1;
      }
    })();

    return deleted;
  }

  emptyRecycleBin(): number {
    let deleted = 0;
    this.db.transaction(() => {
      deleted = this.countRecycledEntries();
      // Person links (migration 0189) kept for the binned entries go for good —
      // but never those of an id that is live again in jrn_entries.
      this.db
        .prepare(
          `DELETE FROM jrn_entry_persons
            WHERE entry_id IN (SELECT entry_id FROM jrn_recycled_entries)
              AND entry_id NOT IN (SELECT id FROM jrn_entries)`,
        )
        .run();
      // Unqualified DELETEs rather than a per-row loop: this is the one
      // operation with nothing to preserve. Children first, so an interrupted
      // run can never leave a parent row without them.
      this.db.prepare("DELETE FROM jrn_recycled_entry_categories").run();
      this.db.prepare("DELETE FROM jrn_recycled_entry_tags").run();
      this.db.prepare("DELETE FROM jrn_recycled_entry_locations").run();
      this.db.prepare("DELETE FROM jrn_recycled_entries").run();
    })();

    return deleted;
  }

  countRecycledEntries(): number {
    const row = this.db.prepare("SELECT COUNT(*) AS total FROM jrn_recycled_entries").get() as {
      total: number;
    };
    return row.total;
  }

  /**
   * Removes the person links a binned entry kept (migration 0189), unless its id
   * is live again in jrn_entries. Deliberately NOT part of `deleteRecycledRows`:
   * restore calls that too, and must keep the links. The caller owns the transaction.
   */
  private deletePersonLinksOfBinnedEntry(entryId: number): void {
    this.db
      .prepare(
        `DELETE FROM jrn_entry_persons
          WHERE entry_id = ? AND NOT EXISTS (SELECT 1 FROM jrn_entries WHERE id = ?)`,
      )
      .run(entryId, entryId);
  }

  /** Removes one bin row and its children. The caller owns the transaction. */
  private deleteRecycledRows(recycledId: number): void {
    this.db
      .prepare("DELETE FROM jrn_recycled_entry_categories WHERE recycled_entry_id = ?")
      .run(recycledId);
    this.db
      .prepare("DELETE FROM jrn_recycled_entry_tags WHERE recycled_entry_id = ?")
      .run(recycledId);
    this.db
      .prepare("DELETE FROM jrn_recycled_entry_locations WHERE recycled_entry_id = ?")
      .run(recycledId);
    this.db.prepare("DELETE FROM jrn_recycled_entries WHERE id = ?").run(recycledId);
  }

  /**
   * Builds RecycledJournalEntry objects, reusing `entryToDomain` so the
   * registered JournalViewer can render a bin row unchanged.
   *
   * `id` is set to the ORIGINAL entry id (`entry_id`), not the bin's row id —
   * the viewer and its links expect the entry's own identity. `recycledId`
   * carries the bin handle separately.
   */
  private hydrateRecycledEntries(rows: RecycledEntryRow[]): RecycledJournalEntry[] {
    if (rows.length === 0) return [];

    const idList = rows.map((row) => row.id).join(",");
    const originalIdByRow = new Map(rows.map((row) => [row.id, row.entry_id]));

    const categoriesByRow = this.groupRecycledPairings(
      this.db
        .prepare(
          `SELECT recycled_entry_id, category_name AS name FROM jrn_recycled_entry_categories
           WHERE recycled_entry_id IN (${idList}) ORDER BY id ASC`,
        )
        .all() as RecycledPairingRow[],
    );
    const tagsByRow = this.groupRecycledPairings(
      this.db
        .prepare(
          `SELECT recycled_entry_id, tag_name AS name FROM jrn_recycled_entry_tags
           WHERE recycled_entry_id IN (${idList}) ORDER BY id ASC`,
        )
        .all() as RecycledPairingRow[],
    );

    const locationsByRow = new Map<number, EntryLocation[]>();
    const locationRows = this.db
      .prepare(
        `SELECT * FROM jrn_recycled_entry_locations
         WHERE recycled_entry_id IN (${idList})
         ORDER BY recycled_entry_id ASC, sort_order ASC`,
      )
      .all() as RecycledLocationRow[];
    for (const row of locationRows) {
      const existing = locationsByRow.get(row.recycled_entry_id) ?? [];
      existing.push(
        locationToDomain({
          id: row.id,
          // entryId points at the original entry, matching the `id` on the
          // entry object this location hangs off.
          entry_id: originalIdByRow.get(row.recycled_entry_id) ?? 0,
          latitude: row.latitude,
          longitude: row.longitude,
          location_name: row.location_name,
          sort_order: row.sort_order,
        }),
      );
      locationsByRow.set(row.recycled_entry_id, existing);
    }

    return rows.map((row) => {
      const entry = entryToDomain(
        // The original id, so the viewer sees the entry's own identity.
        { ...row, id: row.entry_id },
        categoriesByRow.get(row.id) ?? [],
        tagsByRow.get(row.id) ?? [],
        locationsByRow.get(row.id) ?? [],
      );
      return { ...entry, recycledId: row.id, deletedAt: row.deleted_at };
    });
  }

  private groupRecycledPairings(rows: RecycledPairingRow[]): Map<number, string[]> {
    const grouped = new Map<number, string[]>();
    for (const row of rows) {
      const existing = grouped.get(row.recycled_entry_id) ?? [];
      existing.push(row.name);
      grouped.set(row.recycled_entry_id, existing);
    }
    return grouped;
  }

  private replaceChildren(entryId: number, input: EntryWriteData): void {
    this.db.prepare("DELETE FROM jrn_entry_categories WHERE entry_id = ?").run(entryId);
    this.db.prepare("DELETE FROM jrn_entry_tags WHERE entry_id = ?").run(entryId);
    this.db.prepare("DELETE FROM jrn_entry_locations WHERE entry_id = ?").run(entryId);

    const insertCategory = this.db.prepare(
      "INSERT INTO jrn_entry_categories (entry_id, category_name) VALUES (?, ?)",
    );
    for (const name of input.categories) insertCategory.run(entryId, name);

    const insertTag = this.db.prepare(
      "INSERT INTO jrn_entry_tags (entry_id, tag_name) VALUES (?, ?)",
    );
    for (const name of input.tags) insertTag.run(entryId, name);

    const insertLocation = this.db.prepare(
      `INSERT INTO jrn_entry_locations
         (entry_id, latitude, longitude, location_name, street_address,
          saved_location_id, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    input.locations.forEach((location, index) => {
      insertLocation.run(
        entryId,
        location.latitude,
        location.longitude,
        location.locationName,
        location.streetAddress ?? null,
        location.savedLocationId ?? null,
        index,
      );
    });
  }

  /**
   * Turns a set of entry rows into domain entries, reading each child table
   * ONCE for the whole set rather than once per row.
   *
   * Every list reader goes through here. The per-entry `categoryNamesFor` /
   * `tagNamesFor` / `locationsFor` helpers below are now only for
   * `getEntryById`, where there is exactly one row and a batch would be three
   * identical queries with a one-element IN list.
   *
   * Why this matters: the Entries screen reads 500 rows and the year calendar
   * ~380, so per-row child fetches meant ~1,500 and ~1,140 queries for one page
   * — each a round trip to a database file that lives on the NAS over SMB.
   *
   * The id list is interpolated as literal integers rather than bound as
   * parameters. They come from `jrn_entries.id` (INTEGER PRIMARY KEY) that
   * SQLite just handed us, never from user input, and binding them would mean a
   * fresh statement per distinct row count — which defeats better-sqlite3's
   * statement cache on exactly the queries this is meant to speed up.
   *
   * `all` skips the IN filter altogether, for `listEntries()`: when the caller
   * already holds every row, naming each id back to SQLite is both a needlessly
   * long statement and a worse plan than the three unfiltered scans it replaces.
   */
  private hydrateEntries(rows: EntryRow[], scope: "some" | "all" = "some"): JournalEntry[] {
    if (rows.length === 0) return [];

    const idList = rows.map((row) => row.id).join(",");
    const restrict = (column: string) => (scope === "all" ? "" : `WHERE ${column} IN (${idList})`);

    const categoriesByEntry = this.groupPairings(
      this.db
        .prepare(
          `SELECT entry_id, category_name AS name FROM jrn_entry_categories
           ${restrict("entry_id")} ORDER BY id ASC`,
        )
        .all() as PairingRow[],
    );
    const tagsByEntry = this.groupPairings(
      this.db
        .prepare(
          `SELECT entry_id, tag_name AS name FROM jrn_entry_tags
           ${restrict("entry_id")} ORDER BY id ASC`,
        )
        .all() as PairingRow[],
    );

    const locationsByEntry = new Map<number, EntryLocation[]>();
    const locationRows = this.db
      .prepare(
        `SELECT * FROM jrn_entry_locations
         ${restrict("entry_id")} ORDER BY entry_id ASC, sort_order ASC`,
      )
      .all() as LocationRow[];
    for (const row of locationRows) {
      const existing = locationsByEntry.get(row.entry_id) ?? [];
      existing.push(locationToDomain(row));
      locationsByEntry.set(row.entry_id, existing);
    }

    // Row order is preserved: the caller's ORDER BY is the sort the screen wants.
    return rows.map((row) =>
      entryToDomain(
        row,
        categoriesByEntry.get(row.id) ?? [],
        tagsByEntry.get(row.id) ?? [],
        locationsByEntry.get(row.id) ?? [],
      ),
    );
  }

  private categoryNamesFor(entryId: number): string[] {
    const rows = this.db
      .prepare(
        "SELECT category_name AS name FROM jrn_entry_categories WHERE entry_id = ? ORDER BY id ASC",
      )
      .all(entryId) as { name: string }[];
    return rows.map((row) => row.name);
  }

  private tagNamesFor(entryId: number): string[] {
    const rows = this.db
      .prepare("SELECT tag_name AS name FROM jrn_entry_tags WHERE entry_id = ? ORDER BY id ASC")
      .all(entryId) as { name: string }[];
    return rows.map((row) => row.name);
  }

  private locationsFor(entryId: number): EntryLocation[] {
    const rows = this.db
      .prepare("SELECT * FROM jrn_entry_locations WHERE entry_id = ? ORDER BY sort_order ASC")
      .all(entryId) as LocationRow[];
    return rows.map(locationToDomain);
  }

  private groupPairings(rows: PairingRow[]): Map<number, string[]> {
    const grouped = new Map<number, string[]>();
    for (const row of rows) {
      const existing = grouped.get(row.entry_id) ?? [];
      existing.push(row.name);
      grouped.set(row.entry_id, existing);
    }
    return grouped;
  }

}

// Maps a create/update input to the named SQL parameters, collapsing the
// optional weather object into its four nullable columns.
function entryParams(input: EntryWriteData): Record<string, string | number | null> {
  return {
    date: input.date,
    time: input.time,
    title: input.title,
    content: input.content,
    placeName: input.placeName,
    weatherTemp: input.weather ? input.weather.temp : null,
    weatherUnit: input.weather ? input.weather.unit : null,
    weatherDescription: input.weather ? input.weather.description : null,
    weatherCode: input.weather ? input.weather.code : null,
    isPinned: input.isPinned ? 1 : 0,
    isLocked: input.isLocked ? 1 : 0,
    isEncrypted: input.isEncrypted ? 1 : 0,
    titleEncrypted: input.titleEncrypted,
    contentEncrypted: input.contentEncrypted,
    passwordHint: input.passwordHint,
    source: input.source,
    externalId: input.externalId,
    externalContent: input.externalContent,
  };
}

