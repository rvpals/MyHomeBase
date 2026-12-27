// The pieces every module's at-a-glance line is built from: the one-screen hero's
// `heroSummary` ("312 documents · last filed 3 days ago", new_module_ui.md §1c).
//
// Each module keeps its own `glance.ts` (what to count, which verb), and they all
// phrase counts and recency through these, so "yesterday" means the same thing on
// every module.

import { toIsoDateLocal } from "./date";
import { parseUtcStamp } from "./utc-display";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole days from `from` to `to`, both "YYYY-MM-DD". UTC on both sides, so no DST drift. */
export function daysBetweenIsoDates(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}

/**
 * The local calendar date of a `datetime('now')` stamp ("2026-12-26 03:10:00", UTC),
 * as "YYYY-MM-DD". A row written at 11 p.m. local is already "tomorrow" in UTC; taking
 * the stamp's first ten characters would say so. Undefined for anything unparseable.
 */
export function localDateOfUtcStamp(stamp: string, toLocalDate: (date: Date) => string = toIsoDateLocal): string | undefined {
  const instant = parseUtcStamp(stamp);
  return instant ? toLocalDate(instant) : undefined;
}

/** "today", "yesterday", "N days ago". Undefined for a future date: the caller words that. */
export function describeDaysAgo(days: number): string | undefined {
  if (days < 0) return undefined;
  if (days === 0) return "today";
  if (days === 1) return "yesterday";
  return `${days} days ago`;
}

/** "8,361 entries", "1 entry". Grouped with commas whatever the server's locale. */
export function formatCount(count: number, singular: string, plural: string): string {
  return `${count.toLocaleString("en-US")} ${count === 1 ? singular : plural}`;
}
