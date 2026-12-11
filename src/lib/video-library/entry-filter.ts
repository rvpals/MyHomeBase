// Pure: no I/O. Covers what a Library Entries filter is, how it reads in English, and
// whether a video matches it. Library Entries is a Video Library screen modelled on
// Journal's Entries.
//
// The shape is Journal's (src/lib/journal/filters.ts): one level of AND/OR groups, each
// holding conditions joined by its own AND/OR. That is enough for "(A or B) and C"
// without becoming an arbitrary tree.
//
// The engine is not Journal's. Journal compiles its tree to SQL because it caps each
// read at 500 rows. The Video Library has no cap: Home already reads the whole library
// on every render. So a filter is matched in memory, here, against the `Video`s the
// repository returns. That gives one engine, unit-tested through the fakes, and no SQL
// built from input at all. Revisit if the library ever grows past a few thousand videos.
//
// A half-built condition (field chosen, value still empty) is DROPPED, not treated as
// true or false, so the builder doesn't empty the list while someone is still typing.
// That is the same courtesy Journal's compiler extends.

import { z } from "zod";
import { VIDEO_LANGUAGES, VIDEO_LANGUAGE_LABELS } from "./schema";
import type { Video } from "./types";

// ---------------------------------------------------------------------------
// Fields and operators
// ---------------------------------------------------------------------------

export const VIDEO_FILTER_FIELDS = [
  "title",
  "code",
  "description",
  "text",
  "note",
  "category",
  "tag",
  "actor",
  "language",
  "vr",
  "captions",
  "favorite",
  "thumbnail",
  "rating",
  "length",
  "created",
  "updated",
] as const;
export type VideoFilterField = (typeof VIDEO_FILTER_FIELDS)[number];

export const VIDEO_FILTER_OPERATORS = [
  "contains",
  "notContains",
  "equals",
  "greaterThan",
  "lessThan",
  "atLeast",
  "atMost",
  "between",
  "hasAny",
  "hasNone",
  "is",
  "isEmpty",
  "isNotEmpty",
] as const;
export type VideoFilterOperator = (typeof VIDEO_FILTER_OPERATORS)[number];

export type VideoFilterJoin = "AND" | "OR";

/** How a field is tested, which decides its operators, its value box and its wording. */
export type VideoFilterFieldKind = "text" | "list" | "boolean" | "number" | "date";

const FIELD_KINDS: Record<VideoFilterField, VideoFilterFieldKind> = {
  title: "text",
  code: "text",
  description: "text",
  text: "text",
  note: "text",
  category: "list",
  tag: "list",
  actor: "list",
  language: "list",
  vr: "boolean",
  captions: "boolean",
  favorite: "boolean",
  thumbnail: "boolean",
  rating: "number",
  length: "number",
  created: "date",
  updated: "date",
};

export function videoFilterFieldKind(field: VideoFilterField): VideoFilterFieldKind {
  return FIELD_KINDS[field];
}

const NUMBER_OPERATORS: VideoFilterOperator[] = ["equals", "greaterThan", "lessThan", "atLeast", "atMost", "between"];

/** Which operators each field accepts. The builder reads this to fill its dropdowns. */
export const VIDEO_FILTER_OPERATORS_BY_FIELD: Record<VideoFilterField, VideoFilterOperator[]> = {
  title: ["contains", "notContains", "equals", "isEmpty", "isNotEmpty"],
  code: ["contains", "notContains", "equals", "isEmpty", "isNotEmpty"],
  description: ["contains", "notContains", "equals", "isEmpty", "isNotEmpty"],
  // Several fields at once, so "is" and "is empty" would mean nothing.
  text: ["contains", "notContains"],
  note: ["contains", "notContains", "equals", "isEmpty", "isNotEmpty"],
  // Multi-valued: a video carries a LIST of categories, so "any of" and "none of" are
  // the useful tests, and "is empty" finds the videos nobody filed.
  category: ["hasAny", "hasNone", "isEmpty", "isNotEmpty"],
  tag: ["hasAny", "hasNone", "isEmpty", "isNotEmpty"],
  actor: ["hasAny", "hasNone", "isEmpty", "isNotEmpty"],
  // One value per video, but "is any of Japanese, Chinese" is still the natural test.
  language: ["hasAny", "hasNone"],
  vr: ["is"],
  captions: ["is"],
  favorite: ["is"],
  thumbnail: ["is"],
  rating: NUMBER_OPERATORS,
  length: NUMBER_OPERATORS,
  created: NUMBER_OPERATORS,
  updated: NUMBER_OPERATORS,
};

