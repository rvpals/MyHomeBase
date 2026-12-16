import { ENTRY_KINDS, type EntryKind, type FileCenterEntry } from "./types";

// File Center's filter box, parsed once and matched against every row.
//
// Pure, so one grammar serves three callers: the screen filters the open folder in the
// browser on every keystroke, the server applies it to "Include subfolders", and the CLI
// takes the same text as `--filter`. A query is space-separated tokens, all of which
// must match:
//
//   holiday              the name contains "holiday" (any case)
//   *.mkv  IMG_00??.jpg  a wildcard over the whole name (* any run, ? one character)
//   size:>1gb  size:<500kb      bigger / smaller than (b, kb, mb, gb, tb; 1 kb = 1024 b)
//   mod:<30d  mod:>1y           modified within / longer ago than (d, w, m, y)
//   type:video  type:folder     one of the kinds; several type: tokens mean "any of them"
//
// A token that looks like a filter but doesn't parse (`size:big`) is reported in
// `problems` and otherwise ignored, so a half-typed query never empties the list.

export interface FileQuery {
  /** Plain words, lower case. Every one must appear in the name. */
  words: string[];
  /** Wildcard patterns, compiled. Every one must match the whole name. */
  patterns: RegExp[];
  minSize?: number;
  maxSize?: number;
  /** Modified at or after this time (from `mod:<…`), in milliseconds. */
  modifiedSinceMs?: number;
  /** Modified before this time (from `mod:>…`). */
  modifiedBeforeMs?: number;
  /** Empty = any kind. */
  kinds: EntryKind[];
  /** Tokens that looked like filters but couldn't be read, for the screen to show. */
  problems: string[];
}

const SIZE_UNITS: Record<string, number> = {
  "": 1,
  b: 1,
  kb: 1024,
  mb: 1024 ** 2,
  gb: 1024 ** 3,
  tb: 1024 ** 4,
};

const AGE_UNITS_IN_DAYS: Record<string, number> = { d: 1, w: 7, m: 30, y: 365 };
const DAY_MS = 86_400_000;

function escapeRegExp(text: string): string {
  return text.replace(/[.+^${}()|[\]\\]/g, "\\$&");
}

/** `*.mkv` → /^.*\.mkv$/i. Exported for the tests. */
export function wildcardToRegExp(pattern: string): RegExp {
  const body = escapeRegExp(pattern).replace(/\*/g, ".*").replace(/\?/g, ".");
  return new RegExp(`^${body}$`, "i");
}

/**
 * Parses the filter box. `now` anchors `mod:` — passed in, not read, so a test (and a
 * search that runs for a minute) uses one consistent "today".
 */
export function parseFileQuery(text: string, now: Date = new Date()): FileQuery {
  const query: FileQuery = { words: [], patterns: [], kinds: [], problems: [] };

  for (const token of text.trim().split(/\s+/).filter(Boolean)) {
    const lower = token.toLowerCase();
    let match: RegExpMatchArray | null;

    if (lower.startsWith("size:")) {
      match = lower.match(/^size:([<>])(\d+(?:\.\d+)?)(b|kb|mb|gb|tb)?$/);
      if (!match) {
        query.problems.push(`${token} — try size:>1gb or size:<500kb`);
        continue;
      }
      const bytes = Number(match[2]) * SIZE_UNITS[match[3] ?? ""];
      if (match[1] === ">") query.minSize = bytes;
      else query.maxSize = bytes;
    } else if (lower.startsWith("mod:")) {
      match = lower.match(/^mod:([<>])(\d+)([dwmy])$/);
      if (!match) {
        query.problems.push(`${token} — try mod:<30d or mod:>1y`);
        continue;
      }
      const boundary = now.getTime() - Number(match[2]) * AGE_UNITS_IN_DAYS[match[3]] * DAY_MS;
      if (match[1] === "<") query.modifiedSinceMs = boundary;
      else query.modifiedBeforeMs = boundary;
    } else if (lower.startsWith("type:")) {
      const kind = lower.slice(5) as EntryKind;
      if (!ENTRY_KINDS.includes(kind)) {
        query.problems.push(`${token} — try type:${ENTRY_KINDS.join(", type:")}`);
        continue;
      }
      if (!query.kinds.includes(kind)) query.kinds.push(kind);
    } else if (token.includes("*") || token.includes("?")) {
      query.patterns.push(wildcardToRegExp(token));
    } else {
      query.words.push(lower);
    }
  }
  return query;
}

