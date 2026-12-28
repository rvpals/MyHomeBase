// Back up and restore the My Journal module's *metadata* — the things a reader
// assembles by hand and would hate to rebuild: the managed category and tag
// lists with their icons, the prefill templates (with their icons, migration
// 0176), the taxonomy combos (migration 0177), the persons and their entry links
// (migration 0189, headshots excluded), the saved entry filters, and the module
// preferences.
//
// Entries are deliberately NOT in here. They already have a CSV import/export
// path (./csv-import.ts) that understands duplicates and overwriting, and
// folding them in would mean one file with two very different merge rules.
// This is the configuration around the entries, not the entries.
//
// Pure over the repository: every function takes data (or a repo) and returns
// data. Icon bytes cross the boundary as base64 because the bundle is one JSON
// file the reader can email themselves — see `JournalMetadataIcon`.

import { z } from "zod";
import { toIsoDateLocal } from "@/lib/shared/date";
import { decodeImageUpload, IMAGE_UPLOAD_MIME_TYPES } from "@/lib/shared/image-upload";
import type { JournalPersonRepository, JournalRepository } from "./ports";
import {
  journalFilterSchema,
  journalPrefillFieldValueSchema,
  MAX_JOURNAL_ICON_BYTES,
  savePersonSchema,
} from "./schema";
import type { JournalPreferences } from "./types";

/**
 * What a bundle claims to be. Checked on import so that dropping the wrong JSON
 * file on the restore dropzone fails with "that isn't a journal metadata backup"
 * rather than with a wall of zod field errors.
 */
export const JOURNAL_METADATA_FORMAT = "myhomebase.journal.metadata";

/**
 * Bumped only when the shape changes in a way an older reader can't understand.
 * The importer accepts any version it knows; adding an *optional* field does not
 * need a bump, because an old file simply omits it.
 */
export const JOURNAL_METADATA_FORMAT_VERSION = 1;

// --- The file's shape --------------------------------------------------------

/**
 * One icon, inline.
 *
 * Base64 rather than a side-car file: the whole point of this feature is a
 * single file that round-trips, and a zip would need a library on both ends plus
 * a rule for what to do when the manifest and the folder disagree. The ~33% size
 * cost is real but small in absolute terms — these are 128 KB-capped icons.
 */
const metadataIconSchema = z.object({
  mimeType: z.enum(IMAGE_UPLOAD_MIME_TYPES),
  base64: z.string().min(1),
});

export type JournalMetadataIcon = z.infer<typeof metadataIconSchema>;

/**
 * A category or a tag. The two managed lists are the same shape, so they share
 * one schema — as they already do in `schema.ts`, where `upsertTagSchema` is
 * literally `upsertCategorySchema`.
 *
 * `icon` is `null` for "this one has no icon", which is distinct from a missing
 * key only in intent; both restore as "no icon". Ids and timestamps are absent
 * on purpose: they're install-local, and everything here is keyed by name, which
 * is what the tables already treat as unique.
 */
const metadataTaxonomySchema = z.object({
  name: z.string().min(1),
  description: z.string().default(""),
  icon: metadataIconSchema.nullish(),
});

export type JournalMetadataTaxonomy = z.infer<typeof metadataTaxonomySchema>;

const metadataTemplateSchema = z.object({
  name: z.string().min(1),
  description: z.string().default(""),
  isEnabled: z.boolean().default(true),
  fields: z.array(journalPrefillFieldValueSchema).default([]),
  /**
   * Migration 0176. Nullish, so a bundle written before templates had icons is
   * still a legal file — which is why the format version does not move: an old
   * reader ignores an unknown key, and a new reader defaults a missing one.
   * Same `null`-means-none convention as the taxonomy icons above.
   */
  icon: metadataIconSchema.nullish(),
});

/**
 * A taxonomy combo (migration 0177).
 *
 * The member names travel as plain strings and are **not** checked against the
 * managed lists on restore — exactly as a prefill template's categories/tags
 * already do. A combo naming a category this install hasn't got is not broken:
 * applying it adds that name as a new chip, and saving the entry registers it,
 * which is how this module has always treated taxonomy names.
 */
