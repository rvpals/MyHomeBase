// Pure table mechanics — comparing, sorting, filtering, and paginating rows.
// Extracted from the DataGrid component so the fiddly parts (null ordering,
// numeric-aware comparison, multi-term search) are unit-testable without a
// render harness. No React, no DOM: these take data and return data.

/** The primitive a cell contributes to sorting, filtering, and CSV export. */
export type CellValue = string | number | null;

export type SortDirection = "asc" | "desc";

/**
 * Orders two cell values. Nulls sort last regardless of direction (they're
 * "no data", not a smallest value). Numbers compare numerically; everything else
 * compares as text with `numeric: true`, so "item 2" precedes "item 10".
 */
export function compareValues(a: CellValue, b: CellValue): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), undefined, { numeric: true });
}

/**
 * Returns a new array sorted by `accessor` — the input is never mutated, since
 * the caller's row array is owned by React state.
 */
export function sortRows<T>(
  rows: T[],
  accessor: (row: T) => CellValue,
  direction: SortDirection,
): T[] {
  const factor = direction === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => compareValues(accessor(a), accessor(b)) * factor);
}

function toSearchText(value: CellValue): string {
  return value === null ? "" : String(value).toLowerCase();
}

/**
 * True when every whitespace-separated term in `query` appears in at least one
 * of `values`. Terms are ANDed so typing "smith invoice" narrows rather than
 * widens; matching is case-insensitive substring. A blank query matches
 * everything.
 */
export function matchesSearch(values: CellValue[], query: string): boolean {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return true;
  const haystacks = values.map(toSearchText);
  return terms.every((term) => haystacks.some((haystack) => haystack.includes(term)));
}

/**
 * What a filter box's text means. `contains` is the fallback, so any text that
 * isn't recognised as an operator keeps behaving exactly as it always has.
 */
export type FilterExpression =
  | { kind: "all" }
  | { kind: "contains"; text: string }
  | { kind: "eq" | "ne"; text: string }
  | { kind: "gt" | "gte" | "lt" | "lte"; bound: CellValue }
  | { kind: "range"; from: CellValue; to: CellValue };

/** `12`, `-4.5`, `1,200` -> a number; anything else -> undefined. */
function toNumber(text: string): number | undefined {
  const cleaned = text.replace(/,/g, "").trim();
  if (cleaned === "") return undefined;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : undefined;
}

/**
 * A comparison bound is compared numerically when it looks like a number, and as
 * text otherwise — which is what makes `>2026-07-01` work on ISO dates for free
 * (they sort lexicographically) without the filter needing to know about dates.
 */
function toBound(text: string): CellValue {
  return toNumber(text) ?? text.trim().toLowerCase();
}

/**
 * Reads a filter box's text as a comparison.
 *
 * Recognised, in precedence order: `>=`/`<=`/`>`/`<` comparisons, `!=`
 * exclusion, `=` exact match, and `from..to` ranges (inclusive at both ends).
 * Everything else — including a lone `>` with nothing after it, so the
 * expression stays sane mid-typing — is a case-insensitive substring match.
 *
 * Bounds are numeric when they parse as numbers, textual otherwise, so `>100`
 * filters an amount column and `>=2026-07-01` filters an ISO date column.
 */
export function parseFilterExpression(filter: string): FilterExpression {
  const text = filter.trim();
  if (text === "") return { kind: "all" };
  // Operator characters with no operand yet — the state every one of these
  // filters passes through as it's typed. Matching everything keeps the grid
  // full until there's something to compare against; treating it as a substring
  // would blank the grid on the first keystroke.
  if (/^[><=!.]+$/.test(text)) return { kind: "all" };

  const comparison = /^(>=|<=|>|<)\s*(.+)$/.exec(text);
  if (comparison) {
    const kind = ({ ">": "gt", ">=": "gte", "<": "lt", "<=": "lte" } as const)[
      comparison[1] as ">" | ">=" | "<" | "<="
    ];
    return { kind, bound: toBound(comparison[2]) };
  }

  const negation = /^!=\s*(.+)$/.exec(text);
  if (negation) return { kind: "ne", text: negation[1].trim().toLowerCase() };

  const exact = /^=\s*(.+)$/.exec(text);
  if (exact) return { kind: "eq", text: exact[1].trim().toLowerCase() };

  // Guard against a decimal being read as a range: "1.5" has a single dot.
  const range = /^(.*?)\.\.(.*)$/.exec(text);
  if (range && (range[1].trim() !== "" || range[2].trim() !== "")) {
    return { kind: "range", from: toBound(range[1]), to: toBound(range[2]) };
  }

  return { kind: "contains", text: text.toLowerCase() };
}