/** Whether the query filters anything at all. */
export function isEmptyQuery(query: FileQuery): boolean {
  return (
    query.words.length === 0 &&
    query.patterns.length === 0 &&
    query.kinds.length === 0 &&
    query.minSize === undefined &&
    query.maxSize === undefined &&
    query.modifiedSinceMs === undefined &&
    query.modifiedBeforeMs === undefined
  );
}

/** Whether the query needs a file's size or date — i.e. a `stat` — to decide. */
export function needsFileFacts(query: FileQuery): boolean {
  return (
    query.minSize !== undefined ||
    query.maxSize !== undefined ||
    query.modifiedSinceMs !== undefined ||
    query.modifiedBeforeMs !== undefined
  );
}

/** The name-only half of a match: words, wildcards and type. No `stat` needed. */
export function matchesName(query: FileQuery, entry: Pick<FileCenterEntry, "name" | "kind">): boolean {
  const lowerName = entry.name.toLowerCase();
  if (!query.words.every((word) => lowerName.includes(word))) return false;
  if (!query.patterns.every((pattern) => pattern.test(entry.name))) return false;
  return query.kinds.length === 0 || query.kinds.includes(entry.kind);
}

/**
 * The size-and-date half. A folder has no size, so any size filter rules it out — a
 * reader asking for `size:>1gb` wants files.
 */
export function matchesFacts(query: FileQuery, entry: Pick<FileCenterEntry, "size" | "modifiedAt" | "isFolder">): boolean {
  if (query.minSize !== undefined || query.maxSize !== undefined) {
    if (entry.isFolder || entry.size === null) return false;
    if (query.minSize !== undefined && entry.size <= query.minSize) return false;
    if (query.maxSize !== undefined && entry.size >= query.maxSize) return false;
  }
  if (query.modifiedSinceMs !== undefined || query.modifiedBeforeMs !== undefined) {
    if (entry.modifiedAt === null) return false;
    const modified = Date.parse(entry.modifiedAt);
    if (query.modifiedSinceMs !== undefined && modified < query.modifiedSinceMs) return false;
    if (query.modifiedBeforeMs !== undefined && modified >= query.modifiedBeforeMs) return false;
  }
  return true;
}

export function matchesQuery(query: FileQuery, entry: FileCenterEntry): boolean {
  return matchesName(query, entry) && matchesFacts(query, entry);
}

export type SortKey = "name" | "size" | "modifiedAt" | "kind";
export interface SortOrder {
  key: SortKey;
  ascending: boolean;
}

const nameCollator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/**
 * Folders first, then by the chosen column, ties broken by name. Natural number order
 * (`IMG_2` before `IMG_10`), which is how a reader expects camera files to sort.
 * Returns a new array.
 */
export function sortEntries(entries: readonly FileCenterEntry[], order: SortOrder): FileCenterEntry[] {
  const direction = order.ascending ? 1 : -1;
  const byName = (a: FileCenterEntry, b: FileCenterEntry) => nameCollator.compare(a.path, b.path);
  return [...entries].sort((a, b) => {
    if (a.isFolder !== b.isFolder) return a.isFolder ? -1 : 1;
    let compared = 0;
    if (order.key === "size") compared = (a.size ?? -1) - (b.size ?? -1);
    else if (order.key === "modifiedAt") compared = (a.modifiedAt ?? "").localeCompare(b.modifiedAt ?? "");
    else if (order.key === "kind") compared = a.kind.localeCompare(b.kind);
    else compared = byName(a, b);
    return (compared || byName(a, b)) * direction;
  });
}