const metadataComboSchema = z.object({
  name: z.string().min(1),
  description: z.string().default(""),
  categories: z.array(z.string().min(1)).default([]),
  tags: z.array(z.string().min(1)).default([]),
  /**
   * The combo's group by name (migration 0197). Three states, matching the save
   * schema: a name puts it in that group, `null` makes it Ungrouped, and a
   * missing key — every bundle written before 0197 — leaves a stored combo's
   * group as it is.
   */
  group: z.string().min(1).nullish(),
});

/** A combo group (migration 0197), keyed by name like everything else here. */
const metadataComboGroupSchema = z.object({
  name: z.string().min(1),
  description: z.string().default(""),
  icon: metadataIconSchema.nullish(),
});

/**
 * A person (migration 0189), keyed by display name — unique per install, NOCASE.
 *
 * The headshot does NOT travel: a backup is meant to stay small enough to email,
 * and headshots are the one thing here that isn't. Restoring keeps a stored
 * person's headshot.
 *
 * `entries` are the person's links, each with the entry's id **and** date. Entries
 * are not part of this bundle, so a link only means something on an install that
 * holds the same entries; restore re-attaches a link only when the id is a live
 * entry on that same date, and counts the rest as skipped.
 */
const metadataPersonSchema = z.object({
  displayName: z.string().trim().min(1),
  firstName: z.string().default(""),
  lastName: z.string().default(""),
  dateOfBirth: z.string().default(""),
  description: z.string().default(""),
  entries: z
    .array(z.object({ entryId: z.number().int().positive(), entryDate: z.string() }))
    .default([]),
});

const metadataFilterSchema = z.object({
  name: z.string().min(1),
  // Both default to '' so a bundle exported before migration 0152 still restores
  // — it simply has no category or description to carry, which is the same state
  // a filter saved back then was in. The format version is deliberately not
  // bumped for this: an older reader ignores two unknown string fields, and a
  // newer reader defaults them, so both directions already work.
  category: z.string().trim().default(""),
  description: z.string().trim().default(""),
  filter: journalFilterSchema,
});

/**
 * The preferences, as exported.
 *
 * `photoRoot` is included so a backup is a complete record of what the module
 * looked like — but `applyMetadataImport` never writes it. It's a per-install
 * absolute path (a UNC path from Windows in dev, `/volume1/...` on the NAS), and
 * restoring one machine's value onto the other silently breaks the entry
 * viewer's photo card. See `JournalPreferences.photoRoot` for why it's a setting
 * rather than an env var in the first place.
 */
const metadataPreferencesSchema = z.object({
  defaultLocation: z
    .object({
      latitude: z.number(),
      longitude: z.number(),
      name: z.string().default(""),
    })
    .nullish(),
  temperatureUnit: z.enum(["celsius", "fahrenheit"]),
  /** Exported for the record; ignored on restore. */
  photoRoot: z.string().default(""),
  /**
   * Defaulted rather than required, so a bundle written before this preference
   * existed is still a legal file and restores at the 20px floor. Kept in step
   * with `JournalHandwritingSize` — the enum is the closed set the read path
   * clamps to.
   */
  handwritingSize: z.enum(["xl", "2xl", "3xl", "4xl"]).default("xl"),
  /**
   * Defaulted for the same reason as the size above: a bundle written before
   * this preference existed is still a legal file, and restores with the review
   * off — which is what the module does when the setting has never been saved.
   */
  reviewBeforeCalendarImport: z.boolean().default(false),
  /**
   * Defaulted like the review flag above, so an older bundle is still legal and
   * restores with ticks clearing after a bulk action — the module's default.
   */
  keepSelectionAfterBulkAction: z.boolean().default(false),
  /** Defaulted to on, the module's default: an older bundle restores drafts kept. */
  keepNewEntryDraft: z.boolean().default(true),
  /**
   * The two Topics settings, defaulted for the same reason as everything above:
   * a bundle written before Topics existed is still a legal file and restores
   * with body matching off and the standard fortnight gap — exactly what the
   * module does when neither setting has ever been saved.
   *
   * They travel because they are reading preferences rather than machine facts,
   * the same test `handwritingSize` passes and `contentTextureId` fails.
   */
  topicMatchBody: z.boolean().default(false),
  topicEpisodeGapDays: z.number().int().min(1).max(365).default(14),
  /**
   * Nullable and defaulted for the same reason as the two above. `null` means
   * "follow the theme's ink", which is what an older bundle restores to.
   *
   * There is deliberately NO `contentTextureId` beside this, and no
   * `contentTextureOpacity` either. The pointer is a row id in *this* install's
   * app texture library, and the library is not part of a journal metadata
   * backup — restoring it on another machine would point the Content field at
   * an unrelated picture, or at nothing. The strength goes with it, because it
   * only means something alongside a picture: restoring a strength for a
   * texture that didn't travel would tune nothing. Same rule the photo root
   * follows — machine facts don't travel, reading preferences do.
   */
  contentTextColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, "Expected a #RRGGBB colour.")
    .nullish(),
  /**
   * The Content field's face and size with Handwriting off.
   *
   * These travel, where the texture settings above do not, by the rule this
   * schema already follows: a face and a size are reading preferences about
   * one field, like the handwriting size, while a texture pointer is a row id
   * in one install's library. Nothing about a font is machine-specific — all
   * seven faces ship with the app.
   *
   * The face is an open string here rather than a `z.enum` of `FONT_KEYS`: a
   * bundle naming a face this build doesn't load must still be a legal file,
   * and `resolveJournalPreferences` already discards an unrecognised key on
   * read. Validating it twice would turn a restorable backup into a parse
   * error over a font.
   */
  contentFont: z.string().nullish(),
  /**
   * Defaulted like `handwritingSize` above, and for the same reason: a bundle
   * written before this preference existed is still a legal file and restores
   * at 14px, which is what the field used then.
   *
   * Required on `z.output` — a defaulted field is always present once parsed —
   * so a hand-written bundle object in a test carries it even though a JSON
   * backup on disk need not.
   */
  contentFontSize: z.enum(["sm", "base", "lg", "xl", "2xl"]).default("sm"),
});

