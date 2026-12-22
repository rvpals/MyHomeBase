// Video ID <-> DMM content ID: the rules a lookup on r18.dev needs.
//
// Ported from Javinizer-Go (MIT, Copyright (c) 2026 Javinizer contributors):
// `r18devdump/content_id_candidates.go` (ContentIDCandidates, SplitSeriesAndNumber) and
// `scraper/r18dev/r18dev.go` (normalizeID, stripDMMPrefix, contentIDCoreMatch,
// variationCoreMatches). Left out on purpose: the remaster (`-HD`/`AI`) and T28 handling,
// which this app's file names don't use — see JAVINIZER_PORTING_PLAN.md.
//
// Pure: strings in, strings out.

import type { ContentIdPrefixLookup } from "./content-id-prefixes";

const CONTENT_ID_FULL = /^(\d*)([a-z]+)(\d+)(.*)$/;
const UNDERSCORE_PREFIX = /^([a-z])_(\d+)([a-z]+)(\d+)(.*)$/;
const DMM_NUMERIC_PREFIX = /^(\d+)([a-zA-Z].*)$/;
const UNDERSCORE_CONTENT_ID = /^[a-z]_\d+[a-z]+\d+/;
const COMPOUND_CONTENT_ID =
  /^(?:\d+[a-z]+\d+(?:[a-z]+\d+)+|[a-z]+\d+(?:(?:sp|br|b)?tk\d|(?:re|jo)\d{2}|an\d{2}v\d{2}))$/;

const isAlpha = (value: string) => /^[A-Za-z]+$/.test(value);
const isDigits = (value: string) => /^\d+$/.test(value);

/** `IPX-535` -> `ipx535`: lower-case, no dashes, no whitespace. */
export function compactVideoId(id: string): string {
  return id.toLowerCase().replace(/-/g, "").replace(/\s+/g, "");
}

/** `118abp00420` -> `abp00420`: drops DMM's numeric label prefix, if any. */
export function stripDmmPrefix(id: string): string {
  const match = DMM_NUMERIC_PREFIX.exec(id);
  return match ? match[2] : id;
}

/** The lookup forms r18.dev's `dvd_id=` endpoint is tried with, de-duplicated, in order. */
export function dvdIdVariations(id: string): string[] {
  return [...new Set([compactVideoId(id), compactVideoId(stripDmmPrefix(id))])];
}

/**
 * Splits `START-575` into `["START", "575"]`, or a compact form (`ipx535`,
 * `118abp00420`) by its letters and digits. `["", ""]` when it has neither shape.
 */
export function splitSeriesAndNumber(id: string): [series: string, number: string] {
  const dash = id.indexOf("-");
  if (dash > 0) {
    const series = id.slice(0, dash);
    const number = id.slice(dash + 1);
    if (isAlpha(series) && isDigits(number)) return [series, number];
  }
  const match = CONTENT_ID_FULL.exec(id.toLowerCase());
  if (match && (match[4] === "" || isAlpha(match[4]))) return [match[2], match[3]];
  return ["", ""];
}

/** A content ID's shape: `h_1472smkcx003`, or one starting with a digit. */
function looksLikeContentId(direct: string): boolean {
  return UNDERSCORE_CONTENT_ID.test(direct) || /^[0-9]/.test(direct);
}

/**
 * Every content ID a video ID may have on DMM, most likely first.
 *
 * For each prefix the table lists for the series (`""` and `1` when the series is not
 * in it): `prefix + series + 5-digit number`, then the 3-digit form. `NSIS-0449` ->
 * `nsis00449`, `nsis449`, `1nsis00449`, `1nsis449`. A raw content ID given as the ID
 * goes first.
 */
