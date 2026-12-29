// The calendar import's mark: the date the last import ran, kept in
// `sys_app_state` (migration 0200) so the next import can start from there
// instead of re-reading years of calendar.
//
// It records the *run* date, not the latest event written: a calendar holds
// future entries, and an event-date mark in the future would push the next
// From date past anything added in between.
//
// The mark is a convenience, not a guard. Re-importing is already idempotent on
// the VEVENT UID (ics-import.ts), which is why the suggested From date can safely
// overlap the mark by a few days to catch events added or moved after the last run.

import { advanceDateState, getState, type AppStateRepository } from "@/lib/app-state";
import { todayIsoLocal } from "@/lib/shared/date";

/** The `sys_app_state` key for the last import's run date. Permanent — don't rename. */
export const ICS_LAST_IMPORT_DATE_KEY = "journal.ics.last_import_date";

/**
 * The earlier mark: the latest event date an import wrote. No longer written;
 * read only as a fallback until the first import under the run-date rule.
 * Permanent once a row exists — don't rename or reuse.
 */
export const ICS_LAST_EVENT_DATE_KEY = "journal.ics.last_event_date";

/** How far before the mark the suggested From date starts. Fixed by decision (0200). */
export const ICS_FROM_DATE_OVERLAP_DAYS = 7;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Records today (local calendar) as the last import date and returns it.
 * Called after every import that completed, even one that wrote nothing — the
 * calendar was still checked up to today. Never moves the mark backward.
 *
 * The one call both the web action and the CLI make after `importIcsEvents`.
 */
export function recordIcsImportMark(
  stateRepo: AppStateRepository,
  now: Date = new Date(),
): string {
  return advanceDateState(stateRepo, ICS_LAST_IMPORT_DATE_KEY, todayIsoLocal(now));
}

/**
 * The date the last import ran, or `undefined` if none is recorded.
 *
 * Falls back to the earlier event-date mark only when it isn't in the future:
 * a future event date says nothing about when the import ran, and would make
 * the suggested From date skip events added since.
 */
export function getIcsImportMark(
  stateRepo: AppStateRepository,
  now: Date = new Date(),
): string | undefined {
  const lastImportDate = getState(stateRepo, ICS_LAST_IMPORT_DATE_KEY);
  if (lastImportDate !== undefined && ISO_DATE.test(lastImportDate)) return lastImportDate;

  const legacy = getState(stateRepo, ICS_LAST_EVENT_DATE_KEY);
  if (legacy !== undefined && ISO_DATE.test(legacy) && legacy <= todayIsoLocal(now)) return legacy;
  return undefined;
}

/**
 * The From date the import screen should start with: the mark minus the
 * overlap, or `""` (no lower bound) when there is no usable mark.
 *
 * Calendar arithmetic in UTC so a DST change can't shift the result by a day.
 */
export function suggestIcsFromDate(
  lastImportDate: string | undefined,
  overlapDays: number = ICS_FROM_DATE_OVERLAP_DAYS,
): string {
  if (lastImportDate === undefined || !ISO_DATE.test(lastImportDate)) return "";
  const [year, month, day] = lastImportDate.split("-").map(Number);
  const time = Date.UTC(year, month - 1, day - overlapDays);
  if (!Number.isFinite(time)) return "";
  return new Date(time).toISOString().slice(0, 10);
}