/**
 * The whole file.
 *
 * Every list defaults to empty, so a hand-trimmed backup holding only, say,
 * categories is still a legal bundle and restores just those. `preferences` is
 * optional for the same reason.
 */
export const journalMetadataBundleSchema = z.object({
  format: z.literal(JOURNAL_METADATA_FORMAT, {
    message: "That file isn't a My Journal metadata backup.",
  }),
  version: z
    .number()
    .int()
    .positive()
    .max(JOURNAL_METADATA_FORMAT_VERSION, {
      message: "That backup was made by a newer version of MyHomeBase.",
    }),
  /** When the export ran, ISO-8601. Display only — nothing branches on it. */
  exportedAt: z.string().default(""),
  categories: z.array(metadataTaxonomySchema).default([]),
  tags: z.array(metadataTaxonomySchema).default([]),
  templates: z.array(metadataTemplateSchema).default([]),
  filters: z.array(metadataFilterSchema).default([]),
  /**
   * Migration 0177. Defaulted like every other list, so a bundle exported before
   * combos existed restores as it always did and the format version stays at 1 —
   * the documented rule above: adding an optional field needs no bump.
   */
  combos: z.array(metadataComboSchema).default([]),
  /** Migration 0197. Defaulted like `combos`, so the format version stays at 1. */
  comboGroups: z.array(metadataComboGroupSchema).default([]),
  /** Migration 0189. Defaulted like `combos`, so the format version stays at 1. */
  persons: z.array(metadataPersonSchema).default([]),
  preferences: metadataPreferencesSchema.nullish(),
});

export type JournalMetadataBundle = z.output<typeof journalMetadataBundleSchema>;

/**
 * Parses untrusted text (an uploaded file) into a bundle.
 *
 * Strict, unlike `parseStoredJournalFilter` and friends — those tolerate rot
 * because the alternative is a 500 on a screen the reader can still otherwise
 * use. Here the input is a file someone just chose, and silently restoring three
 * of their forty tags because the rest didn't parse is worse than refusing the
 * file and saying why.
 */
export function parseMetadataBundle(fileText: string): JournalMetadataBundle {
  let raw: unknown;
  try {
    raw = JSON.parse(fileText);
  } catch {
    throw new Error("That file isn't valid JSON.");
  }
  return journalMetadataBundleSchema.parse(raw);
}

// --- Export ------------------------------------------------------------------

/** `journal-metadata-YYYY-MM-DD.json`, matching `favPhotoArchiveName`'s style. */
export function metadataExportFileName(today: Date): string {
  return `journal-metadata-${toIsoDateLocal(today)}.json`;
}

