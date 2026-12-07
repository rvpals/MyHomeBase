import { z } from "zod";
import { IMAGE_UPLOAD_MIME_TYPES, imageUploadSchema } from "@/lib/shared/image-upload";
import { TINT_COLORS, tintColorSchema } from "@/lib/shared/tint";
import { normalizeEntryTime } from "./time";

// zod is the single source of truth for the shapes crossing every boundary
// (web actions, CLI, importer). Entity schemas validate what the repository
// reads back; input schemas validate what callers send in.

export const weatherSchema = z.object({
  temp: z.number(),
  unit: z.string(),
  description: z.string(),
  code: z.number().int(),
});

export const entryLocationSchema = z.object({
  id: z.number().int().positive(),
  entryId: z.number().int().positive(),
  latitude: z.number(),
  longitude: z.number(),
  locationName: z.string(),
  streetAddress: z.string().optional(),
  // Migration 0151. Optional because most pins have no library row behind them,
  // and because every row written before that migration has none.
  savedLocationId: z.number().int().positive().optional(),
  sortOrder: z.number().int().nonnegative(),
});

export const journalEntrySchema = z.object({
  id: z.number().int().positive(),
  date: z.string().min(1),
  time: z.string(),
  title: z.string(),
  content: z.string(),
  placeName: z.string(),
  weather: weatherSchema.optional(),
  isPinned: z.boolean(),
  isLocked: z.boolean(),
  // Migration 0131. Defaulted so a row read back from a database that predates
  // the migration still parses — the repository maps missing columns to these.
  isEncrypted: z.boolean().default(false),
  titleEncrypted: z.string().default(""),
  contentEncrypted: z.string().default(""),
  passwordHint: z.string().default(""),
  categories: z.array(z.string()),
  tags: z.array(z.string()),
  locations: z.array(entryLocationSchema),
  source: z.string(),
  externalId: z.string(),
  externalContent: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

// A location as supplied by a caller: id/entryId/sortOrder are assigned by the
// repository (sortOrder from array position). locationName is optional.
export const entryLocationInputSchema = z.object({
  latitude: z.number(),
  longitude: z.number(),
  locationName: z.string().default(""),
  // The full street address, when one was captured. Optional because a pin
  // dropped on the map may have none, and so the CSV and ICS importers — which
  // supply no address — need no change at all.
  streetAddress: z.string().optional(),
  // The saved place this was picked from (migration 0151). Optional for exactly
  // the same reason as the address above: only the library picker sets it, and
  // every other caller keeps working untouched.
  savedLocationId: z.number().int().positive().optional(),
});

export type EntryLocationInput = z.input<typeof entryLocationInputSchema>;
/**
 * A location **after** parsing, where `locationName` has taken its default.
 *
 * Distinct from `EntryLocationInput` because the two genuinely differ: a caller
 * may omit the name, a parsed location always has one. Anything working with
 * already-validated data (the bulk-edit fold, the repository write) wants this
 * one, or it would have to re-handle an `undefined` the schema already resolved.
 */
export type EntryLocationData = z.output<typeof entryLocationInputSchema>;

// entry_date is the anchor field, so its format is enforced (it drives sorting
// and the date index). Category/tag arrays accept raw strings here — the
// use-case trims, drops blanks, and de-dupes them, so an importer can hand over
// the split result of "tag1, tag2, " without a pre-clean.
const entryDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "date must be formatted as YYYY-MM-DD");

export const createEntrySchema = z.object({
  date: entryDateSchema,
  // Canonicalized to HH:MM so the importer's date+time+title duplicate check
  // can't be defeated by a file that writes seconds. Applies to updates too —
  // updateEntrySchema is this schema.
  time: z.string().default("").transform(normalizeEntryTime),
  title: z.string().default(""),
  content: z.string().default(""),
  placeName: z.string().default(""),
  weather: weatherSchema.optional(),
  isPinned: z.boolean().default(false),
  isLocked: z.boolean().default(false),
  categories: z.array(z.string()).default([]),
  tags: z.array(z.string()).default([]),
  locations: z.array(entryLocationInputSchema).default([]),
  // Provenance (migration 0088). Both default to "" so every existing caller --
  // the entry form, the CSV importer, the CLI -- keeps compiling and keeps
  // writing hand-written entries exactly as before.
  source: z.string().default(""),
  externalId: z.string().default(""),
  externalContent: z.string().default(""),
  // Migration 0131. Deliberately part of the write shape rather than a separate
  // path: `updateEntry` is a whole-aggregate replace, so an encrypted entry
  // being edited has to be able to write its re-encrypted blobs back through the
  // same call. Every existing caller keeps compiling via the defaults, and a
  // caller that omits them writes a normal plaintext entry exactly as before.
  //
  // The use-case — not this schema — enforces the rule that matters: an entry
  // with `isEncrypted` true must never be written with plaintext title/content.
  isEncrypted: z.boolean().default(false),
  titleEncrypted: z.string().default(""),
  contentEncrypted: z.string().default(""),
  passwordHint: z.string().default(""),
});

// Input type (what callers pass): fields with a default are optional. This is
// what a web action, CLI command, or importer constructs.
export type CreateEntryInput = z.input<typeof createEntrySchema>;

// Update replaces the whole aggregate — same shape as create.
export const updateEntrySchema = createEntrySchema;

export type UpdateEntryInput = z.input<typeof updateEntrySchema>;

// Output type (post-parse): every default has been applied, so every field is
// present. This is the fully-resolved shape the repository persists.
export type EntryWriteData = z.output<typeof createEntrySchema>;

// --- Bulk edit (Entries, Main and Log tabs) ----------------------------------
//
// A selection edit is deliberately NOT `updateEntrySchema`: that one replaces the
// whole aggregate, so driving a bulk edit through it would need every untouched
// field resent per row and would silently clobber the locations a caller did not
// resend. This schema instead names the *few* fields a selection may change, and
// every one is optional — only what the caller sends is written. Date, time and
// title are absent on purpose: they identify an entry, and setting one across a
// selection would collapse rows the importer's duplicate check treats as
// distinct.
//
// `locations` IS one of the named fields. That is not a reversal of the above:
// the danger there is the *silent* rewrite, and this writes an entry's pins only
// when the reader ticks the field on. Its `add` mode leaves every pin an entry
// already holds exactly as it was, spelling and `savedLocationId` included.

/** How a bulk edit folds a name list into what each entry already carries. */
export const bulkNameModeSchema = z.enum(["add", "remove", "replace"]);

export type BulkNameMode = z.infer<typeof bulkNameModeSchema>;

/**
 * One name-list change: a mode and the names it applies.
 *
 * `names` may be empty only for `replace` — "replace with nothing" is a
 * meaningful instruction (clear the field), while "add nothing" and "remove
 * nothing" are no-ops that almost certainly mean the reader forgot to type.
 */
export const bulkNameChangeSchema = z
  .object({
    mode: bulkNameModeSchema,
    names: z.array(z.string()).default([]),
  })
  .refine((change) => change.mode === "replace" || change.names.length > 0, {
    message: "Name at least one category or tag, or switch the mode to Replace.",
  });

export type BulkNameChangeInput = z.input<typeof bulkNameChangeSchema>;
export type BulkNameChangeData = z.output<typeof bulkNameChangeSchema>;

/**
 * One location-list change: the same three modes a name list takes, over pins
 * instead of strings.
 *
 * Locations are a *list* per entry, exactly like categories and tags, so this
 * follows `bulkNameChangeSchema` rather than inventing a second vocabulary. The
 * element is the full `entryLocationInputSchema` — every field an entry's pin
 * carries, `savedLocationId` included, so a location added in bulk from the
 * library counts in Journal → Saved Locations just as one picked on the entry
 * form does.
 *
 * `locations` may be empty only for `replace`, for the same reason names may:
 * "replace with nothing" clears the field, while "add nothing" and "remove
 * nothing" are almost certainly a forgotten pick.
 */
export const bulkLocationChangeSchema = z
  .object({
    mode: bulkNameModeSchema,
    locations: z.array(entryLocationInputSchema).default([]),
  })
  .refine((change) => change.mode === "replace" || change.locations.length > 0, {
    message: "Pick at least one location, or switch the mode to Replace.",
  });

export type BulkLocationChangeInput = z.input<typeof bulkLocationChangeSchema>;
export type BulkLocationChangeData = z.output<typeof bulkLocationChangeSchema>;

export const bulkEntryEditSchema = z
  .object({
    categories: bulkNameChangeSchema.optional(),
    tags: bulkNameChangeSchema.optional(),
    placeName: z.string().trim().optional(),
    locations: bulkLocationChangeSchema.optional(),
  })
  .refine((changes) => Object.values(changes).some((value) => value !== undefined), {
    message: "Enable at least one field to change.",
  });

export type BulkEntryEditInput = z.input<typeof bulkEntryEditSchema>;
export type BulkEntryEditData = z.output<typeof bulkEntryEditSchema>;

/**
 * How a bulk edit treats locked entries. Off by default — a locked entry is
 * skipped and counted. On, each locked entry is unlocked, written and locked
 * again inside the same transaction (see `bulkEditEntries` in bulk-edit.ts).
 * Only an overwrite may ask for it; the use-case enforces that.
 */
export const bulkEntryEditOptionsSchema = z.object({
  ignoreLocked: z.boolean().default(false),
});

export type BulkEntryEditOptionsInput = z.input<typeof bulkEntryEditOptionsSchema>;
export type BulkEntryEditOptions = z.output<typeof bulkEntryEditOptionsSchema>;

/**
 * The ids a bulk edit or bulk delete applies to.
 *
 * Non-empty for the same reason `recycle.ts`'s list is: every caller is acting on
 * a reader's tick-boxes, so an empty array means the UI lost the selection — a
 * bug worth surfacing rather than a no-op worth hiding.
 */
export const entryIdsSchema = z
  .array(z.number().int().positive())
  .min(1, "Select at least one entry.");

export const journalCategorySchema = z.object({
  name: z.string().min(1),
  description: z.string(),
  iconMimeType: z.string().optional(),
  color: z.enum(TINT_COLORS).optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

/**
 * Recolouring a category — the Categories screen's swatch row, or the CLI.
 * `""` clears the colour back to the default dot.
 */
export const setCategoryColorSchema = z.object({
  name: z.string().min(1),
  color: tintColorSchema,
});

export type SetCategoryColorInput = z.input<typeof setCategoryColorSchema>;

// Tags keep the colourless shape: only categories carry a colour (migration 0172).
export const journalTagSchema = journalCategorySchema.omit({ color: true });

export const upsertCategorySchema = z.object({
  name: z.string().min(1),
  description: z.string().default(""),
});

export type UpsertCategoryInput = z.infer<typeof upsertCategorySchema>;

export const upsertTagSchema = upsertCategorySchema;

export type UpsertTagInput = z.infer<typeof upsertTagSchema>;

/**
 * Folding several categories/tags into one name — the Meta Data card's bulk
 * Merge.
 *
 * `target` is **trimmed before the length check**, which `upsertCategorySchema`
 * deliberately isn't: that one mirrors a text input the reader can see and fix,
 * while this name is about to be written onto every entry carrying a source, so
 * a target of `"   "` must fail here rather than create an all-whitespace
 * category nothing can select.
 *
 * `sources` allows a single name on purpose — merging one category into a new
 * name is a *rename*, which is the other thing this control is for.
 */
export const mergeTaxonomySchema = z.object({
  sources: z.array(z.string().min(1)).min(1),
  target: z
    .string()
    .transform((value) => value.trim())
    .refine((value) => value.length > 0, { message: "Enter a name to merge into." }),
});

export type MergeTaxonomyInput = z.infer<typeof mergeTaxonomySchema>;

// --- Calendar view -----------------------------------------------------------
//
// What the Calendar screen's URL carries. The route parses `?scope=&anchor=&date=`
// with this, and the CLI parses its argv with the same schema, so a bad value
// fails the same way in both.

export const journalCalendarScopeSchema = z.enum(["month", "week", "year"]);

export const journalDateFormatSchema = z.enum(["MM/DD/YYYY", "DD/MM/YYYY", "YYYY-MM-DD"]);

export const journalCalendarViewSchema = z.object({
  /** Which grid to draw. Defaults to the month view. */
  scope: journalCalendarScopeSchema.default("month"),
  /** Any day inside the period being shown. */
  anchor: entryDateSchema,
  /** The clicked day, whose entries are listed below the grid. */
  selectedDate: entryDateSchema.optional(),
});

export type JournalCalendarViewInput = z.input<typeof journalCalendarViewSchema>;
export type JournalCalendarView = z.output<typeof journalCalendarViewSchema>;

// --- Saved entry filters -----------------------------------------------------

export const journalFilterFieldSchema = z.enum([
  "date",
  "time",
  "title",
  "content",
  "placeName",
  "category",
  "tag",
  "person",
  "isPinned",
  "isLocked",
  "isEncrypted",
]);

export const journalFilterOperatorSchema = z.enum([
  "contains",
  "notContains",
  "equals",
  "before",
  "after",
  "between",
  "hasAny",
  "hasNone",
  "is",
  "isEmpty",
  "isNotEmpty",
]);

export const journalFilterJoinSchema = z.enum(["AND", "OR"]);

export const journalFilterConditionSchema = z.object({
  field: journalFilterFieldSchema,
  operator: journalFilterOperatorSchema,
  value: z.string().optional(),
  valueTo: z.string().optional(),
  values: z.array(z.string()).optional(),
});

export const journalFilterGroupSchema = z.object({
  join: journalFilterJoinSchema.default("AND"),
  conditions: z.array(journalFilterConditionSchema).default([]),
});

export const journalSortFieldSchema = z.enum([
  "date",
  "time",
  "title",
  "placeName",
  "isPinned",
  "createdAt",
  "updatedAt",
]);

export const journalSortDirectionSchema = z.enum(["asc", "desc"]);

export const journalSortTermSchema = z.object({
  field: journalSortFieldSchema,
  direction: journalSortDirectionSchema.default("desc"),
});

export const journalFilterSchema = z.object({
  join: journalFilterJoinSchema.default("AND"),
  groups: z.array(journalFilterGroupSchema).default([]),
  // Optional, not `.default([])`: a default makes `sort` *required* on the
  // schema's output type, which then disagrees with `JournalFilter` (where it is
  // optional) everywhere the two meet — the metadata export and taxonomy merge
  // both pass a `JournalFilter` into a schema-typed slot. Absent and empty mean
  // the same thing to `buildOrderBy`, so there is nothing to gain by forcing the
  // key to exist.
  sort: z.array(journalSortTermSchema).optional(),
});

export type JournalFilterInput = z.input<typeof journalFilterSchema>;

/** Saving a filter is an upsert by name — see migration 0043. */
export const saveJournalFilterSchema = z.object({
  name: z.string().min(1, "Give the filter a name."),
  // Both default to '' so a caller that predates migration 0152 — the CLI, or a
  // saved payload being replayed — still parses. Trimmed because the category is
  // grouped on: " CAR" and "CAR" must not become two groups.
  category: z.string().trim().default(""),
  description: z.string().trim().default(""),
  filter: journalFilterSchema,
});

export type SaveJournalFilterInput = z.input<typeof saveJournalFilterSchema>;

/** What the repository persists, after defaults are applied. */
export type JournalFilterWriteData = z.output<typeof saveJournalFilterSchema>;

/**
 * Reads a stored `filter_json` string back into a filter, tolerating anything a
 * previous version of the app (or a hand-edited row) might have left there.
 *
 * The widening-envelope pattern `parseStoredMapping` in lib/csv-import uses:
 * accept older/looser shapes, always write the newest. A filter whose JSON is
 * unreadable comes back as an empty filter rather than throwing — the Entries
 * screen then lists everything and says the filter couldn't be read, which beats
 * a 500 on a screen the user can otherwise still use.
 *
 * Unknown fields and operators are dropped here rather than passed through, so
 * `buildFilterSql` only ever sees values from the allowlist.
 */
export function parseStoredJournalFilter(json: string): z.output<typeof journalFilterSchema> {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { join: "AND", groups: [], sort: [] };
  }

  // Tolerate a bare array of conditions — the shape a first cut might have
  // written before groups existed.
  if (Array.isArray(raw)) {
    const conditions = raw.filter(
      (item) => journalFilterConditionSchema.safeParse(item).success,
    ) as z.output<typeof journalFilterConditionSchema>[];
    return {
      join: "AND",
      groups: conditions.length > 0 ? [{ join: "AND", conditions }] : [],
      sort: [],
    };
  }

  const parsed = journalFilterSchema.safeParse(raw);
  if (parsed.success) return parsed.data;

  // Partially-valid tree: keep the conditions that survive, drop the rest, so one
  // bad row doesn't discard a filter the user spent time on.
  if (raw && typeof raw === "object" && Array.isArray((raw as { groups?: unknown }).groups)) {
    const groups = ((raw as { groups: unknown[] }).groups)
      .map((group) => {
        if (!group || typeof group !== "object") return undefined;
        const candidate = group as { join?: unknown; conditions?: unknown };
        const conditions = Array.isArray(candidate.conditions)
          ? (candidate.conditions.filter(
              (item) => journalFilterConditionSchema.safeParse(item).success,
            ) as z.output<typeof journalFilterConditionSchema>[])
          : [];
        if (conditions.length === 0) return undefined;
        return { join: candidate.join === "OR" ? ("OR" as const) : ("AND" as const), conditions };
      })
      .filter((group): group is { join: "AND" | "OR"; conditions: z.output<typeof journalFilterConditionSchema>[] } =>
        group !== undefined,
      );
    const join = (raw as { join?: unknown }).join === "OR" ? ("OR" as const) : ("AND" as const);
    // Same salvage rule as the conditions: keep the sort terms that parse,
    // drop the rest. A bad term falls back to the default order, never throws.
    const sort = Array.isArray((raw as { sort?: unknown }).sort)
      ? ((raw as { sort: unknown[] }).sort.filter(
          (item) => journalSortTermSchema.safeParse(item).success,
        ) as z.output<typeof journalSortTermSchema>[])
      : [];
    return { join, groups, sort };
  }

  return { join: "AND", groups: [], sort: [] };
}

/** Cap for a category/tag icon — same as an expense category icon; both render tiny. */
export const MAX_JOURNAL_ICON_BYTES = 128 * 1024;

// The upload shape and its type allowlist live in @/lib/shared/image-upload, which
// every module storing image bytes shares.
export const JOURNAL_IMAGE_MIME_TYPES = IMAGE_UPLOAD_MIME_TYPES;
export const journalImageUploadSchema = imageUploadSchema;

// --- Prefill templates -------------------------------------------------------
//
// A named set of field values a new entry can be started from. See migration
// 0062 for why the fields are JSON rather than child rows, and why `mode` is a
// stored field rather than a sentinel string.

export const journalPrefillFieldSchema = z.enum([
  "date",
  "time",
  "title",
  "content",
  "placeName",
  "categories",
  "tags",
]);

export const journalPrefillModeSchema = z.enum(["literal", "now"]);

/** The fields `now` is legal on. Everything else must carry a literal value —
 *  there is no "current title". */
export const JOURNAL_PREFILL_DYNAMIC_FIELDS = ["date", "time"] as const;

function allowsNowMode(field: z.output<typeof journalPrefillFieldSchema>): boolean {
  return (JOURNAL_PREFILL_DYNAMIC_FIELDS as readonly string[]).includes(field);
}

/**
 * One field of a template.
 *
 * `value` is forced to "" when the mode is `now`, rather than merely ignored, so
 * a stored row can't carry a stale literal alongside a dynamic mode — that pair
 * would be ambiguous to anything reading the JSON later (including a human).
 */
export const journalPrefillFieldValueSchema = z
  .object({
    field: journalPrefillFieldSchema,
    mode: journalPrefillModeSchema.default("literal"),
    value: z.string().default(""),
  })
  .superRefine((entry, ctx) => {
    if (entry.mode === "now" && !allowsNowMode(entry.field)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["mode"],
        message: `"${entry.field}" has no current value — pick a literal value instead.`,
      });
    }
  })
  .transform((entry) => (entry.mode === "now" ? { ...entry, value: "" } : entry));