/** Labels for the builder's dropdowns and for `describeVideoFilter`. */
export const VIDEO_FILTER_FIELD_LABELS: Record<VideoFilterField, string> = {
  title: "Title",
  code: "Video ID",
  description: "Description",
  text: "Any text",
  note: "Personal note",
  category: "Category",
  tag: "Tag",
  actor: "Actor",
  language: "Language",
  vr: "VR",
  captions: "Captions",
  favorite: "Favorite",
  thumbnail: "Has thumbnail",
  rating: "Rating",
  length: "Length (minutes)",
  created: "Filed",
  updated: "Updated",
};

const OPERATOR_LABELS: Record<VideoFilterOperator, string> = {
  contains: "contains",
  notContains: "does not contain",
  equals: "is",
  greaterThan: "is more than",
  lessThan: "is less than",
  atLeast: "is at least",
  atMost: "is at most",
  between: "is between",
  hasAny: "is any of",
  hasNone: "is none of",
  is: "is",
  isEmpty: "is empty",
  isNotEmpty: "is not empty",
};

/** Dates read as dates: "is after", not "is more than". */
const DATE_OPERATOR_LABELS: Partial<Record<VideoFilterOperator, string>> = {
  equals: "is on",
  greaterThan: "is after",
  lessThan: "is before",
  atLeast: "is on or after",
  atMost: "is on or before",
};

/** The operator as this field reads it, for the builder and the description. */
export function videoFilterOperatorLabel(field: VideoFilterField, operator: VideoFilterOperator): string {
  if (FIELD_KINDS[field] === "date") return DATE_OPERATOR_LABELS[operator] ?? OPERATOR_LABELS[operator];
  return OPERATOR_LABELS[operator];
}

/** How many values an operator takes, for the builder's value boxes. */
export function videoFilterOperatorArity(operator: VideoFilterOperator): "none" | "one" | "two" | "list" {
  if (operator === "isEmpty" || operator === "isNotEmpty") return "none";
  if (operator === "between") return "two";
  if (operator === "hasAny" || operator === "hasNone") return "list";
  return "one";
}

// ---------------------------------------------------------------------------
// The tree, and its zod schema
// ---------------------------------------------------------------------------

/**
 * One test against one field. Which of `value` / `valueTo` / `values` is read depends on
 * the operator: `between` takes both bounds, the list operators take `values`, the empty
 * tests take none, and everything else takes `value`. Booleans use "true"/"false".
 *
 * One flat shape rather than a union per operator, because the builder swaps operators
 * on a half-filled row and a union would make it throw away what was typed.
 */
export interface VideoFilterCondition {
  field: VideoFilterField;
  operator: VideoFilterOperator;
  value?: string;
  valueTo?: string;
  values?: string[];
}

export interface VideoFilterGroup {
  join: VideoFilterJoin;
  conditions: VideoFilterCondition[];
}

export interface VideoEntryFilter {
  /** How the groups combine with each other. */
  join: VideoFilterJoin;
  groups: VideoFilterGroup[];
}

const joinSchema = z.enum(["AND", "OR"]);

export const videoFilterConditionSchema = z.object({
  field: z.enum(VIDEO_FILTER_FIELDS),
  operator: z.enum(VIDEO_FILTER_OPERATORS),
  value: z.string().max(500).optional(),
  valueTo: z.string().max(500).optional(),
  values: z.array(z.string().max(200)).max(100).optional(),
});

export const videoFilterGroupSchema = z.object({
  join: joinSchema.default("AND"),
  conditions: z.array(videoFilterConditionSchema).max(50).default([]),
});

export const videoEntryFilterSchema = z.object({
  join: joinSchema.default("AND"),
  groups: z.array(videoFilterGroupSchema).max(20).default([]),
});

export type VideoEntryFilterInput = z.input<typeof videoEntryFilterSchema>;

/** An empty filter, for a builder opening on "new". */
export function emptyVideoFilter(): VideoEntryFilter {
  return { join: "AND", groups: [{ join: "AND", conditions: [] }] };
}