/**
 * Orders a cell against a filter bound. Both are coerced to numbers when both
 * look numeric, so a numeric column compares numerically even though the filter
 * arrived as text; otherwise it's a locale text comparison.
 */
function compareToBound(value: CellValue, bound: CellValue): number | undefined {
  if (value === null) return undefined; // "no data" never satisfies a comparison
  const valueNumber = typeof value === "number" ? value : toNumber(String(value));
  const boundNumber = typeof bound === "number" ? bound : toNumber(String(bound));
  if (valueNumber !== undefined && boundNumber !== undefined) return valueNumber - boundNumber;
  return String(value).toLowerCase().localeCompare(String(bound).toLowerCase(), undefined, {
    numeric: true,
  });
}

/**
 * True when `value` satisfies `filter`. Blank filters match everything.
 *
 * Plain text is a case-insensitive substring match — the long-standing
 * behaviour — with `>`, `>=`, `<`, `<=`, `!=`, `=` and `from..to` also
 * understood (see `parseFilterExpression`). An open-ended range (`100..` or
 * `..100`) constrains only the end that was given.
 */
export function matchesFilter(value: CellValue, filter: string): boolean {
  const expression = parseFilterExpression(filter);

  switch (expression.kind) {
    case "all":
      return true;
    case "contains":
      return toSearchText(value).includes(expression.text);
    case "eq":
      return toSearchText(value) === expression.text;
    case "ne":
      return toSearchText(value) !== expression.text;
    case "gt":
    case "gte":
    case "lt":
    case "lte": {
      const order = compareToBound(value, expression.bound);
      if (order === undefined) return false;
      if (expression.kind === "gt") return order > 0;
      if (expression.kind === "gte") return order >= 0;
      if (expression.kind === "lt") return order < 0;
      return order <= 0;
    }
    case "range": {
      const hasFrom = String(expression.from).trim() !== "";
      const hasTo = String(expression.to).trim() !== "";
      if (hasFrom) {
        const order = compareToBound(value, expression.from);
        if (order === undefined || order < 0) return false;
      }
      if (hasTo) {
        const order = compareToBound(value, expression.to);
        if (order === undefined || order > 0) return false;
      }
      return true;
    }
  }
}

/** The rollups a column footer can show. */
export const AGGREGATE_KINDS = ["sum", "avg", "min", "max", "count"] as const;

export type AggregateKind = (typeof AGGREGATE_KINDS)[number];

/**
 * Rolls a column's values up to one number, or null when there's nothing to
 * report.
 *
 * Nulls are skipped rather than counted as zero — averaging a column with gaps
 * shouldn't be dragged toward zero by the gaps. `count` counts the non-null
 * values for the same reason. `sum`/`avg`/`min`/`max` only consider values that
 * parse as numbers, so a stray "n/a" in an otherwise numeric column is ignored
 * instead of poisoning the total with NaN.
 */
export function aggregate(values: CellValue[], kind: AggregateKind): number | null {
  if (kind === "count") return values.filter((value) => value !== null).length;

  const numbers = values
    .map((value) => (typeof value === "number" ? value : toNumber(String(value ?? ""))))
    .filter((value): value is number => value !== undefined);
  if (numbers.length === 0) return null;

  switch (kind) {
    case "sum":
      return numbers.reduce((total, value) => total + value, 0);
    case "avg":
      return numbers.reduce((total, value) => total + value, 0) / numbers.length;
    case "min":
      return Math.min(...numbers);
    case "max":
      return Math.max(...numbers);
  }
}