export const savePrefillTemplateSchema = z.object({
  /** Omitted when creating; present when editing an existing template. */
  id: z.number().int().positive().optional(),
  name: z.string().trim().min(1, "Give the template a name."),
  description: z.string().default(""),
  isEnabled: z.boolean().default(true),
  fields: z
    .array(journalPrefillFieldValueSchema)
    .default([])
    // One row per field. The editor's dropdown can be set to the same field
    // twice, and two values for one field has no meaning — the second would
    // silently win on apply. Caught here so both the web form and the CLI report
    // it the same way, rather than in the view.
    .superRefine((fields, ctx) => {
      const seen = new Set<string>();
      for (const [index, entry] of fields.entries()) {
        if (seen.has(entry.field)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [index, "field"],
            message: `"${entry.field}" is set twice — a template can only fill each field once.`,
          });
        }
        seen.add(entry.field);
      }
    }),
});

export type SavePrefillTemplateInput = z.input<typeof savePrefillTemplateSchema>;

/** What the repository persists, after defaults are applied. */
export type PrefillTemplateWriteData = z.output<typeof savePrefillTemplateSchema>;

/**
 * Reads a stored `fields_json` string back into a field list, tolerating whatever
 * a previous version of the app (or a hand-edited row) left there.
 *
 * The same forgiving contract as `parseStoredJournalFilter` above, for the same
 * reason: a template whose JSON has rotted should come back empty and re-editable,
 * not 500 the Templates screen. Unknown field keys and illegal `now` modes are
 * dropped individually, so one bad entry doesn't discard the rest of a template
 * someone spent time assembling.
 */
