// Video Review: checks across the whole library.
//
// - **Possible duplicates** — videos with the same file size AND the same length. The
//   Document Library hashes file contents; that is out of the question for multi-GB
//   VR files (it means reading every byte), and two different videos almost never
//   agree on both size to the byte and length to the second. Video IDs need no check:
//   the database already refuses a second live video with the same one.
// - **Missing files** — entries whose file is no longer where the library says it is
//   (moved or deleted by hand on the NAS).

import type { VideoLibraryFiles } from "./ports";
import type { Video } from "./types";

export interface VideoReview {
  /** Groups of two or more videos that look like the same file, largest first. */
  duplicateGroups: Video[][];
  /** Entries whose file is not in the library folder. */
  missingFiles: Video[];
  /** False when no library folder is set — the missing-file check could not run. */
  isLibraryConfigured: boolean;
}

/** Groups videos sharing size and length. A length of 0 (unknown) never matches. */
export function groupPossibleDuplicates(videos: readonly Video[]): Video[][] {
  const groups = new Map<string, Video[]>();
  for (const video of videos) {
    if (video.fileSizeBytes <= 0 || video.durationSeconds <= 0) continue;
    const key = `${video.fileSizeBytes}:${video.durationSeconds}`;
    const group = groups.get(key);
    if (group) group.push(video);
    else groups.set(key, [video]);
  }
  return [...groups.values()]
    .filter((group) => group.length > 1)
    .sort((left, right) => right[0].fileSizeBytes - left[0].fileSizeBytes);
}

/** Runs both checks. The missing-file check stats each file, so it reads the share. */
export async function reviewVideoLibrary(videos: readonly Video[], files: VideoLibraryFiles): Promise<VideoReview> {
  const duplicateGroups = groupPossibleDuplicates(videos);
  if (files.libraryRoot.trim() === "") {
    return { duplicateGroups, missingFiles: [], isLibraryConfigured: false };
  }
  const missingFiles: Video[] = [];
  for (const video of videos) {
    // A file the server cannot even stat (a permission error, a path refused by the
    // guard) is unreachable for playback too, so it is reported with the missing ones.
    const stat = await files.store.statFile(files.libraryRoot, video.relativePath).catch(() => undefined);
    if (!stat) missingFiles.push(video);
  }
  return { duplicateGroups, missingFiles, isLibraryConfigured: true };
}
