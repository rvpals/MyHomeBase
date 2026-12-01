// Pure — no I/O, no SQL execution. Everything about a saved journal filter that
// isn't storage: what a filter *is*, how it reads in English, and how it compiles
// to a parameterized WHERE clause.
//
// This file is the security boundary for the Entries browser. A filter arrives as
// JSON from a database column, which means its `field` and `operator` strings are
// untrusted input. Two rules hold throughout and must not be relaxed:
//
//   1. A field name is never used as a SQL identifier. It indexes a fixed
//      allowlist (FIELD_COLUMNS) whose values are literals written here.
//   2. A user value is never interpolated into SQL text. Every value leaves as a
//      named parameter.
//
// Consequence: an unknown field or operator can't reach the query. It's rejected
// by the zod schema on the way in, and `compileCondition` still returns undefined
// rather than guessing, so a filter that somehow carries one degrades to "that
// condition doesn't apply" instead of failing open (matching everything) or
// throwing.

import type {
  JournalFilter,
  JournalFilterCondition,
  JournalFilterField,
  JournalFilterGroup,
  JournalFilterOperator,
  JournalSortDirection,
  JournalSortField,
  JournalSortTerm,
} from "./types";

/**
 * Field -> the column (or child-table shape) it filters on.
 *
 * Values here are literals, never anything derived from input. `kind` decides how
 * the condition compiles: a plain column comparison, a child-table EXISTS, or a
 * 0/1 integer flag.
 */
const FIELD_COLUMNS: Record<
  JournalFilterField,
  | { kind: "text"; column: string }
  | { kind: "date"; column: string }
  | { kind: "boolean"; column: string }
  | { kind: "taxonomy"; table: string; nameColumn: string }
  | { kind: "person" }
> = {
  date: { kind: "date", column: "e.entry_date" },
  time: { kind: "date", column: "e.entry_time" },
  title: { kind: "text", column: "e.title" },
  content: { kind: "text", column: "e.content" },
  placeName: { kind: "text", column: "e.place_name" },
  category: { kind: "taxonomy", table: "jrn_entry_categories", nameColumn: "category_name" },
  tag: { kind: "taxonomy", table: "jrn_entry_tags", nameColumn: "tag_name" },
  person: { kind: "person" },
  isPinned: { kind: "boolean", column: "e.is_pinned" },
  isLocked: { kind: "boolean", column: "e.is_locked" },
  isEncrypted: { kind: "boolean", column: "e.is_encrypted" },
};

/** Which operators each field kind accepts. The UI reads this to build its dropdowns. */
export const OPERATORS_BY_FIELD: Record<JournalFilterField, JournalFilterOperator[]> = {
  date: ["equals", "before", "after", "between"],
  time: ["equals", "before", "after", "between"],
  title: ["contains", "notContains", "equals", "isEmpty", "isNotEmpty"],
  content: ["contains", "notContains", "equals", "isEmpty", "isNotEmpty"],
  placeName: ["contains", "notContains", "equals", "isEmpty", "isNotEmpty"],
  // Multi-valued: an entry carries a *list* of categories/tags, so "has any of"
  // and "has none of" are different EXISTS shapes, not one operator negated.
  category: ["hasAny", "hasNone"],
  tag: ["hasAny", "hasNone"],
  person: ["hasAny", "hasNone"],
  isPinned: ["is"],
  isLocked: ["is"],
  isEncrypted: ["is"],
};

/** Human labels for the builder's dropdowns and for describeFilter(). */
export const FIELD_LABELS: Record<JournalFilterField, string> = {
  date: "Date",
  time: "Time",
  title: "Title",
  content: "Content",
  placeName: "Place",
  category: "Category",
  tag: "Tag",
  person: "Person",
  isPinned: "Pinned",
  isLocked: "Locked",
  isEncrypted: "Encrypted",
};

const OPERATOR_LABELS: Record<JournalFilterOperator, string> = {
  contains: "contains",
  notContains: "does not contain",
  equals: "is",
  before: "is before",
  after: "is after",
  between: "is between",
  hasAny: "is any of",
  hasNone: "is none of",
  is: "is",
  isEmpty: "is empty",
  isNotEmpty: "is not empty",
};

/** Operators that ignore `value` entirely. */
const VALUELESS_OPERATORS: ReadonlySet<JournalFilterOperator> = new Set(["isEmpty", "isNotEmpty"]);