export function parseStoredPrefillFields(
  json: string,
): z.output<typeof journalPrefillFieldValueSchema>[] {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];

  const parsed: z.output<typeof journalPrefillFieldValueSchema>[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const result = journalPrefillFieldValueSchema.safeParse(item);
    if (!result.success) continue;
    // De-duplicate on read as well as on write: a row written before the
    // uniqueness rule existed would otherwise apply twice, and the last-wins
    // behaviour that produces is not something a reader could predict.
    if (seen.has(result.data.field)) continue;
    seen.add(result.data.field);
    parsed.push(result.data);
  }
  return parsed;
}

// --- Taxonomy combos ---------------------------------------------------------
//
// A named pairing of categories and tags. See migration 0177 for why the names
// are JSON arrays rather than child rows, and why an empty array is a real value.

/**
 * One name in a combo.
 *
 * Trimmed and required-non-empty, because a blank chip is not something the
 * picker can render or the writer can remove — the editors build these arrays
 * from `TokenPicker`, which never emits one, so a blank here means hand-written
 * input and is worth rejecting rather than storing.
 */
const comboNameSchema = z.string().trim().min(1, "A combo cannot contain a blank name.");

/**
 * De-duplicates a name list case-insensitively, keeping the first spelling and
 * the original order.
 *
 * The same folding `TokenPicker` applies while chips are being added, repeated
 * here because the CLI can pass any array it likes — and because "HEALTH" and
 * "health" applied to one entry would produce two chips the writer then has to
 * remove by hand.
 */