/**
 * Reads every piece of journal metadata into one bundle.
 *
 * Icons are fetched one at a time via `getCategoryIcon`/`getTagIcon` — the list
 * calls deliberately don't carry bytes (see `JournalCategory.iconMimeType`), and
 * this is the one caller that wants them all. That's N+1 queries against a table
 * of at most a few hundred rows, on an explicit button press; a bulk read would
 * be a new repository method existing only for this.
 *
 * `preferences` is passed in rather than read here because they live in
 * sys_module_settings, not the jrn_ tables, and this module has no business
 * knowing the journal's module id.
 */
export function buildMetadataBundle(
  repo: JournalRepository,
  preferences: JournalPreferences,
  now: Date = new Date(),
  /**
   * Persons live behind their own port (migration 0189). Optional so a caller
   * that has none — the older tests — still builds a legal bundle, with no persons.
   */
  personRepo?: JournalPersonRepository,
): JournalMetadataBundle {
  const categories = repo.listCategories().map((category) => ({
    name: category.name,
    description: category.description,
    icon: toMetadataIcon(category.iconMimeType ? repo.getCategoryIcon(category.name) : undefined),
  }));

  const tags = repo.listTags().map((tag) => ({
    name: tag.name,
    description: tag.description,
    icon: toMetadataIcon(tag.iconMimeType ? repo.getTagIcon(tag.name) : undefined),
  }));

  const templates = repo.listPrefillTemplates().map((template) => ({
    name: template.name,
    description: template.description,
    isEnabled: template.isEnabled,
    fields: template.fields,
    // Guarded by `iconMimeType` so the blob read only happens for the templates
    // that have one — the same shape the two taxonomy lists above use, and the
    // reason the domain type carries presence rather than bytes.
    icon: toMetadataIcon(
      template.iconMimeType ? repo.getPrefillTemplateIcon(template.id) : undefined,
    ),
  }));

  const combos = repo.listTaxonomyCombos().map((combo) => ({
    name: combo.name,
    description: combo.description,
    categories: combo.categories,
    tags: combo.tags,
    group: combo.group?.name ?? null,
  }));

  const comboGroups = repo.listTaxonomyComboGroups().map((group) => ({
    name: group.name,
    description: group.description,
    icon: toMetadataIcon(group.iconMimeType ? repo.getTaxonomyComboGroupIcon(group.id) : undefined),
  }));

  const filters = repo.listFilters().map((saved) => ({
    name: saved.name,
    category: saved.category,
    description: saved.description,
    filter: saved.filter,
  }));

  const persons = (personRepo?.listPersons() ?? []).map((person) => ({
    displayName: person.displayName,
    firstName: person.firstName,
    lastName: person.lastName,
    dateOfBirth: person.dateOfBirth,
    description: person.description,
    entries: personRepo ? personRepo.listEntryLinksForPerson(person.id) : [],
  }));

  return {
    format: JOURNAL_METADATA_FORMAT,
    version: JOURNAL_METADATA_FORMAT_VERSION,
    exportedAt: now.toISOString(),
    categories,
    tags,
    templates,
    filters,
    combos,
    comboGroups,
    persons,
    preferences: {
      defaultLocation: preferences.defaultLocation,
      temperatureUnit: preferences.temperatureUnit,
      photoRoot: preferences.photoRoot,
      handwritingSize: preferences.handwritingSize,
      reviewBeforeCalendarImport: preferences.reviewBeforeCalendarImport,
      keepSelectionAfterBulkAction: preferences.keepSelectionAfterBulkAction,
      keepNewEntryDraft: preferences.keepNewEntryDraft,
      topicMatchBody: preferences.topicMatchBody,
      topicEpisodeGapDays: preferences.topicEpisodeGapDays,
      contentTextColor: preferences.contentTextColor,
      contentFont: preferences.contentFont,
      contentFontSize: preferences.contentFontSize,
    },
  };
}

