// Video Review: checks across the whole library, file by file (a video may have several
// parts — migration 0195).
//
// - **Possible duplicates** — files with the same size AND the same length. The
//   Document Library hashes file contents; that is out of the question for multi-GB
//   VR files (it means reading every byte), and two different files almost never
//   agree on both size to the byte and length to the second. Video IDs need no check:
//   the database already refuses a second live video with the same one.
// - **Missing files** — parts whose file is no longer where the library says it is
//   (moved or deleted by hand on the NAS).

import type { VideoLibraryFiles } from "./ports";
import type { Video, VideoFile } from "./types";

/** One part, with the video it belongs to — what each review line names. */
export interface ReviewedFile {
  video: Video;
  file: VideoFile;
}

export interface VideoReview {
  /** Groups of two or more files that look like the same file, largest first. */
  duplicateGroups: ReviewedFile[][];
  /** Parts whose file is not in the library folder. */
  missingFiles: ReviewedFile[];
  /** False when no library folder is set — the missing-file check could not run. */
  isLibraryConfigured: boolean;
}

function everyFile(videos: readonly Video[]): ReviewedFile[] {
  return videos.flatMap((video) => video.files.map((file) => ({ video, file })));
}

/** Groups files sharing size and length. A length of 0 (unknown) never matches. */
export function groupPossibleDuplicates(videos: readonly Video[]): ReviewedFile[][] {
  const groups = new Map<string, ReviewedFile[]>();
  for (const entry of everyFile(videos)) {
    if (entry.file.fileSizeBytes <= 0 || entry.file.durationSeconds <= 0) continue;
    const key = `${entry.file.fileSizeBytes}:${entry.file.durationSeconds}`;
    const group = groups.get(key);
    if (group) group.push(entry);
    else groups.set(key, [entry]);
  }
  return [...groups.values()]
    .filter((group) => group.length > 1)
    .sort((left, right) => right[0].file.fileSizeBytes - left[0].file.fileSizeBytes);
}

/** Runs both checks. The missing-file check stats each part, so it reads the share. */
export async function reviewVideoLibrary(videos: readonly Video[], files: VideoLibraryFiles): Promise<VideoReview> {
  const duplicateGroups = groupPossibleDuplicates(videos);
  if (files.libraryRoot.trim() === "") {
    return { duplicateGroups, missingFiles: [], isLibraryConfigured: false };
  }
  const missingFiles: ReviewedFile[] = [];
  for (const entry of everyFile(videos)) {
    // A file the server cannot even stat (a permission error, a path refused by the
    // guard) is unreachable for playback too, so it is reported with the missing ones.
    const stat = await files.store.statFile(files.libraryRoot, entry.file.relativePath).catch(() => undefined);
    if (!stat) missingFiles.push(entry);
  }
  return { duplicateGroups, missingFiles, isLibraryConfigured: true };
}
