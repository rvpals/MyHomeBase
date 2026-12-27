// Clips' at-a-glance line, in the one-screen hero beside the module name
// (new_module_ui.md §1c): "214 clips · last kept yesterday".
//
// "Kept" is the module's own word, and means the newest clip's `created_at`: editing an
// old clip is not keeping a new one. One aggregate read (`getClipTally`). It replaced
// the Home screen's "Clips kept N" box (2026-12-26), which counted the filtered list.

import { daysBetweenIsoDates, describeDaysAgo, formatCount, localDateOfUtcStamp } from "../shared/glance";
import type { ClipsRepository } from "./ports";

export interface ClipsGlance {
  totalCount: number;
  /** The local date the newest clip was kept, "YYYY-MM-DD". Absent when there are none. */
  lastKeptDate?: string;
  /** Whole days from `lastKeptDate` to today. Absent with the date. */
  daysSinceLastKept?: number;
}

/**
 * `today` is "YYYY-MM-DD" (`todayIsoLocal()`); `toLocalDate` turns a UTC stamp into
 * the reader's local date. Both injected so tests read neither the clock nor the zone.
 */
export function getClipsGlance(
  repo: Pick<ClipsRepository, "getClipTally">,
  today: string,
  toLocalDate?: (date: Date) => string,
): ClipsGlance {
  const tally = repo.getClipTally();
  const lastKeptDate =
    tally.newestCreatedAt === undefined ? undefined : localDateOfUtcStamp(tally.newestCreatedAt, toLocalDate);
  if (lastKeptDate === undefined) return { totalCount: tally.count };
  return { totalCount: tally.count, lastKeptDate, daysSinceLastKept: daysBetweenIsoDates(lastKeptDate, today) };
}

export function describeClipsGlance(glance: ClipsGlance): string {
  if (glance.totalCount === 0) return "No clips yet";
  const count = formatCount(glance.totalCount, "clip", "clips");
  const ago = glance.daysSinceLastKept === undefined ? undefined : describeDaysAgo(glance.daysSinceLastKept);
  // A clock set back can put the newest stamp after "today"; say the count alone.
  return ago ? `${count} · last kept ${ago}` : count;
}
