// The Journal's at-a-glance line: one sentence in the one-screen hero, beside the
// module name, saying how big the journal is and how recently it was written in.
// "8,361 entries · last written today".
//
// Two reads, both cheap: a COUNT and the single newest entry. Deliberately not the
// Statistics card's tally, which runs four counts the line doesn't show.

import type { JournalRepository } from "./ports";

export interface JournalGlance {
  totalCount: number;
  /** The newest entry's journal date ("YYYY-MM-DD"), absent when the journal is empty. */
  lastEntryDate?: string;
  /**
   * Whole days from `lastEntryDate` to today. 0 is today; negative when the newest
   * entry is dated in the future (a planned appointment). Absent with the date.
   */
  daysSinceLastEntry?: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Days from `from` to `to`, both "YYYY-MM-DD". UTC on both sides, so no DST drift. */
function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}

/** `today` is "YYYY-MM-DD" (`todayIsoLocal()`), injected so tests don't read the clock. */
export function getJournalGlance(
  repo: Pick<JournalRepository, "countAllEntries" | "listRecentEntries">,
  today: string,
): JournalGlance {
  const totalCount = repo.countAllEntries();
  const newest = totalCount > 0 ? repo.listRecentEntries(1)[0] : undefined;
  if (!newest) return { totalCount };
  return {
    totalCount,
    lastEntryDate: newest.date,
    daysSinceLastEntry: daysBetween(newest.date, today),
  };
}

/** The line itself. Shared so the CLI and the hero say exactly the same thing. */
export function describeJournalGlance(glance: JournalGlance): string {
  const count = `${glance.totalCount.toLocaleString("en-US")} ${glance.totalCount === 1 ? "entry" : "entries"}`;
  if (glance.lastEntryDate === undefined || glance.daysSinceLastEntry === undefined) {
    return "No entries yet";
  }
  const days = glance.daysSinceLastEntry;
  const when =
    days < 0
      ? `newest dated ${glance.lastEntryDate}`
      : days === 0
        ? "last written today"
        : days === 1
          ? "last written yesterday"
          : `last written ${days} days ago`;
  return `${count} · ${when}`;
}
