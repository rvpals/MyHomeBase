// The calendar import's high-water mark: the latest event date any import has
// written or refreshed, kept in `sys_app_state` (migration 0200) so the next
// import can start from there instead of re-reading years of calendar.
//
// The mark is a convenience, not a guard. Re-importing is already idempotent on
// the VEVENT UID (ics-import.ts), which is why the suggested From date can safely
// overlap the mark by a few days to catch events added or moved after the last run.

import { advanceDateState, getState, type AppStateRepository } from "@/lib/app-state";
import type { ImportSummary } from "@/lib/csv-import";
import type { IcsEvent } from "./types";

/** The `sys_app_state` key. Permanent once a row exists — don't rename. */
export const ICS_LAST_EVENT_DATE_KEY = "journal.ics.last_event_date";

/** How far before the mark the suggested From date starts. Fixed by decision (0200). */
export const ICS_FROM_DATE_OVERLAP_DAYS = 7;

/**
 * The latest date among the events this import actually wrote — `imported` or
 * `updated` — or `undefined` if it wrote none.
 *
 * `summary.results[].rowNumber` is the event's 1-based position in `events`, as
 * `importIcsEvents` numbers it, so `events` must be the same list it was given.
 */
export function latestImportedEventDate(
  events: readonly IcsEvent[],
  summary: ImportSummary,
): string | undefined {
  let latest: string | undefined;
  for (const result of summary.results) {
    if (result.status === "skipped") continue;
    const date = events[result.rowNumber - 1]?.date ?? "";
    if (date !== "" && (latest === undefined || date > latest)) latest = date;
  }
  return latest;
}

/**
 * Advances the stored mark after an import and returns the value now stored
 * (`undefined` if nothing was ever recorded). Never moves the mark backward, so
 * re-importing an older range leaves it alone.
 *
 * The one call both the web action and the CLI make after `importIcsEvents`.
 */
export function recordIcsImportMark(
  stateRepo: AppStateRepository,
  events: readonly IcsEvent[],
  summary: ImportSummary,
): string | undefined {
  const latest = latestImportedEventDate(events, summary);
  if (latest === undefined) return getState(stateRepo, ICS_LAST_EVENT_DATE_KEY);
  return advanceDateState(stateRepo, ICS_LAST_EVENT_DATE_KEY, latest);
}

/** The recorded mark, or `undefined` if no import has recorded one. */
export function getIcsImportMark(stateRepo: AppStateRepository): string | undefined {
  return getState(stateRepo, ICS_LAST_EVENT_DATE_KEY);
}

/**
 * The From date the import screen should start with: the mark minus the
 * overlap, or `""` (no lower bound) when there is no usable mark.
 *
 * Calendar arithmetic in UTC so a DST change can't shift the result by a day.
 */
export function suggestIcsFromDate(
  lastEventDate: string | undefined,
  overlapDays: number = ICS_FROM_DATE_OVERLAP_DAYS,
): string {
  if (lastEventDate === undefined || !/^\d{4}-\d{2}-\d{2}$/.test(lastEventDate)) return "";
  const [year, month, day] = lastEventDate.split("-").map(Number);
  const time = Date.UTC(year, month - 1, day - overlapDays);
  if (!Number.isFinite(time)) return "";
  return new Date(time).toISOString().slice(0, 10);
}