/** An operator taking two bounds rather than one value. */
const RANGE_OPERATORS: ReadonlySet<JournalFilterOperator> = new Set(["between"]);

/** Operators whose value is a list of names. */
const LIST_OPERATORS: ReadonlySet<JournalFilterOperator> = new Set(["hasAny", "hasNone"]);

export function isRangeOperator(operator: JournalFilterOperator): boolean {
  return RANGE_OPERATORS.has(operator);
}

export function isValuelessOperator(operator: JournalFilterOperator): boolean {
  return VALUELESS_OPERATORS.has(operator);
}

export function isListOperator(operator: JournalFilterOperator): boolean {
  return LIST_OPERATORS.has(operator);
}

/**
 * True for a field stored as a 0/1 flag, whose value is a yes/no choice rather
 * than typed text.
 *
 * Derived from FIELD_COLUMNS rather than listed again: the builder, the English
 * description and the compiler all have to agree on which fields are booleans,
 * and three hand-maintained lists is how a new flag field ends up rendering a
 * text box in one of them. Adding a `kind: "boolean"` entry above is now the
 * only step.
 */
export function isBooleanField(field: JournalFilterField): boolean {
  return FIELD_COLUMNS[field]?.kind === "boolean";
}

/** An empty filter, for a builder opening on "new". */
export function emptyFilter(): JournalFilter {
  return { join: "AND", groups: [{ join: "AND", conditions: [] }], sort: [] };
}

/**
 * Escapes the LIKE wildcards a user can type so they match literally, matching
 * what searchEntries already does. Without this, a title containing `%` would
 * silently match everything.
 */
function escapeLikeWildcards(text: string): string {
  return text.replace(/[\\%_]/g, (character) => `\\${character}`);
}

/** Values a compiled condition contributes, keyed by its generated param name. */
export interface CompiledSql {
  sql: string;
  params: Record<string, string | number>;
}

/** A person filter value that is a person id rather than a name. */
export function isPersonIdValue(value: string): boolean {
  return /^\d+$/.test(value.trim());
}

/**
 * The EXISTS test for a person condition: "linked to any of these people".
 *
 * Values are ids first, names as the fallback. An all-digit value matches
 * `person_id` — what the builder and the entry viewer's links write, so a rename
 * can't break them. Anything else matches the display name, case-insensitively
 * (the column's unique index is NOCASE, so a name identifies at most one person),
 * which is what a hand-typed `person = Alice` query relies on.
 */
function compilePersonExists(values: string[], paramPrefix: string): CompiledSql {
  const params: Record<string, string | number> = {};
  const idPlaceholders: string[] = [];
  const namePlaceholders: string[] = [];
  values.forEach((value, index) => {
    const key = `${paramPrefix}_${index}`;
    if (isPersonIdValue(value)) {
      params[key] = Number(value);
      idPlaceholders.push(`@${key}`);
    } else {
      params[key] = value;
      namePlaceholders.push(`@${key}`);
    }
  });

  const tests: string[] = [];
  if (idPlaceholders.length > 0) tests.push(`x.person_id IN (${idPlaceholders.join(", ")})`);
  if (namePlaceholders.length > 0) {
    tests.push(`p.display_name COLLATE NOCASE IN (${namePlaceholders.join(", ")})`);
  }
  const match = tests.length > 1 ? `(${tests.join(" OR ")})` : tests[0];

  // Correlated EXISTS for the same reason as the taxonomy fields: an entry linked
  // to two of the named people must still appear once.
  return {
    sql: `EXISTS (SELECT 1 FROM jrn_entry_persons x JOIN jrn_persons p ON p.id = x.person_id WHERE x.entry_id = e.id AND ${match})`,
    params,
  };
}

/**
 * Compiles one condition. Returns undefined when the condition can't apply — an
 * unknown field/operator, or a blank value for an operator that needs one.
 *
 * Undefined means "contributes nothing", and the caller *drops* it rather than
 * treating it as true or false. A half-built condition in the UI (field chosen,
 * value still empty) therefore doesn't narrow the result to nothing while the
 * user is still typing — the same courtesy `parseFilterExpression` extends in the
 * DataGrid.
 */