/** Icon bytes → the bundle's inline form. `undefined` becomes `null`. */
function toMetadataIcon(
  icon: { data: Buffer; mimeType: string } | undefined,
): JournalMetadataIcon | null {
  if (!icon) return null;
  // The stored mime type came through `decodeImageUpload` on the way in, so it is
  // already one of the allowed four. Narrowed rather than re-validated, because a
  // row that somehow holds something else should not fail the whole backup.
  const mimeType = IMAGE_UPLOAD_MIME_TYPES.find((allowed) => allowed === icon.mimeType);
  if (!mimeType) return null;
  return { mimeType, base64: icon.data.toString("base64") };
}

/** Serializes a bundle to the bytes the download route returns. */
export function serializeMetadataBundle(bundle: JournalMetadataBundle): string {
  // Indented: the file is meant to be readable and diffable, and gzip over the
  // wire makes the whitespace close to free.
  return JSON.stringify(bundle, null, 2);
}

// --- Restore -----------------------------------------------------------------

/** What restoring one named thing will do to what's already stored. */
export type JournalMetadataAction = "create" | "update";

/** One row of the restore plan, as listed in the confirmation dialog. */
export interface JournalMetadataPlanRow {
  kind: "category" | "tag" | "template" | "filter" | "comboGroup" | "combo" | "person";
  name: string;
  action: JournalMetadataAction;
  /** True when this row will replace an icon the stored item already has. */
  replacesIcon?: boolean;
}

/**
 * What a restore would do, without writing anything.
 *
 * Mirrors `JournalImportPlan`'s counts so the Meta Data screen's confirmation
 * dialog can reuse the shape the CSV import's dialog already uses. There is no
 * `skipCount`: the merge rule is "file wins, nothing deleted", so every row in
 * the file is either a create or an update — nothing is passed over.
 */
export interface JournalMetadataPlan {
  rows: JournalMetadataPlanRow[];
  createCount: number;
  updateCount: number;
  /** How many updates replace an existing icon — the one destructive-ish bit. */
  iconReplaceCount: number;
  /** True when the bundle carries preferences that will be applied. */
  appliesPreferences: boolean;
  /**
   * True when the bundle carries a non-empty `photoRoot` that will be ignored.
   * Surfaced so the dialog can say so rather than leaving the reader to wonder
   * why their photo path didn't come across.
   */
  skipsPhotoRoot: boolean;
}

/**
 * Works out what `applyMetadataImport` would change.
 *
 * Both functions derive their decisions from the same lookups, so the list shown
 * in the dialog cannot drift from what the restore then does — the same reason
 * `walkJournalCsv` backs both the CSV plan and the CSV import.
 */
export function planMetadataImport(
  repo: JournalRepository,
  bundle: JournalMetadataBundle,
  /** Optional, as on `buildMetadataBundle`; without it the bundle's persons are not planned. */
  personRepo?: JournalPersonRepository,
): JournalMetadataPlan {
  const rows: JournalMetadataPlanRow[] = [];

  for (const category of bundle.categories) {
    const stored = repo.getCategoryByName(category.name);
    rows.push({
      kind: "category",
      name: category.name,
      action: stored ? "update" : "create",
      replacesIcon: Boolean(stored?.iconMimeType && category.icon),
    });
  }

  for (const tag of bundle.tags) {
    const stored = repo.getTagByName(tag.name);
    rows.push({
      kind: "tag",
      name: tag.name,
      action: stored ? "update" : "create",
      replacesIcon: Boolean(stored?.iconMimeType && tag.icon),
    });
  }

  for (const template of bundle.templates) {
    const stored = repo.getPrefillTemplateByName(template.name);
    rows.push({
      kind: "template",
      name: template.name,
      action: stored ? "update" : "create",
      // Templates carry icons from migration 0176, so they join the
      // icon-replacement count the dialog warns about.
      replacesIcon: Boolean(stored?.iconMimeType && template.icon),
    });
  }

  // Filters have no get-by-name on the repository (`saveFilter` is an upsert on a
  // UNIQUE name), so the stored list is read once and matched here rather than
  // adding a method used only by this plan.
  const storedFilterNames = new Set(repo.listFilters().map((saved) => saved.name));
  for (const filter of bundle.filters) {
    rows.push({
      kind: "filter",
      name: filter.name,
      action: storedFilterNames.has(filter.name) ? "update" : "create",
    });
  }

  for (const group of bundle.comboGroups) {
    const stored = repo.getTaxonomyComboGroupByName(group.name);
    rows.push({
      kind: "comboGroup",
      name: group.name,
      action: stored ? "update" : "create",
      replacesIcon: Boolean(stored?.iconMimeType && group.icon),
    });
  }

  for (const combo of bundle.combos) {
    rows.push({
      kind: "combo",
      name: combo.name,
      action: repo.getTaxonomyComboByName(combo.name) ? "update" : "create",
    });
  }

  if (personRepo) {
    for (const person of bundle.persons) {
      rows.push({
        kind: "person",
        name: person.displayName,
        action: personRepo.getPersonByDisplayName(person.displayName) ? "update" : "create",
      });
    }
  }

  return {
    rows,
    createCount: rows.filter((row) => row.action === "create").length,
    updateCount: rows.filter((row) => row.action === "update").length,
    iconReplaceCount: rows.filter((row) => row.replacesIcon).length,
    appliesPreferences: Boolean(bundle.preferences),
    skipsPhotoRoot: (bundle.preferences?.photoRoot ?? "").trim() !== "",
  };
}

