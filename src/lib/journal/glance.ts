// The Journal's at-a-glance line: one sentence in the one-screen hero, beside the
// module name, saying how big the journal is and how recently it was written in.
// "8,361 entries · last written today".
//
// Two reads, both cheap: a COUNT and the single newest entry. Deliberately not the
// Statistics card's tally, which runs four counts the line doesn't show. The wording
// comes from `src/lib/shared/glance.ts`, shared with every module's line.

import { daysBetweenIsoDates, describeDaysAgo, formatCount } from "../shared/glance";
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
    daysSinceLastEntry: daysBetweenIsoDates(newest.date, today),
  };
}

/** The line itself. Shared so the CLI and the hero say exactly the same thing. */
export function describeJournalGlance(glance: JournalGlance): string {
  if (glance.lastEntryDate === undefined || glance.daysSinceLastEntry === undefined) {
    return "No entries yet";
  }
  const ago = describeDaysAgo(glance.daysSinceLastEntry);
  const when = ago ? `last written ${ago}` : `newest dated ${glance.lastEntryDate}`;
  return `${formatCount(glance.totalCount, "entry", "entries")} · ${when}`;
}
