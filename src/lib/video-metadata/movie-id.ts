// Whether two video IDs name the same title — the guard every source uses to refuse a
// page for a DIFFERENT video (asking for BF-342 and landing on ABF-342), and to pick the
// right row out of a search result list.
//
// Ported line for line from Javinizer-Go (MIT, Copyright (c) 2026 Javinizer
// contributors), `internal/scraperutil/movie_id.go`. Its test tables are this file's.
//
// Pure: strings in, grades out.

const DMM_CHANNEL_PREFIX = /^[hn]_\d+/;
const SEPARATED_ID = /^(\d*)([a-z]+\d*)[-_ ]+(\d+)[-_ ]?([a-z]{0,3})$/;
const COMPACT_ID = /^(\d*)([a-z]+)(\d+)([a-z]{0,3})$/;
const DMM_NUMBER_WIDTH = 5;

/** How two IDs relate, worst to best. A higher grade is a closer match. */
export const MovieIdMatch = {
  /** Different titles. */
  Conflict: 0,
  /** The same series and number with different trailing letters (IPX-535 / IPX-535Z). */
  SuffixDiffers: 1,
  /** Can't be judged: one is empty, or neither is a label-number ID and they differ. */
  Unknown: 2,
  /** The same title with the label prefix on one side only (LUXU-1500 / 259LUXU-1500). */
  PrefixMissing: 3,
  /** The same title once case, separators, zero padding and HD/H are ignored. */
  Exact: 4,
} as const;
export type MovieIdMatch = (typeof MovieIdMatch)[keyof typeof MovieIdMatch];

interface ParsedId {
  prefix: string;
  series: string;
  number: string;
  suffix: string;
  /** Series + number as written, for a compact ID whose series may end in digits. */
  run: string;
}

function trimNumber(number: string): string {
  const trimmed = number.replace(/^0+/, "");
  return trimmed === "" ? "0" : trimmed;
}

function parseMovieId(raw: string): ParsedId | undefined {
  let id = raw.trim().toLowerCase();
  const parsed: ParsedId = { prefix: "", series: "", number: "", suffix: "", run: "" };
  const channel = DMM_CHANNEL_PREFIX.exec(id)?.[0];
  if (channel) {
    parsed.prefix = channel.replace(/_/g, "");
    id = id.slice(channel.length);
  }
  let number: string;
  const separated = SEPARATED_ID.exec(id);
  const compact = separated ? null : COMPACT_ID.exec(id.replace(/_/g, ""));
  if (separated) {
    parsed.prefix += separated[1];
    [parsed.series, number, parsed.suffix] = [separated[2], separated[3], separated[4]];
  } else if (compact) {
    parsed.prefix += compact[1];
    [parsed.series, number, parsed.suffix] = [compact[2], compact[3], compact[4]];
    parsed.run = compact[2] + compact[3];
    const extra = number.length - DMM_NUMBER_WIDTH;
    if (extra > 0) {
      parsed.series += number.slice(0, extra);
      number = number.slice(extra);
    }
  } else {
    return undefined;
  }
  parsed.number = trimNumber(number);
  if (parsed.suffix.endsWith("hd")) parsed.suffix = parsed.suffix.slice(0, -1);
  return parsed;
}

/** `a`, plus — for a compact ID — the reading that splits it at `b`'s digit-ending series. */
function readings(a: ParsedId, b: ParsedId): ParsedId[] {
  const out = [a];
  if (a.run !== "" && b.series !== b.series.replace(/\d+$/, "") && a.run.length > b.series.length && a.run.startsWith(b.series)) {
    out.push({ ...a, series: b.series, number: trimNumber(a.run.slice(b.series.length)) });
  }
  return out;
}

function matchParsed(a: ParsedId, b: ParsedId): MovieIdMatch {
  const prefixMissing = a.prefix !== b.prefix;
  if (a.series !== b.series || a.number !== b.number || (prefixMissing && a.prefix !== "" && b.prefix !== "")) {
    return MovieIdMatch.Conflict;
  }
  if (a.suffix !== b.suffix) return MovieIdMatch.SuffixDiffers;
  if (prefixMissing) return MovieIdMatch.PrefixMissing;
  return MovieIdMatch.Exact;
}

function unlabeledKey(id: string): string {
  return id.toLowerCase().replace(/[^a-z0-9_]/g, "");
}

function unknownUnlessPresent(id: string): MovieIdMatch {
  return unlabeledKey(id) === "" ? MovieIdMatch.Unknown : MovieIdMatch.Conflict;
}

/** Grades whether two IDs name the same title. */
export function matchMovieId(a: string, b: string): MovieIdMatch {
  const parsedA = parseMovieId(a);
  const parsedB = parseMovieId(b);
  if (parsedA && parsedB) {
    let best: MovieIdMatch = MovieIdMatch.Conflict;
    for (const readingA of readings(parsedA, parsedB)) {
      for (const readingB of readings(parsedB, parsedA)) {
        best = Math.max(best, matchParsed(readingA, readingB)) as MovieIdMatch;
      }
    }
    return best;
  }
  if (parsedA) return unknownUnlessPresent(b);
  if (parsedB) return unknownUnlessPresent(a);
  const keyA = unlabeledKey(a);
  return keyA !== "" && keyA === unlabeledKey(b) ? MovieIdMatch.Exact : MovieIdMatch.Unknown;
}

/** Whether two IDs name the same title (exact, or one lacks the label prefix). */
export function sameMovieId(a: string, b: string): boolean {
  return matchMovieId(a, b) >= MovieIdMatch.PrefixMissing;
}

/** Whether two IDs clearly name different titles. */
export function movieIdsConflict(a: string, b: string): boolean {
  return matchMovieId(a, b) === MovieIdMatch.Conflict;
}

/**
 * Picks, among search results, the one that best matches a wanted ID: the highest grade
 * wins, so an exact match beats one lacking the label prefix. Two different titles tied
 * at the top make the pick ambiguous, and nothing is picked.
 */
export class MovieIdPicker {
  private grade: number = MovieIdMatch.PrefixMissing - 1;
  private id = "";
  private value = "";
  private ambiguous = false;

  constructor(private readonly want: string) {}

  /** Considers a result `value` (its URL, say), named by any of `ids` (its text, its link). */
  offer(value: string, ...ids: string[]): void {
    for (const id of ids) {
      const grade = matchMovieId(id, this.want);
      if (grade < MovieIdMatch.PrefixMissing || grade < this.grade) continue;
      if (grade > this.grade) {
        [this.grade, this.id, this.value, this.ambiguous] = [grade, id, value, false];
      } else if (value !== this.value && !sameMovieId(id, this.id)) {
        this.ambiguous = true;
      }
    }
  }

  /** The best result's value, or `undefined` when none names the wanted title or two tie. */
  pick(): string | undefined {
    return this.value === "" || this.ambiguous ? undefined : this.value;
  }
}