function dedupeComboNames(names: string[]): string[] {
  const seen = new Set<string>();
  const kept: string[] = [];
  for (const name of names) {
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    kept.push(name);
  }
  return kept;
}

export const saveTaxonomyComboSchema = z.object({
  /** Omitted when creating; present when editing an existing combo. */
  id: z.number().int().positive().optional(),
  name: z.string().trim().min(1, "Give the combo a name."),
  description: z.string().default(""),
  categories: z.array(comboNameSchema).default([]).transform(dedupeComboNames),
  tags: z.array(comboNameSchema).default([]).transform(dedupeComboNames),
  /**
   * The combo's group (migration 0197). Three states, deliberately:
   *   - a number: put the combo in that group;
   *   - `null`: Ungrouped;
   *   - omitted: **leave the stored group alone**.
   * The third is what keeps the taxonomy merge, a pre-0197 backup and a CLI
   * `edit` without `--group` from silently ungrouping a combo they rewrite.
   */
  groupId: z.number().int().positive().nullable().optional(),
});

export type SaveTaxonomyComboInput = z.input<typeof saveTaxonomyComboSchema>;

/** What the repository persists, after defaults and de-duplication. */
export type TaxonomyComboWriteData = z.output<typeof saveTaxonomyComboSchema>;

/** A combo group (migration 0197): a name, a note, and — separately — an icon. */
export const saveTaxonomyComboGroupSchema = z.object({
  /** Omitted when creating; present when editing. */
  id: z.number().int().positive().optional(),
  name: z.string().trim().min(1, "Give the group a name."),
  description: z.string().trim().default(""),
});

