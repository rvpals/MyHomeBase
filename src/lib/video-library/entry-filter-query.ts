// Pure: no I/O. The `?filter=` text for Library Entries, in both directions:
//
//   parseVideoFilterQuery("category = Drama and vr = no")   -> a VideoEntryFilter
//   formatVideoFilterQuery(filter)                          -> "category = Drama and vr = no"
//
// The grammar is Journal's (src/lib/journal/filter-query.ts), so a link written for one
// module reads naturally in the other:
//
//   category = Drama, Comedy            comma means "any of"
//   tag != Spam                         negation ("none of")
//   title ~ beach                       contains (!~ does not contain)
//   (actor = Aoi or actor = Yua) and vr = yes
//   rating >= 4      length < 30        updated >= 2026-01-01
//   length = 30..60                     an inclusive range; either end may be left off
//   tag is empty     note is not empty
//
// It adds two things to Journal's grammar:
//   - **Double quotes** around a value, so a title holding "and", a comma or a bracket
//     still reads as one value: `title ~ "cats and dogs"`.
//   - **`a..b` ranges**, so a `between` condition round-trips without needing a nested
//     group.
//
// Both exist so `formatVideoFilterQuery` can turn ANY builder-made filter into text that
// parses back to the same filter. The screen uses that to put an unsaved filter in the
// URL.
//
// Strict, like Journal's: an unknown field or a malformed clause is an error, never a
// silently ignored condition. A filter that quietly matches everything looks exactly
// like one that worked.

import {
  VIDEO_FILTER_OPERATORS_BY_FIELD,
  videoFilterFieldKind,
  type VideoEntryFilter,
  type VideoFilterCondition,
  type VideoFilterField,
  type VideoFilterGroup,
  type VideoFilterJoin,
  type VideoFilterOperator,
} from "./entry-filter";

export class VideoFilterQueryError extends Error {}

/**
 * Query spelling -> field. An allowlist: a name absent from it is an error, so nothing
 * typed ever reaches the tree unchecked.
 */
const FIELD_ALIASES: Record<string, VideoFilterField> = {
  title: "title",
  code: "code",
  id: "code",
  videoid: "code",
  description: "description",
  text: "text",
  search: "text",
  note: "note",
  category: "category",
  categories: "category",
  tag: "tag",
  tags: "tag",
  actor: "actor",
  actors: "actor",
  language: "language",
  vr: "vr",
  captions: "captions",
  cc: "captions",
  favorite: "favorite",
  favourite: "favorite",
  thumbnail: "thumbnail",
  rating: "rating",
  stars: "rating",
  length: "length",
  minutes: "length",
  filed: "created",
  created: "created",
  updated: "updated",
};

/** The canonical spelling each field is WRITTEN as by the formatter. */
const QUERY_NAMES: Record<VideoFilterField, string> = {
  title: "title",
  code: "code",
  description: "description",
  text: "text",
  note: "note",
  category: "category",
  tag: "tag",
  actor: "actor",
  language: "language",
  vr: "vr",
  captions: "captions",
  favorite: "favorite",
  thumbnail: "thumbnail",
  rating: "rating",
  length: "length",
  created: "filed",
  updated: "updated",
};

type Comparator = "gte" | "lte" | "gt" | "lt" | "eq" | "ne" | "like" | "notLike";

/** Longest first, so `>=` wins over `>` at the same position. */
const COMPARATORS: { token: string; comparator: Comparator }[] = [
  { token: ">=", comparator: "gte" },
  { token: "<=", comparator: "lte" },
  { token: "!=", comparator: "ne" },
  { token: "!~", comparator: "notLike" },
  { token: "=", comparator: "eq" },
  { token: "~", comparator: "like" },
  { token: ">", comparator: "gt" },
  { token: "<", comparator: "lt" },
];

const TRUE_WORDS = new Set(["yes", "true", "1"]);
const FALSE_WORDS = new Set(["no", "false", "0"]);

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function resolveField(raw: string): VideoFilterField {
  const field = FIELD_ALIASES[raw.trim().toLowerCase()];
  if (!field) {
    throw new VideoFilterQueryError(
      `Unknown field "${raw.trim()}". Known fields: ${[...new Set(Object.values(QUERY_NAMES))].join(", ")}.`,
    );
  }
  return field;
}

/** Strips one pair of surrounding double quotes. */
function unquote(text: string): string {
  const trimmed = text.trim();
  return trimmed.length >= 2 && trimmed.startsWith('"') && trimmed.endsWith('"') ? trimmed.slice(1, -1) : trimmed;
}

