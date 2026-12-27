// The Code Library's at-a-glance line, in the one-screen hero beside the module name
// (new_module_ui.md §1c): "87 snippets · last added 5 days ago".
//
// "Added" is the newest snippet's `created_at`: editing an old snippet is not adding
// one. One aggregate read (`getSnippetTally`).

import { daysBetweenIsoDates, describeDaysAgo, formatCount, localDateOfUtcStamp } from "../shared/glance";
import type { CodeLibraryRepository } from "./ports";

export interface CodeLibraryGlance {
  totalCount: number;
  /** The local date the newest snippet was added, "YYYY-MM-DD". Absent when there are none. */
  lastAddedDate?: string;
  /** Whole days from `lastAddedDate` to today. Absent with the date. */
  daysSinceLastAdded?: number;
}

/**
 * `today` is "YYYY-MM-DD" (`todayIsoLocal()`); `toLocalDate` turns a UTC stamp into
 * the reader's local date. Both injected so tests read neither the clock nor the zone.
 */
export function getCodeLibraryGlance(
  repo: Pick<CodeLibraryRepository, "getSnippetTally">,
  today: string,
  toLocalDate?: (date: Date) => string,
): CodeLibraryGlance {
  const tally = repo.getSnippetTally();
  const lastAddedDate =
    tally.newestCreatedAt === undefined ? undefined : localDateOfUtcStamp(tally.newestCreatedAt, toLocalDate);
  if (lastAddedDate === undefined) return { totalCount: tally.count };
  return { totalCount: tally.count, lastAddedDate, daysSinceLastAdded: daysBetweenIsoDates(lastAddedDate, today) };
}

export function describeCodeLibraryGlance(glance: CodeLibraryGlance): string {
  if (glance.totalCount === 0) return "No snippets yet";
  const count = formatCount(glance.totalCount, "snippet", "snippets");
  const ago = glance.daysSinceLastAdded === undefined ? undefined : describeDaysAgo(glance.daysSinceLastAdded);
  // A clock set back can put the newest stamp after "today"; say the count alone.
  return ago ? `${count} · last added ${ago}` : count;
}