export type SaveTaxonomyComboGroupInput = z.input<typeof saveTaxonomyComboGroupSchema>;
export type TaxonomyComboGroupWriteData = z.output<typeof saveTaxonomyComboGroupSchema>;

/**
 * Reads a stored `categories_json` / `tags_json` string back into a name list.
 *
 * The same forgiving contract as `parseStoredPrefillFields` above, for the same
 * reason: a combo whose JSON has rotted should come back empty and re-editable,
 * not 500 the Meta Data screen. Non-string members are dropped individually, so
 * one bad element doesn't discard a list someone spent time assembling.
 */
export function parseStoredComboNames(json: string): string[] {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];
  const names = raw.filter((item): item is string => typeof item === "string" && item.trim() !== "");
  return dedupeComboNames(names.map((name) => name.trim()));
}

// --- Persons (migration 0189) ------------------------------------------------

/**
 * "First Last", trimmed, with no double space when one half is missing — the
 * display name a person gets when the writer leaves that field blank.
 */
export function defaultPersonDisplayName(firstName: string, lastName: string): string {
  return [firstName.trim(), lastName.trim()].filter((part) => part !== "").join(" ");
}

/**
 * A person as the add/edit form and the CLI send it.
 *
 * The display name is defaulted here, at the boundary, rather than in the
 * repository: both callers parse with this, so "leave it blank and get First
 * Last" behaves the same from the web and the terminal. A person with no first,
 * last or display name is refused — there would be nothing to show on the chip.
 */