/** Splits on commas that sit outside double quotes. */
function splitList(text: string): string[] {
  const parts: string[] = [];
  let current = "";
  let inQuote = false;
  for (const character of text) {
    if (character === '"') inQuote = !inQuote;
    if (character === "," && !inQuote) {
      parts.push(current);
      current = "";
      continue;
    }
    current += character;
  }
  parts.push(current);
  return parts.map(unquote).map((part) => part.trim()).filter((part) => part !== "");
}

/** A number or date bound, checked, or an error naming what was wrong. */
function checkBound(field: VideoFilterField, value: string, spelling: string): string {
  if (videoFilterFieldKind(field) === "date") {
    if (!DATE_PATTERN.test(value)) throw new VideoFilterQueryError(`"${spelling}" takes a date like 2026-01-31, got "${value}".`);
    return value;
  }
  if (!Number.isFinite(Number(value))) throw new VideoFilterQueryError(`"${spelling}" takes a number, got "${value}".`);
  return value;
}

const NUMBER_OPERATOR_BY_COMPARATOR: Partial<Record<Comparator, VideoFilterOperator>> = {
  eq: "equals",
  gt: "greaterThan",
  lt: "lessThan",
  gte: "atLeast",
  lte: "atMost",
};

function buildCondition(field: VideoFilterField, comparator: Comparator, rawValue: string, spelling: string): VideoFilterCondition {
  const kind = videoFilterFieldKind(field);
  const negates = comparator === "ne" || comparator === "notLike";

  if (kind === "list") {
    const values = splitList(rawValue);
    if (values.length === 0) throw new VideoFilterQueryError(`"${spelling}" needs at least one value.`);
    if (comparator === "eq" || comparator === "like") return { field, operator: "hasAny", values };
    if (negates) return { field, operator: "hasNone", values };
    throw new VideoFilterQueryError(`"${spelling}" supports = (any of) and != (none of), not that comparison.`);
  }

  const value = unquote(rawValue);

  if (kind === "boolean") {
    const lowered = value.toLowerCase();
    if (!TRUE_WORDS.has(lowered) && !FALSE_WORDS.has(lowered)) {
      throw new VideoFilterQueryError(`"${spelling}" takes yes or no, got "${value}".`);
    }
    if (comparator !== "eq" && comparator !== "ne") {
      throw new VideoFilterQueryError(`"${spelling}" supports = and != only.`);
    }
    // `!= yes` is `= no`; normalised so the tree stays simple.
    const isTrue = TRUE_WORDS.has(lowered);
    return { field, operator: "is", value: String(negates ? !isTrue : isTrue) };
  }

  if (value === "") throw new VideoFilterQueryError(`"${spelling}" needs a value.`);

  if (kind === "text") {
    const operator: VideoFilterOperator | undefined =
      comparator === "like" ? "contains" : negates ? "notContains" : comparator === "eq" ? "equals" : undefined;
    if (!operator || !VIDEO_FILTER_OPERATORS_BY_FIELD[field].includes(operator)) {
      throw new VideoFilterQueryError(`"${spelling}" supports ~ (contains), !~ (does not contain)${field === "text" ? "" : " and = (is)"}.`);
    }
    return { field, operator, value };
  }

  // Number and date.
  if (comparator === "eq" && value.includes("..")) {
    const [from, to, ...extra] = value.split("..").map((part) => part.trim());
    if (extra.length > 0 || (from === "" && to === "")) {
      throw new VideoFilterQueryError(`"${spelling}" range should look like 30..60.`);
    }
    return {
      field,
      operator: "between",
      ...(from !== "" ? { value: checkBound(field, from, spelling) } : {}),
      ...(to !== "" ? { valueTo: checkBound(field, to, spelling) } : {}),
    };
  }
  const operator = NUMBER_OPERATOR_BY_COMPARATOR[comparator];
  if (!operator) throw new VideoFilterQueryError(`"${spelling}" supports =, >, <, >= and <=.`);
  return { field, operator, value: checkBound(field, value, spelling) };
}

/** `tag is empty` / `note is not empty`, read before the comparators. */
function parseEmptyClause(clause: string): VideoFilterCondition | undefined {
  const match = /^([a-z]+)\s+is\s+(not\s+)?empty$/i.exec(clause.trim());
  if (!match) return undefined;
  const field = resolveField(match[1]);
  const operator: VideoFilterOperator = match[2] ? "isNotEmpty" : "isEmpty";
  if (!VIDEO_FILTER_OPERATORS_BY_FIELD[field].includes(operator)) {
    throw new VideoFilterQueryError(`"${match[1]}" can't be tested for empty.`);
  }
  return { field, operator };
}

