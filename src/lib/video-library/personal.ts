// A video's personal rating (1–5 stars) and personal note (migration 0202). One shared
// value per video for the household (Min, 2026-12-07), despite the name, edited on the
// Edit screen's Personal tab and the Video Tree's picked-video panel.
//
// Saved apart from the Details form: a star on a click, the note on blur. So a change
// names only what it changes, and the other value is kept as stored.

import type { VideoLibraryRepository } from "./ports";
import { videoPersonalSchema, type VideoPersonalInput } from "./schema";
import type { Video } from "./types";

/** Sets the rating, the note, or both. Returns the video as stored. */
export function setVideoPersonal(repo: VideoLibraryRepository, input: VideoPersonalInput): Video {
  const parsed = videoPersonalSchema.parse(input);
  const video = repo.getVideoById(parsed.videoId);
  if (!video) throw new Error("That video no longer exists.");
  repo.setVideoPersonal(video.id, {
    personalRating: parsed.rating ?? video.personalRating,
    personalNote: parsed.note ?? video.personalNote,
  });
  return repo.getVideoById(video.id)!;
}