export const savePersonSchema = z
  .object({
    firstName: z.string().trim().max(100).default(""),
    lastName: z.string().trim().max(100).default(""),
    displayName: z.string().trim().max(200).default(""),
    // '' is "not known" — the form's date input starts empty, and an empty input
    // must not be a validation error.
    dateOfBirth: z.union([entryDateSchema, z.literal("")]).default(""),
    description: z.string().trim().max(2000).default(""),
  })
  .transform((person) => ({
    ...person,
    displayName:
      person.displayName !== ""
        ? person.displayName
        : defaultPersonDisplayName(person.firstName, person.lastName),
  }))
  .refine((person) => person.displayName !== "", {
    message: "Give the person a first name, a last name or a display name.",
    path: ["displayName"],
  });

export type SavePersonInput = z.input<typeof savePersonSchema>;

/** What the repository persists, after trimming and the display-name default. */
export type PersonWriteData = z.output<typeof savePersonSchema>;

/**
 * The people chosen for one entry: positive ids, de-duplicated, order kept.
 * An empty list is a real value — it clears the entry's people.
 */
export const entryPersonIdsSchema = z
  .array(z.number().int().positive())
  .transform((ids) => [...new Set(ids)]);

/** The entries the "Map existing tag → person" preview had ticked. */
export const personLinkEntryIdsSchema = z
  .array(z.number().int().positive())
  .min(1, "Tick at least one entry to link.")
  .transform((ids) => [...new Set(ids)]);