function parseClause(clause: string): VideoFilterCondition {
  const trimmed = clause.trim();
  if (trimmed === "") throw new VideoFilterQueryError("Empty condition. Is there a stray and/or?");
  const empty = parseEmptyClause(trimmed);
  if (empty) return empty;

  // The FIRST comparator from the left, not the first in list order: the field name is
  // letters only, so the earliest operator character is where it ends. (`title ~ a=b`
  // must split at `~`, not at the `=` inside the value.)
  for (let index = 1; index < trimmed.length; index += 1) {
    const found = COMPARATORS.find(({ token }) => trimmed.startsWith(token, index));
    if (!found) continue;
    const spelling = trimmed.slice(0, index).trim();
    const field = resolveField(spelling);
    return buildCondition(field, found.comparator, trimmed.slice(index + found.token.length), spelling);
  }
  throw new VideoFilterQueryError(`Couldn't read "${trimmed}". Expected something like: category = Drama, or title ~ beach.`);
}

/**
 * Splits on `and` / `or` at paren depth 0 and outside quotes. Mixing both at one level
 * is refused: `a and b or c` is ambiguous, and picking a precedence silently would hand
 * back a filter nobody asked for.
 */
function splitOnJoin(text: string): { parts: string[]; join: VideoFilterJoin } {
  const parts: string[] = [];
  const joins = new Set<VideoFilterJoin>();
  let depth = 0;
  let inQuote = false;
  let current = "";

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (character === '"') inQuote = !inQuote;
    if (!inQuote) {
      if (character === "(") depth += 1;
      if (character === ")") depth -= 1;
      if (depth < 0) throw new VideoFilterQueryError("Unbalanced ) in the filter.");
      if (depth === 0 && (index === 0 || /[\s)]/.test(text[index - 1]))) {
        const match = /^(and|or)(?=[\s(]|$)/i.exec(text.slice(index));
        if (match) {
          parts.push(current);
          joins.add(match[1].toUpperCase() as VideoFilterJoin);
          current = "";
          index += match[0].length - 1;
          continue;
        }
      }
    }
    current += character;
  }
  if (inQuote) throw new VideoFilterQueryError('Unclosed " in the filter.');
  if (depth !== 0) throw new VideoFilterQueryError("Unbalanced ( in the filter.");
  parts.push(current);
  if (joins.size > 1) {
    throw new VideoFilterQueryError("Mixing and/or at one level is ambiguous. Use brackets, e.g. (a or b) and c.");
  }
  return { parts, join: [...joins][0] ?? "AND" };
}

/** True when the text has a `(` outside quotes. */
function hasParenOutsideQuotes(text: string): boolean {
  let inQuote = false;
  for (const character of text) {
    if (character === '"') inQuote = !inQuote;
    if (character === "(" && !inQuote) return true;
  }
  return false;
}

/** Removes one pair of brackets only when they wrap the WHOLE text. */
function stripOuterParens(text: string): string {
  const trimmed = text.trim();
  if (!trimmed.startsWith("(") || !trimmed.endsWith(")")) return trimmed;
  let depth = 0;
  let inQuote = false;
  for (let index = 0; index < trimmed.length; index += 1) {
    const character = trimmed[index];
    if (character === '"') inQuote = !inQuote;
    if (inQuote) continue;
    if (character === "(") depth += 1;
    if (character === ")") depth -= 1;
    if (depth === 0 && index < trimmed.length - 1) return trimmed;
  }
  return trimmed.slice(1, -1).trim();
}

function parseGroup(text: string): VideoFilterGroup {
  const inner = stripOuterParens(text);
  if (hasParenOutsideQuotes(inner)) {
    throw new VideoFilterQueryError("Groups can't be nested inside groups: one level of brackets only.");
  }
  const { parts, join } = splitOnJoin(inner);
  return { join, conditions: parts.map(parseClause) };
}

/**
 * Parses `?filter=` text. Throws `VideoFilterQueryError` with a message meant for the
 * reader. Without brackets the whole query is ONE group, so the builder opens it as one
 * editable list rather than a column of one-row groups.
 */