export interface PageSlice {
  /** 0-based page index, clamped to the available pages. */
  page: number;
  totalPages: number;
  /** Index of the first visible row within the full (filtered) set. */
  startIndex: number;
  /** Exclusive end index. */
  endIndex: number;
}

/**
 * Works out which slice of `total` rows to show. `pageSize` of "ALL" collapses to
 * a single page. The requested page is clamped, so shrinking the result set (by
 * filtering, say) can't leave the view stranded past the last page.
 */
export function computePageSlice(total: number, pageSize: number | "ALL", page: number): PageSlice {
  if (pageSize === "ALL" || total === 0) {
    return { page: 0, totalPages: 1, startIndex: 0, endIndex: total };
  }
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(0, page), totalPages - 1);
  const startIndex = safePage * pageSize;
  return {
    page: safePage,
    totalPages,
    startIndex,
    endIndex: Math.min(startIndex + pageSize, total),
  };
}

/**
 * Turns a visible run of rows into zebra-stripe band indexes, one per row.
 *
 * The plain zebra stripe alternates every row. This alternates every *group*:
 * the band only advances when `getGroupKey` returns something different from the
 * previous row's, so a run of rows sharing a key shares one band and the next
 * run takes the other. Callers stripe on `band % 2` exactly as they did on
 * `index % 2`.
 *
 * `rows` must already be in the order they appear on screen — the banding marks
 * runs that are actually adjacent, so a sort that scatters a group correctly
 * yields alternating single-row bands rather than pretending the group is still
 * together. Keys are compared with `Object.is`, so a group is a *consecutive*
 * run: the same key reappearing after another key starts a new band.
 */
export function computeRowBands<T>(rows: T[], getGroupKey: (row: T) => CellValue): number[] {
  const bands: number[] = [];
  let band = 0;
  let previous: CellValue | undefined = undefined;
  for (let index = 0; index < rows.length; index += 1) {
    const key = getGroupKey(rows[index]!);
    if (index > 0 && !Object.is(key, previous)) band += 1;
    bands.push(band);
    previous = key;
  }
  return bands;
}

/**
 * The part a column plays in the compact list layout (`CompactDataGrid`), where a
 * row is a two-line summary instead of a table row:
 *
 * - `title` — the line-one text that tells records apart (a payee, an entry title).
 * - `trailing` — the right-aligned value on line one (an amount, a time).
 * - `meta` — the muted line two, joined with " · " (a category, an account).
 * - `group` — becomes the sticky header over each run of rows sharing its value
 *   (a date), so it is not repeated on every row.
 * - `detail` — shown only when the row is expanded.
 * - `hidden` — not shown in the list layout at all (an actions column).
 * - `leading` — a small fixed box at the row's left edge (a photo thumbnail).
 * - `preview` — an optional third line under the meta line, truncated to one line
 *   (the start of an entry's text, a description). Opt-in only.
 */
export type CompactRole =
  | "title"
  | "trailing"
  | "meta"
  | "group"
  | "detail"
  | "hidden"
  | "leading"
  | "preview";

/** What `resolveCompactRoles` needs to know about each column. */
export interface CompactRoleInput {
  key: string;
  compact?: CompactRole;
  /** The column supplies a sortable/filterable `value`. */
  hasValue: boolean;
  /** The column declares a footer `aggregate`. */
  hasAggregate: boolean;
}

/** Which column (by key) fills each slot of a compact list row. */
export interface CompactRoles {
  leading?: string;
  title?: string;
  trailing?: string;
  meta: string[];
  preview?: string;
  group?: string;
  detail: string[];
}

/** How many columns the fallback puts on a row's meta line. */
const FALLBACK_META_COUNT = 2;

