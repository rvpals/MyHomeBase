// Video Review: checks across the whole library, file by file (a video may have several
// parts — migration 0195).
//
// - **Possible duplicates** — files with the same size AND the same length. The
//   Document Library hashes file contents; that is out of the question for multi-GB
//   VR files (it means reading every byte), and two different files almost never
//   agree on both size to the byte and length to the second.
// - **Same video ID** (2026-12-21) — files of two or more videos that carry the same ID,
//   whatever their size or length. The database refuses two videos with the same stored
//   ID (case ignored), so this catches what that index cannot: a video filed with NO ID
//   (short videos, quick adds) whose file name names another video's ID — the file name
//   is read with `guessVideoCodeFromFileName` — and the same ID written two ways
//   (`SIVR-123`, `sivr0123`). IDs are compared without separators, case or leading zeros.
//   A group may also appear under Possible duplicates (Min: list it in both). It is never
//   part of the automatic clean-up: the files differ, so there is no safe keeper.
// - **Missing files** — parts whose file is no longer where the library says it is
//   (moved or deleted by hand on the NAS).

//
// **Automatic clean-up** (2026-12-17) removes the spare copies for good. In each group the
// video filed first (lowest id) is kept; every other file whose video has ONE part is
// deleted with its video, as Review's ✕ does. Multi-part videos are never touched (Min's
// call): neither as a keeper nor as a removal would a lone part say what the rest are.
// A group whose kept copy is missing on disk is skipped entirely, so the clean-up can
// never remove the last copy that actually exists.

import { guessVideoCodeFromFileName } from "./library-layout";
import type { VideoLibraryFiles, VideoLibraryRepository } from "./ports";
import type { Video, VideoFile } from "./types";
import { deleteVideo, listVideos } from "./video-library";

/** One part, with the video it belongs to — what each review line names. */
export interface ReviewedFile {
  video: Video;
  file: VideoFile;
}