/**
 * Reads a stored `filter_json` back, forgivingly, the way `parseStoredJournalFilter`
 * does. Unreadable JSON is an empty filter, not a thrown error, so one bad row can't
 * take down the screen. In a partly valid tree, each condition that fails the schema is
 * dropped and the rest are kept.
 */
export function parseStoredVideoFilter(json: string): VideoEntryFilter {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return { join: "AND", groups: [] };
  }
  const whole = videoEntryFilterSchema.safeParse(raw);
  if (whole.success) return whole.data;
  if (!raw || typeof raw !== "object" || !Array.isArray((raw as { groups?: unknown }).groups)) {
    return { join: "AND", groups: [] };
  }
  const candidate = raw as { join?: unknown; groups: unknown[] };
  const groups: VideoFilterGroup[] = candidate.groups.flatMap((group): VideoFilterGroup[] => {
    if (!group || typeof group !== "object") return [];
    const shape = group as { join?: unknown; conditions?: unknown };
    const conditions = Array.isArray(shape.conditions)
      ? shape.conditions.flatMap((item) => {
          const parsed = videoFilterConditionSchema.safeParse(item);
          return parsed.success ? [parsed.data] : [];
        })
      : [];
    return conditions.length > 0 ? [{ join: shape.join === "OR" ? "OR" : "AND", conditions }] : [];
  });
  return { join: candidate.join === "OR" ? "OR" : "AND", groups };
}

// ---------------------------------------------------------------------------
// Matching
// ---------------------------------------------------------------------------

function lower(text: string): string {
  return text.toLowerCase();
}

function cleanValues(values: string[] | undefined): string[] {
  return (values ?? []).map((value) => value.trim()).filter((value) => value !== "");
}

/** A field's text, for the text tests. `text` searches everything a reader would call text. */
function textOf(video: Video, field: VideoFilterField): string {
  switch (field) {
    case "title":
      return video.title;
    case "code":
      return video.videoCode;
    case "description":
      return video.description;
    case "note":
      return video.personalNote;
    case "text":
      return [video.videoCode, video.title, video.description, video.personalNote, ...video.actors].join("\n");
    default:
      return "";
  }
}

/** A list field's names. Language reads as both its code and its label, so either matches. */
function namesOf(video: Video, field: VideoFilterField): string[] {
  switch (field) {
    case "category":
      return video.categories;
    case "tag":
      return video.tags;
    case "actor":
      return video.actors;
    case "language":
      return [video.language, VIDEO_LANGUAGE_LABELS[video.language] ?? video.language];
    default:
      return [];
  }
}

function flagOf(video: Video, field: VideoFilterField): boolean {
  switch (field) {
    case "vr":
      return video.isVr;
    case "captions":
      return video.hasCaptions;
    case "favorite":
      return video.isFavorite;
    case "thumbnail":
      return video.hasThumbnail;
    default:
      return false;
  }
}

/**
 * A number or date field as a comparable value. Length is in whole minutes, rounded
 * down, so "length = 90" matches 90:00 to 90:59. Dates are the YYYY-MM-DD prefix, which
 * sorts chronologically as text.
 */
function comparableOf(video: Video, field: VideoFilterField): number | string {
  switch (field) {
    case "rating":
      return video.personalRating;
    case "length":
      return Math.floor(video.durationSeconds / 60);
    case "created":
      return video.createdAt.slice(0, 10);
    case "updated":
      return video.updatedAt.slice(0, 10);
    default:
      return 0;
  }
}

/** A typed bound as the field's comparable kind, or undefined when it can't be one. */
function boundOf(field: VideoFilterField, raw: string | undefined): number | string | undefined {
  const text = (raw ?? "").trim();
  if (text === "") return undefined;
  if (FIELD_KINDS[field] === "date") return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : undefined;
  const number = Number(text);
  return Number.isFinite(number) ? number : undefined;
}

/**
 * True when the condition can't apply: an unknown field, an operator the field doesn't
 * take, or a missing value. Such a condition is dropped, never counted as a match or a
 * miss.
 */