/**
 * Assigns columns to the slots of a compact list row.
 *
 * **When any column declares a role**, the declarations win: the first `title`,
 * `trailing` and `group` are used, every `meta` is kept in order, and `hidden`
 * columns go nowhere. A column with no role goes to the expanded detail — except
 * that when nobody claimed `title`, the first such column takes it, so a row is
 * never headless.
 *
 * **When no column declares a role** — every grid that hasn't been tuned for the
 * list layout — a guess: the first column is the title, the first other column
 * with an `aggregate` is trailing (a total-bearing column is usually the number
 * the row is about), the next two columns with a `value` form the meta line, and
 * the rest go to the detail. No group header, leading thumbnail or preview line is
 * guessed: each changes how the list reads, so they are only ever asked for.
 */
export function resolveCompactRoles(columns: CompactRoleInput[]): CompactRoles {
  const roles: CompactRoles = { meta: [], detail: [] };
  const hasDeclaredRoles = columns.some((column) => column.compact !== undefined);

  if (hasDeclaredRoles) {
    const unassigned: string[] = [];
    for (const column of columns) {
      switch (column.compact) {
        case "title":
          if (roles.title === undefined) roles.title = column.key;
          else roles.detail.push(column.key);
          break;
        case "trailing":
          if (roles.trailing === undefined) roles.trailing = column.key;
          else roles.detail.push(column.key);
          break;
        case "group":
          if (roles.group === undefined) roles.group = column.key;
          else roles.detail.push(column.key);
          break;
        case "leading":
          if (roles.leading === undefined) roles.leading = column.key;
          else roles.detail.push(column.key);
          break;
        case "preview":
          if (roles.preview === undefined) roles.preview = column.key;
          else roles.detail.push(column.key);
          break;
        case "meta":
          roles.meta.push(column.key);
          break;
        case "detail":
          roles.detail.push(column.key);
          break;
        case "hidden":
          break;
        case undefined:
          unassigned.push(column.key);
          break;
      }
    }
    if (roles.title === undefined) roles.title = unassigned.shift();
    // Unassigned columns keep their place relative to explicit `detail` ones.
    const detailSet = new Set([...roles.detail, ...unassigned]);
    roles.detail = columns.map((column) => column.key).filter((key) => detailSet.has(key));
    return roles;
  }

  const [first, ...rest] = columns;
  if (!first) return roles;
  roles.title = first.key;
  roles.trailing = rest.find((column) => column.hasAggregate)?.key;
  for (const column of rest) {
    if (column.key === roles.trailing) continue;
    if (column.hasValue && roles.meta.length < FALLBACK_META_COUNT) roles.meta.push(column.key);
    else roles.detail.push(column.key);
  }
  return roles;
}

/** A run of adjacent rows sharing one group key. */
export interface RowGroup<T> {
  key: CellValue;
  rows: T[];
}

/**
 * Splits rows into runs of adjacent rows that share `getGroupKey`, in order.
 *
 * Like `computeRowBands`, a group is a *consecutive* run — the same key coming
 * back after a different one starts a new group — because the groups are drawn
 * as headers over the rows exactly as they sit on screen. Keys compare with
 * `Object.is`.
 */
export function groupConsecutive<T>(rows: T[], getGroupKey: (row: T) => CellValue): RowGroup<T>[] {
  const groups: RowGroup<T>[] = [];
  for (const row of rows) {
    const key = getGroupKey(row);
    const last = groups[groups.length - 1];
    if (last && Object.is(last.key, key)) last.rows.push(row);
    else groups.push({ key, rows: [row] });
  }
  return groups;
}

/** Escapes one value for CSV, quoting only when the text needs it. */
export function toCsvField(value: CellValue): string {
  const text = value === null ? "" : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Joins rows of already-stringified cells into CSV text with CRLF line endings. */
export function toCsv(header: string[], rows: CellValue[][]): string {
  const lines = [header.map(toCsvField).join(",")];
  for (const row of rows) lines.push(row.map(toCsvField).join(","));
  return lines.join("\r\n");
}