function compileCondition(
  condition: JournalFilterCondition,
  paramPrefix: string,
): CompiledSql | undefined {
  const spec = FIELD_COLUMNS[condition.field];
  if (!spec) return undefined;

  const allowed = OPERATORS_BY_FIELD[condition.field];
  if (!allowed || !allowed.includes(condition.operator)) return undefined;

  const { operator } = condition;

  if (spec.kind === "taxonomy") {
    const names = (condition.values ?? []).map((name) => name.trim()).filter((name) => name !== "");
    if (names.length === 0) return undefined;

    const params: Record<string, string> = {};
    const placeholders = names.map((name, index) => {
      const key = `${paramPrefix}_${index}`;
      params[key] = name;
      return `@${key}`;
    });

    // A correlated EXISTS rather than a JOIN: an entry with three matching tags
    // must appear once, and a JOIN would duplicate the row per match.
    const exists = `EXISTS (SELECT 1 FROM ${spec.table} x WHERE x.entry_id = e.id AND x.${spec.nameColumn} IN (${placeholders.join(", ")}))`;
    return { sql: operator === "hasNone" ? `NOT ${exists}` : exists, params };
  }

  if (spec.kind === "person") {
    const values = (condition.values ?? []).map((value) => value.trim()).filter((value) => value !== "");
    if (values.length === 0) return undefined;
    const exists = compilePersonExists(values, paramPrefix);
    return { sql: operator === "hasNone" ? `NOT ${exists.sql}` : exists.sql, params: exists.params };
  }

  if (spec.kind === "boolean") {
    // Only `is` reaches here, and the stored value is 0/1. Anything that isn't
    // "false" means yes — filters saved before the builder seeded this field
    // hold "", and the builder showed them as "yes" when they were saved.
    const key = paramPrefix;
    return { sql: `${spec.column} = @${key}`, params: { [key]: condition.value === "false" ? 0 : 1 } };
  }

  if (VALUELESS_OPERATORS.has(operator)) {
    // Columns are NOT NULL DEFAULT '' in this schema, so "empty" is the empty
    // string. Checking NULL too costs nothing and survives a hand-edited row.
    return operator === "isEmpty"
      ? { sql: `(${spec.column} IS NULL OR ${spec.column} = '')`, params: {} }
      : { sql: `(${spec.column} IS NOT NULL AND ${spec.column} <> '')`, params: {} };
  }

  if (RANGE_OPERATORS.has(operator)) {
    const from = (condition.value ?? "").trim();
    const to = (condition.valueTo ?? "").trim();
    // A half-filled range still narrows in the direction it can.
    if (from === "" && to === "") return undefined;
    const fromKey = `${paramPrefix}_from`;
    const toKey = `${paramPrefix}_to`;
    if (from !== "" && to !== "") {
      return {
        sql: `(${spec.column} >= @${fromKey} AND ${spec.column} <= @${toKey})`,
        params: { [fromKey]: from, [toKey]: to },
      };
    }
    return from !== ""
      ? { sql: `${spec.column} >= @${fromKey}`, params: { [fromKey]: from } }
      : { sql: `${spec.column} <= @${toKey}`, params: { [toKey]: to } };
  }

  const raw = (condition.value ?? "").trim();
  if (raw === "") return undefined;
  const key = paramPrefix;

  switch (operator) {
    case "contains":
      return {
        sql: `${spec.column} LIKE @${key} ESCAPE '\\'`,
        params: { [key]: `%${escapeLikeWildcards(raw)}%` },
      };
    case "notContains":
      return {
        sql: `${spec.column} NOT LIKE @${key} ESCAPE '\\'`,
        params: { [key]: `%${escapeLikeWildcards(raw)}%` },
      };
    case "equals":
      // Dates and times compare lexicographically, which is also chronological
      // for YYYY-MM-DD and HH:MM — so `equals` needs no date awareness.
      return { sql: `${spec.column} = @${key}`, params: { [key]: raw } };
    case "before":
      return { sql: `${spec.column} < @${key}`, params: { [key]: raw } };
    case "after":
      return { sql: `${spec.column} > @${key}`, params: { [key]: raw } };
    default:
      return undefined;
  }
}