function evaluateCondition(video: Video, condition: VideoFilterCondition): boolean | undefined {
  const kind = FIELD_KINDS[condition.field];
  if (!kind || !VIDEO_FILTER_OPERATORS_BY_FIELD[condition.field].includes(condition.operator)) return undefined;
  const { field, operator } = condition;

  if (kind === "boolean") {
    // Only an explicit "false" is no, matching Journal (a blank value read as yes there).
    return flagOf(video, field) === (condition.value !== "false");
  }

  if (kind === "list") {
    const names = namesOf(video, field).map(lower);
    if (operator === "isEmpty") return names.length === 0;
    if (operator === "isNotEmpty") return names.length > 0;
    const wanted = cleanValues(condition.values).map(lower);
    if (wanted.length === 0) return undefined;
    const hasAny = wanted.some((name) => names.includes(name));
    return operator === "hasNone" ? !hasAny : hasAny;
  }

  if (kind === "text") {
    const text = textOf(video, field);
    if (operator === "isEmpty") return text.trim() === "";
    if (operator === "isNotEmpty") return text.trim() !== "";
    const wanted = (condition.value ?? "").trim();
    if (wanted === "") return undefined;
    if (operator === "equals") return lower(text.trim()) === lower(wanted);
    const contains = lower(text).includes(lower(wanted));
    return operator === "notContains" ? !contains : contains;
  }

  // Number and date.
  const actual = comparableOf(video, field);
  if (operator === "between") {
    const from = boundOf(field, condition.value);
    const to = boundOf(field, condition.valueTo);
    // A half-filled range still narrows in the direction it can.
    if (from === undefined && to === undefined) return undefined;
    return (from === undefined || compare(actual, from) >= 0) && (to === undefined || compare(actual, to) <= 0);
  }
  const bound = boundOf(field, condition.value);
  if (bound === undefined) return undefined;
  const order = compare(actual, bound);
  switch (operator) {
    case "equals":
      return order === 0;
    case "greaterThan":
      return order > 0;
    case "lessThan":
      return order < 0;
    case "atLeast":
      return order >= 0;
    case "atMost":
      return order <= 0;
    default:
      return undefined;
  }
}

/** Numbers by value; dates (YYYY-MM-DD text) by character, which is chronological. */
function compare(a: number | string, b: number | string): number {
  if (typeof a === "number" && typeof b === "number") return a - b;
  const left = String(a);
  const right = String(b);
  return left < right ? -1 : left > right ? 1 : 0;
}

function combine(results: boolean[], join: VideoFilterJoin): boolean {
  return join === "OR" ? results.some(Boolean) : results.every(Boolean);
}

function evaluateGroup(video: Video, group: VideoFilterGroup): boolean | undefined {
  const results = group.conditions
    .map((condition) => evaluateCondition(video, condition))
    .filter((result): result is boolean => result !== undefined);
  return results.length === 0 ? undefined : combine(results, group.join);
}

/** Whether one video passes the filter. A filter with nothing applicable passes everything. */
export function matchesVideoFilter(video: Video, filter: VideoEntryFilter): boolean {
  const results = filter.groups
    .map((group) => evaluateGroup(video, group))
    .filter((result): result is boolean => result !== undefined);
  return results.length === 0 ? true : combine(results, filter.join);
}

/** The videos passing the filter, in the order given. */
export function filterVideos(videos: readonly Video[], filter: VideoEntryFilter): Video[] {
  return videos.filter((video) => matchesVideoFilter(video, filter));
}

/** True when nothing in the filter would narrow the list. */
export function isVideoFilterEmpty(filter: VideoEntryFilter): boolean {
  return filter.groups.every((group) => group.conditions.every(isConditionIncomplete));
}

/** Mirrors `evaluateCondition`'s "can't apply" cases, without needing a video. */
function isConditionIncomplete(condition: VideoFilterCondition): boolean {
  const kind = FIELD_KINDS[condition.field];
  if (!kind || !VIDEO_FILTER_OPERATORS_BY_FIELD[condition.field].includes(condition.operator)) return true;
  if (kind === "boolean") return false;
  const arity = videoFilterOperatorArity(condition.operator);
  if (arity === "none") return false;
  if (arity === "list") return cleanValues(condition.values).length === 0;
  if (kind === "text") return (condition.value ?? "").trim() === "";
  if (arity === "two") {
    return boundOf(condition.field, condition.value) === undefined && boundOf(condition.field, condition.valueTo) === undefined;
  }
  return boundOf(condition.field, condition.value) === undefined;
}

