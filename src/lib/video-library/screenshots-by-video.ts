// Home's CoverFlow view (2026-12-17): the screenshots of every listed video, read in one
// query so the screenshot flow under Play needs no round trip as the centre cover moves.
// Only the index rows are read — the JPEG bytes stay on the NAS until a cover is drawn.

import type { VideoLibraryRepository } from "./ports";
import type { Video, VideoScreenshot } from "./types";

/** Each given video's screenshots in slot order, by video id. `[]` for a video with none. */
export function screenshotsByVideo(
  repo: VideoLibraryRepository,
  videos: readonly Video[],
): Record<number, VideoScreenshot[]> {
  const grouped: Record<number, VideoScreenshot[]> = Object.fromEntries(videos.map((video) => [video.id, []]));
  for (const shot of repo.listAllScreenshots()) grouped[shot.videoId]?.push(shot);
  for (const shots of Object.values(grouped)) shots.sort((a, b) => a.sortOrder - b.sortOrder);
  return grouped;
}