function compileGroup(group: JournalFilterGroup, groupIndex: number): CompiledSql | undefined {
  const compiled: CompiledSql[] = [];
  group.conditions.forEach((condition, conditionIndex) => {
    const result = compileCondition(condition, `g${groupIndex}c${conditionIndex}`);
    if (result) compiled.push(result);
  });
  if (compiled.length === 0) return undefined;

  const join = group.join === "OR" ? " OR " : " AND ";
  const params = Object.assign({}, ...compiled.map((item) => item.params)) as Record<
    string,
    string | number
  >;
  const sql = compiled.map((item) => item.sql).join(join);
  return { sql: compiled.length > 1 ? `(${sql})` : sql, params };
}

/**
 * Compiles a whole filter into a WHERE fragment plus its named parameters.
 *
 * Returns `undefined` when nothing in the filter can apply (no groups, or every
 * condition incomplete). The caller must treat that as "no WHERE at all" — an
 * empty filter lists every entry, which is what the dropdown's "All entries"
 * does. Returning `"1=1"` would work too but hides the distinction from the
 * caller, and a filter that silently matches everything is worth being explicit
 * about.
 */
export function buildFilterSql(filter: JournalFilter): CompiledSql | undefined {
  const compiled: CompiledSql[] = [];
  filter.groups.forEach((group, groupIndex) => {
    const result = compileGroup(group, groupIndex);
    if (result) compiled.push(result);
  });
  if (compiled.length === 0) return undefined;

  const join = filter.join === "OR" ? " OR " : " AND ";
  const params = Object.assign({}, ...compiled.map((item) => item.params)) as Record<
    string,
    string | number
  >;
  return { sql: compiled.map((item) => item.sql).join(join), params };
}

/**
 * Sort field -> the column it orders on. Literals only, never anything derived
 * from input — this is the same rule FIELD_COLUMNS follows, and for the same
 * reason: a sort field arrives as a string from a JSON column.
 */
const SORT_COLUMNS: Record<JournalSortField, string> = {
  date: "e.entry_date",
  time: "e.entry_time",
  title: "e.title",
  placeName: "e.place_name",
  isPinned: "e.is_pinned",
  createdAt: "e.created_at",
  updatedAt: "e.updated_at",
};

/** Human labels for the builder's sort dropdown and for describeFilter(). */
export const SORT_FIELD_LABELS: Record<JournalSortField, string> = {
  date: "Date",
  time: "Time",
  title: "Title",
  placeName: "Place",
  isPinned: "Pinned",
  createdAt: "Created",
  updatedAt: "Updated",
};

/**
 * The default ordering, used when a filter carries no sort terms. Every filter
 * saved before sorting existed reads back as `sort: []`, so this is what keeps
 * their results where they were.
 */
const DEFAULT_ORDER_BY = "e.entry_date DESC, e.entry_time DESC, e.id DESC";

/**
 * The ORDER BY for a filter, as a literal string — safe to interpolate because
 * every part of it is a literal written here.
 *
 * Both halves of each term index an allowlist rather than being interpolated: an
 * unknown field is dropped, and the direction is one of two literals. So a
 * hand-edited `filter_json` can't inject anything, the same guarantee
 * `buildFilterSql` gives for the WHERE.
 *
 * Always ends with `e.id` so the order is total. Without it two entries sharing
 * a date (or a blank title, which every encrypted entry has) can come back in
 * either order between runs, and a list that reshuffles on reload reads as a bug.
 *
 * Pinned needs no special case, despite the temptation. `is_pinned` is 0/1, so a
 * plain DESC already puts the 1s first — which is exactly what `sortDirectionLabel`
 * calls "pinned first" for `desc`. An earlier version flipped `asc`/`desc` for this
 * one field on the reasoning that a 0/1 column reads backwards; it does not, and the
 * flip inverted the result, so choosing "Pinned (pinned first)" listed the UNPINNED
 * entries first. The label and the SQL now agree.
 */
export function buildOrderBy(sort: JournalSortTerm[] | undefined): string {
  const terms = (sort ?? [])
    .filter((term) => SORT_COLUMNS[term.field] !== undefined)
    .map((term) => {
      const ascending = term.direction === "asc";
      return `${SORT_COLUMNS[term.field]} ${ascending ? "ASC" : "DESC"}`;
    });
  if (terms.length === 0) return DEFAULT_ORDER_BY;
  return `${terms.join(", ")}, e.id DESC`;
}

/** One sort term in English, e.g. `Date (newest first)`. */
export function describeSortTerm(term: JournalSortTerm): string {
  const field = SORT_FIELD_LABELS[term.field] ?? term.field;
  return `${field} (${sortDirectionLabel(term.field, term.direction)})`;
}