// ---------------------------------------------------------------------------
// The builder's rows
// ---------------------------------------------------------------------------
//
// The builder keeps each row's boxes as raw text (so typing "Drama, " isn't trimmed
// back to "Drama" mid-keystroke) and converts at Apply or Save. Both directions are here
// so the view only presents.

/** A row's boxes from a condition: one per value box the operator shows (a list is one box). */
export function videoFilterInputsFromCondition(condition: VideoFilterCondition): string[] {
  switch (videoFilterOperatorArity(condition.operator)) {
    case "none":
      return [];
    case "two":
      return [condition.value ?? "", condition.valueTo ?? ""];
    case "list":
      return [(condition.values ?? []).join(", ")];
    default:
      return [condition.value ?? ""];
  }
}

/** A condition from a row's boxes. A list box is split on commas. */
export function videoFilterConditionFromInputs(
  field: VideoFilterField,
  operator: VideoFilterOperator,
  inputs: readonly string[],
): VideoFilterCondition {
  switch (videoFilterOperatorArity(operator)) {
    case "none":
      return { field, operator };
    case "two":
      return { field, operator, value: (inputs[0] ?? "").trim(), valueTo: (inputs[1] ?? "").trim() };
    case "list":
      return { field, operator, values: cleanValues((inputs[0] ?? "").split(",")) };
    default:
      return { field, operator, value: (inputs[0] ?? "").trim() };
  }
}

/**
 * The operator a row keeps when its field changes: the same one if the new field takes
 * it, else the new field's first. So switching Title to Description keeps "contains".
 */
export function videoFilterOperatorForField(field: VideoFilterField, current: VideoFilterOperator): VideoFilterOperator {
  const allowed = VIDEO_FILTER_OPERATORS_BY_FIELD[field];
  return allowed.includes(current) ? current : allowed[0];
}

// ---------------------------------------------------------------------------
// In English
// ---------------------------------------------------------------------------

/** One condition in English, e.g. `Category is any of Drama, Comedy`. */
export function describeVideoCondition(condition: VideoFilterCondition): string {
  const field = VIDEO_FILTER_FIELD_LABELS[condition.field] ?? condition.field;
  const operator = videoFilterOperatorLabel(condition.field, condition.operator) ?? condition.operator;
  const arity = videoFilterOperatorArity(condition.operator);

  if (FIELD_KINDS[condition.field] === "boolean") return `${field} ${operator} ${condition.value === "false" ? "no" : "yes"}`;
  if (arity === "none") return `${field} ${operator}`;
  if (arity === "list") {
    const names = cleanValues(condition.values);
    return names.length === 0 ? `${field} ${operator} …` : `${field} ${operator} ${names.join(", ")}`;
  }
  if (arity === "two") {
    const from = (condition.value ?? "").trim();
    const to = (condition.valueTo ?? "").trim();
    if (from !== "" && to !== "") return `${field} ${operator} ${from} and ${to}`;
    if (from !== "") return `${field} ${videoFilterOperatorLabel(condition.field, "atLeast")} ${from}`;
    if (to !== "") return `${field} ${videoFilterOperatorLabel(condition.field, "atMost")} ${to}`;
    return `${field} ${operator} …`;
  }
  const value = (condition.value ?? "").trim();
  if (value === "") return `${field} ${operator} …`;
  return FIELD_KINDS[condition.field] === "text" ? `${field} ${operator} "${value}"` : `${field} ${operator} ${value}`;
}

/**
 * The whole filter in English, for the Filtering card. Incomplete conditions show as `…`
 * rather than vanishing: the text explains a filter the reader can see in the builder.
 */
export function describeVideoFilter(filter: VideoEntryFilter): string {
  const groups = filter.groups
    .map((group) => {
      const parts = group.conditions.map(describeVideoCondition);
      if (parts.length === 0) return "";
      const joined = parts.join(group.join === "OR" ? " OR " : " AND ");
      return parts.length > 1 && filter.groups.length > 1 ? `(${joined})` : joined;
    })
    .filter((text) => text !== "");
  if (groups.length === 0) return "No conditions: matches every video.";
  return groups.join(filter.join === "OR" ? " OR " : " AND ");
}

/** The languages a filter value may name, for the builder's hint and the CLI. */
export const VIDEO_FILTER_LANGUAGE_VALUES: readonly string[] = VIDEO_LANGUAGES;