/**
 * The preference entries a restore should write, or `[]` when the bundle has
 * none.
 *
 * Returned for the caller to hand to `saveModuleSettingsPartial` rather than
 * written here, because settings live outside the journal repository. Partial on
 * purpose: it leaves the stored `photo_root` row untouched, which is exactly the
 * "exported but never applied" rule, with no need to read the old value first.
 *
 * A cleared default location writes nothing rather than removing the stored one.
 * Restoring is additive everywhere else, and "the backup had no default
 * location" is far more likely to mean the reader never set one than to mean
 * they want this machine's cleared.
 */
export function metadataPreferenceEntries(
  bundle: JournalMetadataBundle,
): { key: string; value: string }[] {
  const preferences = bundle.preferences;
  if (!preferences) return [];

  // Annotated, not inferred: `temperatureUnit` is a literal union, so an inferred
  // array type would narrow `value` to "celsius" | "fahrenheit" and reject every
  // `String(...)` pushed below.
  const entries: { key: string; value: string }[] = [
    { key: "temperature_unit", value: preferences.temperatureUnit },
    // Restored like the unit, not skipped like the photo root: the photo root is
    // machine-specific (a NAS volume path means nothing on a Windows box), while
    // a type size is a reading preference that travels with the journal. The
    // schema defaults it, so a pre-existing bundle restores the floor.
    { key: "handwriting_size", value: preferences.handwritingSize },
    // Travels with the journal for the same reason the size does — it is a
    // working preference, not a machine fact. Written at both values so a
    // restore can turn it back off; see `journalPreferencesToEntries`.
    {
      key: "review_before_calendar_import",
      value: preferences.reviewBeforeCalendarImport ? "true" : "false",
    },
    // Same rule as the review flag: a working preference, written at both values.
    {
      key: "keep_selection_after_bulk_action",
      value: preferences.keepSelectionAfterBulkAction ? "true" : "false",
    },
    // Same rule again; here "false" is the value that matters, since on is the default.
    { key: "keep_new_entry_draft", value: preferences.keepNewEntryDraft ? "true" : "false" },
    // Both written at every value, for the same reason the review flag is: a
    // restore has to be able to turn body matching back off and to put the
    // episode gap back to the default, not merely to raise them.
    { key: "topic_match_body", value: preferences.topicMatchBody ? "true" : "false" },
    { key: "topic_episode_gap_days", value: String(preferences.topicEpisodeGapDays) },
  ];

  // Omitted when unset rather than written blank -- the settings schema rejects
  // an empty value, and an absent row is what "use the theme's ink" means. So a
  // bundle with no colour leaves this machine's own choice alone, which is the
  // additive rule the rest of this function follows.
  if (preferences.contentTextColor) {
    entries.push({ key: "content_text_color", value: preferences.contentTextColor });
  }

  // The size is always written -- it has no "unset" member, and the schema
  // defaults it, so a bundle predating this preference restores 14px. The face
  // is omitted when unset, like the colour: an absent row means "follow the
  // theme", and a blank value is rejected.
  entries.push({ key: "content_font_size", value: preferences.contentFontSize });
  if (preferences.contentFont) {
    entries.push({ key: "content_font", value: preferences.contentFont });
  }

  const location = preferences.defaultLocation;
  if (location) {
    entries.push(
      { key: "default_latitude", value: String(location.latitude) },
      { key: "default_longitude", value: String(location.longitude) },
    );
    // Same rule as `journalPreferencesToEntries`: the settings schema rejects an
    // empty value, so a blank name is omitted rather than stored as "".
    if (location.name.trim() !== "") {
      entries.push({ key: "default_location_name", value: location.name.trim() });
    }
  }

  return entries;
}

