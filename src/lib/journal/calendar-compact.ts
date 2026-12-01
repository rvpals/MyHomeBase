// The phone Calendar's decisions, as pure functions.
//
// The compact layout (journal-calendar-view-compact.tsx) draws a dot-only month,
// a folded week strip and a two-line day list. What goes in a dot row, which
// scopes a phone offers, what a row's second line says and what counts as a
// swipe are choices, not markup — so they live here, with tests, and the view
// only maps over the answers. See compact-screen-coding-guide.md and
// docs/mockups/journal-calendar-compact-mockup.html.

import type { TintColor } from "@/lib/shared/tint";
import type { CalendarEntryLabel, JournalCalendarScope } from "./calendar";
import { summarizeNames } from "./entry-summary";

/** How many entry dots a compact day cell draws before switching to a `+`. */
export const CALENDAR_COMPACT_DOT_LIMIT = 3;

/** What a compact day cell's dot row shows. */
export interface CalendarCellDots {
  /** One per entry, in the day's own order, at most the limit. `""` = accent dot. */
  colors: (TintColor | "")[];
  /** How many entries the dots left out. 0 when every entry has a dot. */
  overflow: number;
}

/**
 * One dot per entry, coloured by the entry's category tint, capped at `max`.
 * Throws on a non-positive or fractional `max` — a cell with no room for even one
 * dot is a caller bug, not a layout.
 */
export function calendarCellDots(
  entries: readonly Pick<CalendarEntryLabel, "color">[],
  max: number = CALENDAR_COMPACT_DOT_LIMIT,
): CalendarCellDots {
  if (!Number.isInteger(max) || max < 1) {
    throw new Error(`calendarCellDots: max must be a positive integer, got ${max}.`);
  }
  return {
    colors: entries.slice(0, max).map((entry) => entry.color),
    overflow: Math.max(0, entries.length - max),
  };
}

/** The ranges the phone offers. 5 Weeks is desktop-only — the folded week covers "around now". */
export const COMPACT_CALENDAR_SCOPES = ["week", "month", "year"] as const;

export type CompactCalendarScope = (typeof COMPACT_CALENDAR_SCOPES)[number];

/**
 * The scope a phone shows for a requested one. A `?scope=weeks` link opened on a
 * phone (a shared URL, a bookmark from the desktop) lands on the month that
 * contains it rather than a range the phone can't draw.
 */
export function compactCalendarScope(scope: JournalCalendarScope): CompactCalendarScope {
  return scope === "weeks" ? "month" : scope;
}

/** The fields a day-list row's second line reads. */
export interface CalendarRowSource {
  categories: readonly string[];
  tags: readonly string[];
  placeName: string;
}

/** How many category/tag names the second line names before folding into `+N`. */
const ROW_NAMES_SHOWN = 3;

/**
 * The muted second line of a compact day-list row: "Family · Swim · trip +1 · Princeton".
 * Categories then tags (the order the Entries list's line two uses), then the
 * place. `""` when the entry has none of the three, so the view can leave the
 * line blank rather than print a lone separator.
 */
export function summarizeCalendarRow(entry: CalendarRowSource): string {
  const names = summarizeNames([...entry.categories, ...entry.tags], ROW_NAMES_SHOWN);
  const parts: string[] = [];
  if (names.label !== "") parts.push(names.more > 0 ? `${names.label} +${names.more}` : names.label);
  const place = entry.placeName.trim();
  if (place !== "") parts.push(place);
  return parts.join(" · ");
}

/** The shortest horizontal drag, in CSS pixels, that counts as a swipe. */
export const CALENDAR_SWIPE_MIN_PX = 50;

/**
 * Turns a finished drag into a period step: `1` (next) for a leftward swipe,
 * `-1` (previous) for a rightward one, `0` for anything else.
 *
 * A drag only counts when it is long enough and clearly sideways — at least 1.5×
 * as wide as it is tall — so scrolling the page down past the grid never flips
 * the month. Non-finite input (a cancelled pointer) is `0`.
 */
export function calendarSwipeStep(dx: number, dy: number): -1 | 0 | 1 {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return 0;
  if (Math.abs(dx) < CALENDAR_SWIPE_MIN_PX) return 0;
  if (Math.abs(dx) < Math.abs(dy) * 1.5) return 0;
  return dx < 0 ? 1 : -1;
}