export function contentIdCandidates(id: string, prefixes: ContentIdPrefixLookup): string[] {
  const direct = compactVideoId(id);
  let [series, number] = splitSeriesAndNumber(id.trim());
  if ((series === "" || number === "") && direct !== "") [series, number] = splitSeriesAndNumber(direct);
  if (series === "" || number === "") {
    return UNDERSCORE_CONTENT_ID.test(direct) || COMPOUND_CONTENT_ID.test(direct) ? [direct] : [];
  }

  series = series.toLowerCase();
  const value = Number.parseInt(number, 10);
  if (!Number.isFinite(value)) return [];
  const padded5 = String(value).padStart(5, "0");
  const padded3 = String(value).padStart(3, "0");

  const variations: string[] = [];
  for (const prefix of prefixes.get(series) ?? ["", "1"]) {
    for (const candidate of [`${prefix}${series}${padded5}`, `${prefix}${series}${padded3}`]) {
      if (!variations.includes(candidate)) variations.push(candidate);
    }
  }
  if (direct === "") return variations;
  if (looksLikeContentId(direct)) return [direct, ...variations.filter((candidate) => candidate !== direct)];
  return variations.includes(direct) ? variations : [...variations, direct];
}

/**
 * Whether a content ID is the same video as a compact video ID, ignoring the label
 * prefix and zero padding: `1ipx00535` matches `ipx535`, never `ipx536` or `ipxx535`.
 */
export function contentIdCoreMatch(contentId: string, expectedCompactId: string): boolean {
  if (contentId === "") return false;
  const stripped = stripDmmPrefix(contentId).toLowerCase();
  let contentSeries: string;
  let contentNumber: string;
  const underscore = UNDERSCORE_PREFIX.exec(stripped);
  const full = CONTENT_ID_FULL.exec(stripped);
  if (underscore) {
    contentSeries = underscore[3];
    contentNumber = underscore[4];
  } else if (full) {
    contentSeries = full[2];
    contentNumber = full[3];
  } else {
    return false;
  }
  const [series, number] = splitSeriesAndNumber(expectedCompactId);
  if (series === "" || contentSeries !== series.toLowerCase()) return false;
  return Number.parseInt(contentNumber, 10) === Number.parseInt(number, 10);
}

/**
 * Whether a reply naming `dvdId` / `contentId` is the video asked for, as a compact ID.
 * The reply's own `dvd_id` decides when it has one; otherwise its content ID must match.
 */
export function replyMatchesVideoId(reply: { dvdId: string; contentId: string }, compactId: string): boolean {
  if (reply.dvdId !== "" && compactVideoId(reply.dvdId) === compactId) return true;
  return (
    (reply.contentId !== "" && reply.contentId.toLowerCase() === compactId) ||
    contentIdCoreMatch(reply.contentId, compactId)
  );
}

/**
 * Whether two display IDs name the same video, ignoring case, separators and zero
 * padding: `NSIS-0449` and `NSIS-449` do; `NSIS-0449` and `NSIS-0450` don't. Undecidable
 * shapes compare as plain compact strings.
 */
export function sameVideoId(a: string, b: string): boolean {
  const [seriesA, numberA] = splitSeriesAndNumber(compactVideoId(a));
  const [seriesB, numberB] = splitSeriesAndNumber(compactVideoId(b));
  if (seriesA === "" || seriesB === "") return compactVideoId(a) === compactVideoId(b);
  return seriesA === seriesB && Number.parseInt(numberA, 10) === Number.parseInt(numberB, 10);
}

/**
 * A content ID as a display ID, for a reply with no `dvd_id`: the prefix dropped, the
 * letters upper-cased, the number unpadded to at least three digits.
 * `118abp00420` -> `ABP-420`, `h_1472smkcx003` -> `SMKCX-003`.
 */
export function contentIdToVideoId(contentId: string): string {
  const lower = contentId.toLowerCase();
  const underscore = UNDERSCORE_PREFIX.exec(lower);
  const parts = underscore
    ? { series: underscore[3], number: underscore[4], rest: underscore[5] }
    : (() => {
        const match = CONTENT_ID_FULL.exec(stripDmmPrefix(lower));
        return match ? { series: match[2], number: match[3], rest: match[4] } : undefined;
      })();
  if (!parts) return contentId.toUpperCase();
  const number = String(Number.parseInt(parts.number, 10)).padStart(3, "0");
  return `${parts.series.toUpperCase()}-${number}${parts.rest.toUpperCase()}`;
}