/** What a restore actually changed. */
export interface JournalMetadataRestoreSummary {
  categoryCount: number;
  tagCount: number;
  templateCount: number;
  filterCount: number;
  comboCount: number;
  /** Combo groups created or updated (migration 0197). */
  comboGroupCount: number;
  /** Persons created or updated (migration 0189). */
  personCount: number;
  /** Person links re-attached — the id was a live entry on the same date. */
  personLinkCount: number;
  /** Person links skipped — no live entry at that id on that date. */
  personLinkSkippedCount: number;
  iconCount: number;
  /** Preference entries the caller still needs to persist. Possibly empty. */
  preferenceEntries: { key: string; value: string }[];
}

/**
 * Writes a bundle into the journal: "file wins, nothing deleted".
 *
 * An existing category or tag keeps its entry links but takes the file's
 * description and icon. A name the file doesn't mention is left completely
 * alone — this restores a backup over the top of whatever is there, it does not
 * make the module identical to the backup. Deleting the difference would detach
 * categories from every entry that used them, which is not what a button called
 * "restore" should be able to do.
 *
 * Each item is written on its own rather than in one big transaction. The
 * repository's upserts are individually atomic, and a bundle of a few hundred
 * small writes that fails halfway leaves a partial restore the reader can simply
 * run again — the merge is idempotent, so re-running finishes the job.
 */
export function applyMetadataImport(
  repo: JournalRepository,
  bundle: JournalMetadataBundle,
  /** Optional, as on `buildMetadataBundle`; without it the bundle's persons are ignored. */
  personRepo?: JournalPersonRepository,
): JournalMetadataRestoreSummary {
  let iconCount = 0;

  for (const category of bundle.categories) {
    repo.upsertCategory({ name: category.name, description: category.description });
    if (category.icon) {
      repo.setCategoryIcon(category.name, decodeMetadataIcon(category.icon, category.name));
      iconCount += 1;
    }
  }

  for (const tag of bundle.tags) {
    repo.upsertTag({ name: tag.name, description: tag.description });
    if (tag.icon) {
      repo.setTagIcon(tag.name, decodeMetadataIcon(tag.icon, tag.name));
      iconCount += 1;
    }
  }

  for (const template of bundle.templates) {
    // Carry the stored id so an existing name is updated rather than colliding
    // with the table's UNIQUE (name).
    const stored = repo.getPrefillTemplateByName(template.name);
    const saved = repo.savePrefillTemplate({
      id: stored?.id,
      name: template.name,
      description: template.description,
      isEnabled: template.isEnabled,
      fields: template.fields,
    });
    // Written after the row exists, since the icon is keyed by id — unlike the
    // taxonomy icons above, which are keyed by the name the upsert just wrote.
    if (template.icon) {
      repo.setPrefillTemplateIcon(saved.id, decodeMetadataIcon(template.icon, template.name));
      iconCount += 1;
    }
  }

  for (const filter of bundle.filters) {
    // `saveFilter` is itself an upsert by name, so no id is needed. The category
    // and description ride along: a restore that dropped them would quietly
    // un-file every filter it touched.
    repo.saveFilter({
      name: filter.name,
      category: filter.category,
      description: filter.description,
      filter: filter.filter,
    });
  }

  // Groups before combos, so a combo naming a group finds it (migration 0197).
  for (const group of bundle.comboGroups) {
    const stored = repo.getTaxonomyComboGroupByName(group.name);
    const saved = repo.saveTaxonomyComboGroup({
      id: stored?.id,
      name: group.name,
      description: group.description,
    });
    if (group.icon) {
      repo.setTaxonomyComboGroupIcon(saved.id, decodeMetadataIcon(group.icon, group.name));
      iconCount += 1;
    }
  }

  for (const combo of bundle.combos) {
    // Carry the stored id so an existing name is updated rather than colliding
    // with the table's UNIQUE (name) — the same rule the templates above follow.
    const stored = repo.getTaxonomyComboByName(combo.name);
    repo.saveTaxonomyCombo({
      id: stored?.id,
      name: combo.name,
      description: combo.description,
      categories: combo.categories,
      tags: combo.tags,
      groupId: resolveComboGroupId(repo, combo.group),
    });
  }

  const personOutcome = personRepo
    ? applyPersonsImport(personRepo, bundle.persons)
    : { personCount: 0, personLinkCount: 0, personLinkSkippedCount: 0 };

  return {
    categoryCount: bundle.categories.length,
    tagCount: bundle.tags.length,
    templateCount: bundle.templates.length,
    filterCount: bundle.filters.length,
    comboCount: bundle.combos.length,
    comboGroupCount: bundle.comboGroups.length,
    ...personOutcome,
    iconCount,
    preferenceEntries: metadataPreferenceEntries(bundle),
  };
}

