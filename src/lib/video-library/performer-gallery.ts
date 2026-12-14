// The Performers screen (2026-12-14): one performer's videos, each with its screenshots,
// so hovering a cover can show them without a round trip. "Performer" is the screen's
// word; the data model's is "actor" (migrations 0205/0206) — the same rows.

import type { VideoLibraryRepository } from "./ports";
import { getActorWithVideos } from "./actors";
import type { Video, VideoActor, VideoScreenshot } from "./types";

export interface PerformerGallery {
  performer: VideoActor;
  /** The live videos naming them, most recently changed first. */
  videos: Video[];
  /** Each video's screenshots in slot order, by video id. `[]` for a video with none. */
  screenshots: Record<number, VideoScreenshot[]>;
}

/** One performer, their videos and those videos' screenshots. Throws for an unknown name. */
export function getPerformerGallery(repo: VideoLibraryRepository, rawName: string): PerformerGallery {
  const { actor, videos } = getActorWithVideos(repo, rawName);
  const screenshots = Object.fromEntries(
    videos.map((video) => [
      video.id,
      [...repo.listScreenshots(video.id)].sort((a, b) => a.sortOrder - b.sortOrder),
    ]),
  );
  return { performer: actor, videos, screenshots };
}