export interface VideoReview {
  /** Groups of two or more files that look like the same file, largest first. */
  duplicateGroups: ReviewedFile[][];
  /** Files of two or more videos carrying the same video ID, by ID. */
  sameIdGroups: SameIdGroup[];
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

/** Files from two or more videos that carry one video ID. */
export interface SameIdGroup {
  /** The ID as the group's first file carries it, e.g. `SIVR-123`. */
  videoCode: string;
  files: ReviewedFile[];
}

/** The ID a file carries: its video's stored ID, else the one its file name names. */
export function videoCodeOfFile(video: Video, file: VideoFile): string {
  if (video.videoCode !== "") return video.videoCode;
  const fromOriginal = file.originalFileName === "" ? "" : guessVideoCodeFromFileName(file.originalFileName);
  return fromOriginal || guessVideoCodeFromFileName(file.relativePath.split("/").pop() ?? "");
}

/** `SIVR-0123`, `sivr_123` and `SIVR123` -> `SIVR123`. Digits inside a word keep their zeros. */
export function videoCodeMatchKey(videoCode: string): string {
  return videoCode
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .replace(/(?<=[A-Z])0+(?=\d)/g, "");
}

/**
 * Groups files by the ID they carry, keeping a group only when it spans two or more
 * videos — one multi-part video's parts share its ID by design. Files with no ID never
 * match. Ordered by ID.
 */
export function groupSameVideoId(videos: readonly Video[]): SameIdGroup[] {
  const groups = new Map<string, SameIdGroup>();
  for (const entry of everyFile(videos)) {
    const videoCode = videoCodeOfFile(entry.video, entry.file);
    if (videoCode === "") continue;
    const key = videoCodeMatchKey(videoCode);
    if (key === "") continue;
    const group = groups.get(key);
    if (group) group.files.push(entry);
    else groups.set(key, { videoCode, files: [entry] });
  }
  return [...groups.values()]
    .filter((group) => new Set(group.files.map((entry) => entry.video.id)).size > 1)
    .sort((left, right) => left.videoCode.localeCompare(right.videoCode));
}

/** One file the automatic clean-up will delete, with its video, and the copy kept instead. */
export interface DuplicateRemoval {
  videoId: number;
  fileId: number;
  title: string;
  relativePath: string;
  fileSizeBytes: number;
  durationSeconds: number;
  /** The video kept in this file's group. */
  keptVideoId: number;
}

/**
 * Which files the automatic clean-up deletes. Pure: `missingFileIds` comes from the
 * missing-file check, and a group whose kept copy is among them is skipped.
 */
export function planDuplicateCleanup(
  groups: readonly ReviewedFile[][],
  missingFileIds: ReadonlySet<number> = new Set(),
): DuplicateRemoval[] {
  const removals: DuplicateRemoval[] = [];
  for (const group of groups) {
    const keeper = group.reduce((best, entry) => (entry.video.id < best.video.id ? entry : best));
    if (missingFileIds.has(keeper.file.id)) continue;
    for (const entry of group) {
      if (entry.video.id === keeper.video.id || entry.video.files.length !== 1) continue;
      removals.push({
        videoId: entry.video.id,
        fileId: entry.file.id,
        title: entry.video.title,
        relativePath: entry.file.relativePath,
        fileSizeBytes: entry.file.fileSizeBytes,
        durationSeconds: entry.file.durationSeconds,
        keptVideoId: keeper.video.id,
      });
    }
  }
  return removals;
}

/**
 * Deletes ONE file the clean-up planned, for good, with its video. The plan is worked out
 * again from the library as it is now, so a stale screen cannot delete a file that is no
 * longer a spare copy; the kept copy is checked on disk first. One file per call lets a
 * screen log each removal as it happens.
 */
export async function cleanUpDuplicateFile(
  repo: VideoLibraryRepository,
  files: VideoLibraryFiles,
  fileId: number,
): Promise<{ removal: DuplicateRemoval; leftBehind: string[] }> {
  if (files.libraryRoot.trim() === "") throw new Error("No library folder is set.");
  const removal = planDuplicateCleanup(groupPossibleDuplicates(listVideos(repo))).find(
    (entry) => entry.fileId === fileId,
  );
  if (!removal) throw new Error("That file is no longer a spare copy of another video.");
  const kept = repo.getVideoById(removal.keptVideoId);
  const keptFile = kept?.files.find(
    (file) => file.fileSizeBytes === removal.fileSizeBytes && file.durationSeconds === removal.durationSeconds,
  );
  const keptOnDisk =
    keptFile && (await files.store.statFile(files.libraryRoot, keptFile.relativePath).catch(() => undefined));
  if (!keptOnDisk) throw new Error("The copy that would be kept is missing on disk, so this one was left alone.");
  const result = await deleteVideo(repo, files, { id: removal.videoId, deleteFile: true });
  return { removal, leftBehind: result.leftBehind };
}

/** Runs every check. The missing-file check stats each part, so it reads the share. */
export async function reviewVideoLibrary(videos: readonly Video[], files: VideoLibraryFiles): Promise<VideoReview> {
  const duplicateGroups = groupPossibleDuplicates(videos);
  const sameIdGroups = groupSameVideoId(videos);
  if (files.libraryRoot.trim() === "") {
    return { duplicateGroups, sameIdGroups, missingFiles: [], isLibraryConfigured: false };
  }
  const missingFiles: ReviewedFile[] = [];
  for (const entry of everyFile(videos)) {
    // A file the server cannot even stat (a permission error, a path refused by the
    // guard) is unreachable for playback too, so it is reported with the missing ones.
    const stat = await files.store.statFile(files.libraryRoot, entry.file.relativePath).catch(() => undefined);
    if (!stat) missingFiles.push(entry);
  }
  return { duplicateGroups, sameIdGroups, missingFiles, isLibraryConfigured: true };
}