/**
 * A bundle combo's `group` → the `groupId` to save. Missing key → `undefined`
 * (keep the stored group); `null` → Ungrouped; a name → that group's id. A name
 * this install doesn't hold (a hand-edited file) is refused rather than silently
 * ungrouping the combo.
 */
function resolveComboGroupId(
  repo: JournalRepository,
  groupName: string | null | undefined,
): number | null | undefined {
  if (groupName === undefined || groupName === null) return groupName;
  const group = repo.getTaxonomyComboGroupByName(groupName);
  if (!group) {
    throw new Error(`A combo names the group "${groupName}", which the backup doesn't contain.`);
  }
  return group.id;
}

/**
 * Restores the bundle's persons: "file wins, nothing deleted", like everything
 * else here. A stored person with the same display name takes the file's fields
 * (and keeps its headshot); links are added, never removed, and only where the id
 * is a live entry on the date the backup recorded.
 *
 * Fields go through `savePersonSchema` — the bundle is a text file a reader can
 * edit, so a malformed date of birth is refused here, naming the person.
 */
function applyPersonsImport(
  personRepo: JournalPersonRepository,
  persons: JournalMetadataBundle["persons"],
): { personCount: number; personLinkCount: number; personLinkSkippedCount: number } {
  let personLinkCount = 0;
  let personLinkSkippedCount = 0;

  for (const person of persons) {
    const parsed = savePersonSchema.safeParse({
      firstName: person.firstName,
      lastName: person.lastName,
      displayName: person.displayName,
      dateOfBirth: person.dateOfBirth,
      description: person.description,
    });
    if (!parsed.success) {
      const reason = parsed.error.issues[0]?.message ?? "it could not be read";
      throw new Error(`The person "${person.displayName}" was rejected — ${reason}`);
    }
    const stored = personRepo.getPersonByDisplayName(person.displayName);
    const saved = stored
      ? personRepo.updatePerson(stored.id, parsed.data)
      : personRepo.createPerson(parsed.data);

    const linkableIds = person.entries
      .filter((link) => personRepo.getEntryDate(link.entryId) === link.entryDate)
      .map((link) => link.entryId);
    personLinkSkippedCount += person.entries.length - linkableIds.length;
    if (linkableIds.length > 0) {
      personLinkCount += personRepo.linkPersonToEntries(saved.id, linkableIds);
    }
  }

  return { personCount: persons.length, personLinkCount, personLinkSkippedCount };
}

/**
 * Decodes one inline icon back to bytes, through the same gate an uploaded file
 * goes through.
 *
 * Re-validated rather than trusted: a metadata bundle is a text file a reader can
 * edit, and these bytes end up in a BLOB this app serves back from its own
 * origin. `decodeImageUpload` is what enforces the PNG/JPEG/WebP/GIF allowlist
 * (no SVG — it can carry script) and the size cap. The name is folded into the
 * error so a 400 names the tag that broke, not just "an image".
 */
function decodeMetadataIcon(icon: JournalMetadataIcon, name: string) {
  try {
    return decodeImageUpload(
      { mimeType: icon.mimeType, base64Data: icon.base64 },
      MAX_JOURNAL_ICON_BYTES,
    );
  } catch (error) {
    const reason = error instanceof Error ? error.message : "it could not be read";
    throw new Error(`The icon for "${name}" was rejected — ${reason}`);
  }
}