// --- Calendar (.ics) import --------------------------------------------------
//
// What the Calendar Import wizard sends across the boundary. The web action and
// the CLI both parse with these, so a bad filter or preset fails identically in
// either.

export const icsImportFilterSchema = z.object({
  // Date bounds are optional and may be "", which means unbounded — the wizard's
  // date inputs start empty and an empty input must not be a validation error.
  fromDate: z.union([entryDateSchema, z.literal("")]).default(""),
  toDate: z.union([entryDateSchema, z.literal("")]).default(""),
  summaryContains: z.string().default(""),
  summaryExcludes: z.string().default(""),
  requireSummary: z.boolean().default(false),
  includeAllDay: z.boolean().default(true),
});

export type IcsImportFilterInput = z.input<typeof icsImportFilterSchema>;

export const icsImportPresetsSchema = z.object({
  categories: z.array(z.string()).default([]),
  tags: z.array(z.string()).default([]),
  placeName: z.string().default(""),
  notePrefix: z.string().default(""),
  // Defaults to true: the safe behaviour is the default, and a full replace is
  // the deliberate act. See 0089.
  preserveLocalEdits: z.boolean().default(true),
  // Defaults to "refresh", which is what the importer did before this setting
  // existed — an older caller that omits it gets exactly the old behaviour.
  duplicateAction: z.enum(["refresh", "skip", "duplicate"]).default("refresh"),
});

export type IcsImportPresetsInput = z.input<typeof icsImportPresetsSchema>;

/** The row indexes the reader ticked. Non-negative ints, de-duped by the use-case. */
export const icsSelectionSchema = z.array(z.number().int().nonnegative());

/**
 * The dates the reader said "don't import" to in the review dialog.
 *
 * Validated as real ISO dates rather than taken as free strings: they are
 * compared against each event's `date` to decide what gets dropped, and a
 * malformed one would silently match nothing — an import that quietly ignored
 * the reader's "no" is the one failure this whole feature exists to prevent.
 */
export const icsExcludedDatesSchema = z.array(entryDateSchema);
