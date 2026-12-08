// Where each reader stopped in each video (migration 0201), so Play can offer to resume.
//
// Per reader, unlike favourites: two people watching the same video are in two places.
// One row per reader per video. The player reports its position every so often, on a
// pause and on leaving; this module decides whether that report is worth keeping:
//
//   - the first RESUME_MIN_SECONDS of the first part are not saved (nothing to resume);
//   - the last RESUME_END_MARGIN_SECONDS (or the last 5%) of the LAST part mean the
//     video was finished, so the saved spot is cleared and the next Play starts fresh.
//
// The part is stored by its file id and resolved to a place on every read, so reordering
// or removing parts in Edit can never resume the wrong part: a removed part just drops
// the saved spot from view.

import type { VideoLibraryRepository } from "./ports";
import { watchPositionInputSchema, type WatchPositionInput } from "./schema";
import type { ResumePoint, Video, WatchPosition } from "./types";

/** Below this, in the first part, a position isn't worth offering to resume. */
export const RESUME_MIN_SECONDS = 10;
/** This close to the end of the last part counts as finished. */
export const RESUME_END_MARGIN_SECONDS = 30;
/** ...and so does this far through it, for a short last part. */
export const RESUME_FINISHED_FRACTION = 0.95;

/** What a position report did: kept it, cleared the spot as finished, or left things alone. */
export type WatchPositionOutcome =
  | { kind: "saved"; resume: ResumePoint }
  | { kind: "cleared" }
  | { kind: "ignored" };

/** True when this position, in this part, means the whole video was watched. */
export function isWatchFinished(
  partIndex: number,
  partCount: number,
  positionSeconds: number,
  partDurationSeconds: number,
): boolean {
  if (partIndex < partCount - 1 || partDurationSeconds <= 0) return false;
  return (
    positionSeconds >= partDurationSeconds - RESUME_END_MARGIN_SECONDS ||
    positionSeconds >= partDurationSeconds * RESUME_FINISHED_FRACTION
  );
}

/** A stored position against the video's current parts; undefined when its part is gone. */
export function resumePointOf(video: Video, position: Pick<WatchPosition, "fileId" | "positionSeconds" | "durationSeconds">): ResumePoint | undefined {
  const partIndex = video.files.findIndex((file) => file.id === position.fileId);
  if (partIndex === -1) return undefined;
  const part = video.files[partIndex];
  const partDurationSeconds = position.durationSeconds > 0 ? position.durationSeconds : part.durationSeconds;

  // Progress over the whole video: the catalogue's part lengths before this one, then
  // the position within it. The measured length stands in for this part's own.
  const lengths = video.files.map((file, index) => (index === partIndex ? partDurationSeconds : file.durationSeconds));
  const total = lengths.reduce((sum, length) => sum + length, 0);
  const elapsed = lengths.slice(0, partIndex).reduce((sum, length) => sum + length, 0) + position.positionSeconds;
  const progress = total > 0 ? Math.min(1, Math.max(0, elapsed / total)) : 0;

  return {
    partIndex,
    partCount: video.files.length,
    positionSeconds: position.positionSeconds,
    partDurationSeconds,
    progress,
  };
}

/** The reader's resume points for these videos, by video id. Videos with none are absent. */
export function getResumePoints(
  repo: VideoLibraryRepository,
  userId: number,
  videos: readonly Video[],
): Record<number, ResumePoint> {
  const byId = new Map(videos.map((video) => [video.id, video]));
  const points: Record<number, ResumePoint> = {};
  for (const position of repo.listWatchPositions(userId)) {
    const video = byId.get(position.videoId);
    const point = video ? resumePointOf(video, position) : undefined;
    if (point) points[position.videoId] = point;
  }
  return points;
}

/**
 * Takes one position report from the player and keeps, clears or ignores it.
 * `resumePlayback` is the module's "Resume video when playing again" setting: off, every
 * report is ignored and saved spots are left as they are (hidden, not deleted).
 */
export function recordWatchPosition(
  repo: VideoLibraryRepository,
  userId: number,
  input: WatchPositionInput,
  resumePlayback = true,
): WatchPositionOutcome {
  const parsed = watchPositionInputSchema.parse(input);
  if (!resumePlayback) return { kind: "ignored" };
  const video = repo.getVideoById(parsed.videoId);
  if (!video) throw new Error("That video no longer exists.");
  const part = video.files[parsed.partIndex];
  if (!part) throw new Error("That part of the video no longer exists.");

  const partDurationSeconds = parsed.durationSeconds > 0 ? parsed.durationSeconds : part.durationSeconds;
  if (isWatchFinished(parsed.partIndex, video.files.length, parsed.positionSeconds, partDurationSeconds)) {
    repo.clearWatchPosition(userId, video.id);
    return { kind: "cleared" };
  }
  if (parsed.partIndex === 0 && parsed.positionSeconds < RESUME_MIN_SECONDS) return { kind: "ignored" };

  const position = {
    userId,
    videoId: video.id,
    fileId: part.id,
    positionSeconds: parsed.positionSeconds,
    durationSeconds: parsed.durationSeconds,
  };
  repo.saveWatchPosition(position);
  // Resolved from what was just written, so the caller can show it without a reload.
  return { kind: "saved", resume: resumePointOf(video, position)! };
}

/** Forgets the reader's spot in a video: "Start over". Not an error when there is none. */
export function clearWatchPosition(repo: VideoLibraryRepository, userId: number, videoId: number): void {
  if (!Number.isInteger(videoId) || videoId <= 0) throw new Error("A video id is a positive whole number.");
  repo.clearWatchPosition(userId, videoId);
}

/** Every saved spot of one reader, newest first, with the video it is in. For the CLI. */
export function listWatchPositions(
  repo: VideoLibraryRepository,
  userId: number,
): { video: Video; resume: ResumePoint; updatedAt: string }[] {
  return repo
    .listWatchPositions(userId)
    .map((position) => {
      const video = repo.getVideoById(position.videoId);
      const resume = video ? resumePointOf(video, position) : undefined;
      return video && resume ? { video, resume, updatedAt: position.updatedAt } : undefined;
    })
    .filter((entry): entry is { video: Video; resume: ResumePoint; updatedAt: string } => entry !== undefined);
}
