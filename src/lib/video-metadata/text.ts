// Small text rules every source shares. Pure.
//
// `cleanText` and `parseFlexibleDate` follow Javinizer-Go (MIT, Copyright (c) 2026
// Javinizer contributors), `scraperutil.CleanString` and `scraperutil.ParseDate`.

import type { ScrapedActress } from "./types";

/** Non-breaking spaces to spaces, trimmed, runs of space collapsed. */
export function cleanText(value: string | undefined | null): string {
  return (value ?? "").replace(/\u00a0/g, " ").split(/\s+/).filter((word) => word !== "").join(" ");
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

/** HTML entities (`&amp;`, `&#x54;`, `&#84;`) decoded. Unknown named ones are kept as written. */
export function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
    if (code[0] === "#") {
      const value = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(value) && value > 0 && value <= 0x10ffff ? String.fromCodePoint(value) : whole;
    }
    return ENTITIES[code.toLowerCase()] ?? whole;
  });
}

/** Tags removed (Javinizer's `StripTags`). */
export function stripTags(html: string): string {
  return html.replace(/<[^>]*>/g, "");
}

/** A string's length in UTF-8 bytes — Javinizer's limits count bytes, not characters. */
export function byteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

/** The first non-blank value, cleaned, or `""`. */
export function firstOf(...values: (string | undefined | null)[]): string {
  for (const value of values) {
    const cleaned = cleanText(value);
    if (cleaned !== "") return cleaned;
  }
  return "";
}

/** Cleaned, blanks dropped, exact duplicates dropped, order kept. */
export function uniqueCleaned(values: readonly (string | undefined | null)[]): string[] {
  const out: string[] = [];
  for (const value of values) {
    const cleaned = cleanText(value);
    if (cleaned !== "" && !out.includes(cleaned)) out.push(cleaned);
  }
  return out;
}

const pad = (value: number) => String(value).padStart(2, "0");

function isoDate(year: number, month: number, day: number): string {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return "";
  return `${year}-${pad(month)}-${pad(day)}`;
}

/**
 * A date written any of the ways these sites write one, as `YYYY-MM-DD`, or `""`:
 * `2024-01-15`, `2024/01/15`, `2024.01.15`, `01-15-2024`, `1-15-2024`, and an ISO
 * timestamp (`2020-09-13T00:00:00+09:00`, its date part). An impossible date is `""`.
 */
export function parseFlexibleDate(text: string): string {
  const value = text.trim();
  const yearFirst = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:$|[T ])/.exec(value);
  if (yearFirst) return isoDate(Number(yearFirst[1]), Number(yearFirst[2]), Number(yearFirst[3]));
  const monthFirst = /^(\d{1,2})-(\d{1,2})-(\d{4})$/.exec(value);
  if (monthFirst) return isoDate(Number(monthFirst[3]), Number(monthFirst[1]), Number(monthFirst[2]));
  return "";
}

/** Whether a name is written in Japanese script (kanji, hiragana or katakana). */
export function isJapaneseName(name: string): boolean {
  return /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(name);
}

/**
 * A performer from a bare name (Javinizer's `ActressFromName`): a Japanese name is also
 * the Japanese name; a romaji one has none.
 */
export function actressFromName(name: string, thumbUrl = ""): ScrapedActress {
  const cleaned = cleanText(name);
  return { name: cleaned, japaneseName: isJapaneseName(cleaned) ? cleaned : "", thumbUrl };
}

/** `raw` made absolute against `base` (`//host/x` gets `https:`), or `""` when it can't be. */
export function resolveUrl(base: string, raw: string | undefined | null): string {
  const value = (raw ?? "").trim();
  if (value === "") return "";
  try {
    return new URL(value.startsWith("//") ? `https:${value}` : value, base).toString();
  } catch {
    return "";
  }
}

const IMAGE_EXTENSION = /\.(?:jpe?g|png|webp|gif|bmp|avif)$/i;

/** Whether a URL's path ends in a picture's extension. */
export function isImageUrl(url: string): boolean {
  try {
    return IMAGE_EXTENSION.test(new URL(url).pathname);
  } catch {
    return false;
  }
}
