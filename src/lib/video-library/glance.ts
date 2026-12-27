// The Video Library's at-a-glance line, in the one-screen hero beside the module name
// (new_module_ui.md §1c): "862 videos · 342 short · last filed 2 days ago".
//
// Short videos are counted apart (Min, 2026-12-26): the Home list hides them by
// default (`withoutShortVideos`), so "videos" here is the number that list shows, and
// the short ones get their own figure rather than vanishing. "Filed" is the newest
// video's `created_at`, short or not. One aggregate read (`getVideoTally`).

import { daysBetweenIsoDates, describeDaysAgo, formatCount, localDateOfUtcStamp } from "../shared/glance";
import type { VideoLibraryRepository } from "./ports";
import { SHORT_VIDEO_CATEGORY } from "./short-videos";

export interface VideoLibraryGlance {
  /** Videos without the Short Video category: what the Home list shows by default. */
  videoCount: number;
  shortCount: number;
  /** The local date the newest video (of either kind) was filed. Absent when there are none. */
  lastFiledDate?: string;
  /** Whole days from `lastFiledDate` to today. Absent with the date. */
  daysSinceLastFiled?: number;
}

/**
 * `today` is "YYYY-MM-DD" (`todayIsoLocal()`); `toLocalDate` turns a UTC stamp into
 * the reader's local date. Both injected so tests read neither the clock nor the zone.
 */
export function getVideoLibraryGlance(
  repo: Pick<VideoLibraryRepository, "getVideoTally">,
  today: string,
  toLocalDate?: (date: Date) => string,
): VideoLibraryGlance {
  const tally = repo.getVideoTally(SHORT_VIDEO_CATEGORY);
  const counts = { videoCount: tally.count - tally.shortCount, shortCount: tally.shortCount };
  const lastFiledDate =
    tally.newestCreatedAt === undefined ? undefined : localDateOfUtcStamp(tally.newestCreatedAt, toLocalDate);
  if (lastFiledDate === undefined) return counts;
  return { ...counts, lastFiledDate, daysSinceLastFiled: daysBetweenIsoDates(lastFiledDate, today) };
}

export function describeVideoLibraryGlance(glance: VideoLibraryGlance): string {
  if (glance.videoCount === 0 && glance.shortCount === 0) return "No videos yet";
  const parts = [formatCount(glance.videoCount, "video", "videos")];
  // A library with no short videos doesn't need to say "0 short".
  if (glance.shortCount > 0) parts.push(`${glance.shortCount.toLocaleString("en-US")} short`);
  const ago = glance.daysSinceLastFiled === undefined ? undefined : describeDaysAgo(glance.daysSinceLastFiled);
  if (ago) parts.push(`last filed ${ago}`);
  return parts.join(" · ");
}