export function parseVideoFilterQuery(query: string): VideoEntryFilter {
  const trimmed = query.trim();
  if (trimmed === "") throw new VideoFilterQueryError("The filter is empty.");
  if (!hasParenOutsideQuotes(trimmed)) {
    const { parts, join } = splitOnJoin(trimmed);
    return { join: "AND", groups: [{ join, conditions: parts.map(parseClause) }] };
  }
  const { parts, join } = splitOnJoin(trimmed);
  return { join, groups: parts.map(parseGroup) };
}

/** Parses without throwing, for a caller that shows the message itself. */
export function tryParseVideoFilterQuery(query: string): { ok: true; filter: VideoEntryFilter } | { ok: false; error: string } {
  try {
    return { ok: true, filter: parseVideoFilterQuery(query) };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Couldn't read the filter." };
  }
}

// ---------------------------------------------------------------------------
// Formatting: the filter back to text
// ---------------------------------------------------------------------------

/** Quotes a value when bare text would not parse back to the same thing. */
function quoteIfNeeded(value: string, { inList }: { inList: boolean }): string {
  const needsQuotes =
    value !== value.trim() ||
    /[()"=~<>!]/.test(value) ||
    (inList && value.includes(",")) ||
    value.includes("..") ||
    /(^|\s)(and|or)(\s|$)/i.test(value) ||
    /^\s*(not\s+)?empty\s*$/i.test(value);
  // A value holding a double quote can't be quoted (the grammar has no escape); it is
  // written bare, which parses back unless it ALSO needs quoting. Vanishingly rare.
  return needsQuotes && !value.includes('"') ? `"${value}"` : value;
}

/** One condition as query text, or undefined when it is incomplete (and so would be dropped). */
function formatCondition(condition: VideoFilterCondition): string | undefined {
  const name = QUERY_NAMES[condition.field];
  const kind = videoFilterFieldKind(condition.field);
  const { operator } = condition;
  if (!name || !kind) return undefined;

  if (operator === "isEmpty") return `${name} is empty`;
  if (operator === "isNotEmpty") return `${name} is not empty`;
  if (kind === "boolean") return `${name} = ${condition.value === "false" ? "no" : "yes"}`;

  if (operator === "hasAny" || operator === "hasNone") {
    const values = (condition.values ?? []).map((value) => value.trim()).filter((value) => value !== "");
    if (values.length === 0) return undefined;
    return `${name} ${operator === "hasNone" ? "!=" : "="} ${values.map((value) => quoteIfNeeded(value, { inList: true })).join(", ")}`;
  }

  if (operator === "between") {
    const from = (condition.value ?? "").trim();
    const to = (condition.valueTo ?? "").trim();
    if (from === "" && to === "") return undefined;
    return `${name} = ${from}..${to}`;
  }

  const value = (condition.value ?? "").trim();
  if (value === "") return undefined;
  const symbol: Partial<Record<VideoFilterOperator, string>> = {
    contains: "~",
    notContains: "!~",
    equals: "=",
    greaterThan: ">",
    lessThan: "<",
    atLeast: ">=",
    atMost: "<=",
  };
  const token = symbol[operator];
  if (!token) return undefined;
  return `${name} ${token} ${kind === "text" ? quoteIfNeeded(value, { inList: false }) : value}`;
}

/**
 * The query text picking out videos carrying one name: `category = Drama`, quoted when
 * the name would break the grammar (`actor = "Aoi, Sora"`). Links from other screens
 * are built with this.
 */
export function videoFilterQueryForName(field: "category" | "tag" | "actor", name: string): string {
  return formatCondition({ field, operator: "hasAny", values: [name] }) ?? "";
}

/**
 * The filter as `?filter=` text that `parseVideoFilterQuery` reads back to the same
 * conditions. Incomplete conditions are left out (they match nothing either way), and
 * so are groups left empty by that. Returns `""` for a filter with nothing in it.
 *
 * One group is written without brackets. Several are each bracketed, so their own joins
 * stay unambiguous.
 */
export function formatVideoFilterQuery(filter: VideoEntryFilter): string {
  const groups = filter.groups
    .map((group) => {
      const parts = group.conditions.map(formatCondition).filter((part): part is string => part !== undefined);
      return { parts, join: group.join };
    })
    .filter((group) => group.parts.length > 0);
  if (groups.length === 0) return "";
  const joinWord = (join: VideoFilterJoin) => (join === "OR" ? " or " : " and ");
  if (groups.length === 1) return groups[0].parts.join(joinWord(groups[0].join));
  return groups.map((group) => `(${group.parts.join(joinWord(group.join))})`).join(joinWord(filter.join));
}
