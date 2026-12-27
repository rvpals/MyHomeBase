// Music Library's at-a-glance line, in the one-screen hero beside the module name
// (new_module_ui.md §1c): "4,210 tracks · last scanned 3 days ago".
//
// "Last scanned" is the newest scan that *completed*: a failed or cancelled run says
// nothing about what the library holds. While the newest run is still going, the line
// says "scanning now" instead. Two reads: `countTracks` and the few most recent scan
// runs (indexed on `started_at`).

import { daysBetweenIsoDates, describeDaysAgo, formatCount, localDateOfUtcStamp } from "../shared/glance";
import type { MusicRepository } from "./ports";

/** How many recent runs to look through for a completed one. */
const RECENT_RUNS = 10;

export interface MusicGlance {
  trackCount: number;
  /** The newest run is still going. */
  isScanning: boolean;
  /** The local date the newest completed scan finished. Absent when none completed lately. */
  lastScannedDate?: string;
  /** Whole days from `lastScannedDate` to today. Absent with the date. */
  daysSinceLastScanned?: number;
}

/**
 * `today` is "YYYY-MM-DD" (`todayIsoLocal()`); `toLocalDate` turns a UTC stamp into
 * the reader's local date. Both injected so tests read neither the clock nor the zone.
 */
export function getMusicGlance(
  repo: Pick<MusicRepository, "countTracks" | "listRecentScanRuns">,
  today: string,
  toLocalDate?: (date: Date) => string,
): MusicGlance {
  const runs = repo.listRecentScanRuns(RECENT_RUNS);
  const glance: MusicGlance = { trackCount: repo.countTracks(), isScanning: runs[0]?.status === "running" };
  const completed = runs.find((run) => run.status === "completed" && run.finishedAt !== undefined);
  const lastScannedDate = completed?.finishedAt ? localDateOfUtcStamp(completed.finishedAt, toLocalDate) : undefined;
  if (lastScannedDate === undefined) return glance;
  return { ...glance, lastScannedDate, daysSinceLastScanned: daysBetweenIsoDates(lastScannedDate, today) };
}

export function describeMusicGlance(glance: MusicGlance): string {
  const tracks = glance.trackCount === 0 ? "No tracks yet" : formatCount(glance.trackCount, "track", "tracks");
  if (glance.isScanning) return `${tracks} · scanning now`;
  const ago = glance.daysSinceLastScanned === undefined ? undefined : describeDaysAgo(glance.daysSinceLastScanned);
  return ago ? `${tracks} · last scanned ${ago}` : tracks;
}