/**
 * What a direction *means* for a field, rather than the bare word. "Date,
 * ascending" takes a beat to read; "Date (oldest first)" doesn't, and the
 * builder and the English description both want the same phrasing.
 */
export function sortDirectionLabel(field: JournalSortField, direction: JournalSortDirection): string {
  const isAsc = direction === "asc";
  switch (field) {
    case "date":
    case "time":
    case "createdAt":
    case "updatedAt":
      return isAsc ? "oldest first" : "newest first";
    case "isPinned":
      return isAsc ? "unpinned first" : "pinned first";
    default:
      return isAsc ? "A to Z" : "Z to A";
  }
}

/**
 * What `describeFilter` needs to know beyond the filter itself. Optional: without
 * it a person condition reads with its raw ids ("Person is any of 17").
 */
export interface DescribeFilterContext {
  /** Person id (as a string) -> display name. */
  personNames?: Record<string, string>;
}

/** One condition in English, e.g. `Category is any of Travel, Work`. */
export function describeCondition(
  condition: JournalFilterCondition,
  context: DescribeFilterContext = {},
): string {
  const field = FIELD_LABELS[condition.field] ?? condition.field;
  const operator = OPERATOR_LABELS[condition.operator] ?? condition.operator;

  if (VALUELESS_OPERATORS.has(condition.operator)) return `${field} ${operator}`;

  if (LIST_OPERATORS.has(condition.operator)) {
    const names = (condition.values ?? [])
      .filter((name) => name.trim() !== "")
      .map((value) =>
        condition.field === "person" && isPersonIdValue(value)
          ? (context.personNames?.[value.trim()] ?? `#${value.trim()}`)
          : value,
      );
    return names.length === 0 ? `${field} ${operator} …` : `${field} ${operator} ${names.join(", ")}`;
  }

  if (RANGE_OPERATORS.has(condition.operator)) {
    const from = (condition.value ?? "").trim();
    const to = (condition.valueTo ?? "").trim();
    if (from !== "" && to !== "") return `${field} ${operator} ${from} and ${to}`;
    if (from !== "") return `${field} is after ${from}`;
    if (to !== "") return `${field} is before ${to}`;
    return `${field} ${operator} …`;
  }

  if (isBooleanField(condition.field)) {
    // Matches compileCondition: only an explicit "false" is no.
    return `${field} ${operator} ${condition.value === "false" ? "no" : "yes"}`;
  }

  const value = (condition.value ?? "").trim();
  return value === "" ? `${field} ${operator} …` : `${field} ${operator} "${value}"`;
}

/**
 * The whole filter in English, for the "Filter conditions" card — e.g.
 * `Category is any of Travel AND (Title contains trip OR Place contains Rome)`.
 *
 * Incomplete conditions are rendered with a `…` placeholder rather than dropped,
 * because this text explains a *saved* filter: silently omitting a condition the
 * user can see in the builder would be worse than showing it as unfinished.
 */
export function describeFilter(filter: JournalFilter, context: DescribeFilterContext = {}): string {
  const groups = filter.groups
    .map((group) => {
      const parts = group.conditions.map((condition) => describeCondition(condition, context));
      if (parts.length === 0) return "";
      const joined = parts.join(group.join === "OR" ? " OR " : " AND ");
      return parts.length > 1 ? `(${joined})` : joined;
    })
    .filter((text) => text !== "");

  // The sort reads as its own clause rather than being folded into the
  // conditions: it doesn't change *which* entries match, only their order, and
  // running the two together ("Locked is yes AND Date newest first") would imply
  // it does.
  const sorted = (filter.sort ?? []).filter((term) => SORT_FIELD_LABELS[term.field] !== undefined);
  const sortText =
    sorted.length === 0 ? "" : `, sorted by ${sorted.map(describeSortTerm).join(", then ")}`;

  if (groups.length === 0) {
    return sortText === ""
      ? "No conditions — matches every entry."
      : `No conditions — matches every entry${sortText}.`;
  }
  return `${groups.join(filter.join === "OR" ? " OR " : " AND ")}${sortText}`;
}

/** True when nothing in the filter would narrow the results. */
export function isFilterEmpty(filter: JournalFilter): boolean {
  return buildFilterSql(filter) === undefined;
}
