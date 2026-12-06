// The household's favourite videos (migration 0196) — Picture Gallery's favourites, for
// videos. Shared, one row per starred video, with an optional note on why it was kept.
// A binned video stays on the list (hidden) and comes back on restore; a permanent
// delete forgets it.

import type { VideoLibraryRepository } from "./ports";
import { favoriteNoteSchema, setFavoriteSchema, type FavoriteNoteInput, type SetFavoriteInput } from "./schema";
import type { FavoriteVideo } from "./types";

/** Every live favourite, newest first, with its note. */
export function listFavoriteVideos(repo: VideoLibraryRepository): FavoriteVideo[] {
  return repo
    .listFavorites()
    .map((row) => {
      const video = repo.getVideoById(row.videoId);
      return video ? { video, note: row.note, favoritedAt: row.favoritedAt } : undefined;
    })
    .filter((entry): entry is FavoriteVideo => entry !== undefined);
}

/**
 * Stars or un-stars one video or a selection. Starring an already-starred video keeps
 * its note and date; un-starring one that is not starred is not an error — the end
 * state is what was asked for, and a double-click must not report a failure.
 */
export function setVideosFavorite(repo: VideoLibraryRepository, input: SetFavoriteInput): void {
  const parsed = setFavoriteSchema.parse(input);
  if (parsed.isFavorite) {
    const missing = parsed.videoIds.filter((id) => !repo.getVideoById(id));
    if (missing.length > 0) throw new Error(`${missing.length === 1 ? "A video" : "Some videos"} no longer exist.`);
  }
  repo.setFavorite([...new Set(parsed.videoIds)], parsed.isFavorite);
}

/** Sets the note on a favourite. Refused for a video that is not one. */
export function setFavoriteVideoNote(repo: VideoLibraryRepository, input: FavoriteNoteInput): void {
  const parsed = favoriteNoteSchema.parse(input);
  if (!repo.listFavorites().some((row) => row.videoId === parsed.videoId)) {
    throw new Error("That video is not on the favourites list.");
  }
  repo.setFavoriteNote(parsed.videoId, parsed.note);
}
