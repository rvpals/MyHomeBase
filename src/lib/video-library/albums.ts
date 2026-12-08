// Video albums (migration 0196): named, ordered sets of videos — Picture Gallery's
// albums, for videos. Shared by the household. An album holds video entries, never
// files, so putting a video in one moves and copies nothing on the NAS.
//
// Use-cases take the repository port and validate with the module's schemas, so the web
// app and the CLI cannot disagree about what an album is.

import { guessVrFormatFromName, isPlayableVideoFileName, type VideoModeId } from "@/lib/video/formats";
import type { VideoLibraryRepository } from "./ports";
import {
  albumVideosSchema,
  reorderAlbumSchema,
  saveVideoAlbumSchema,
  type AlbumVideosInput,
  type ReorderAlbumInput,
  type SaveVideoAlbumInput,
} from "./schema";
import type { Video, VideoAlbum, VideoAlbumSummary, VideoAlbumWithVideos } from "./types";

export function listVideoAlbums(repo: VideoLibraryRepository): VideoAlbumSummary[] {
  return repo.listAlbums();
}

/** One album with its live videos in album order, or `undefined` when it is gone. */
export function getVideoAlbum(repo: VideoLibraryRepository, albumId: number): VideoAlbumWithVideos | undefined {
  const album = repo.getAlbumById(albumId);
  if (!album) return undefined;
  const videos = repo
    .listAlbumVideoIds(albumId)
    .map((id) => repo.getVideoById(id))
    .filter((video): video is Video => video !== undefined);
  return { ...album, videos };
}

/** Creates an album, or renames one. Names are unique, ignoring case. */
export function saveVideoAlbum(repo: VideoLibraryRepository, input: SaveVideoAlbumInput): VideoAlbum {
  const parsed = saveVideoAlbumSchema.parse(input);
  const clash = repo.getAlbumByName(parsed.name);
  if (clash && clash.id !== parsed.id) throw new Error(`An album named “${clash.name}” already exists.`);
  if (parsed.id !== undefined && !repo.getAlbumById(parsed.id)) throw new Error("That album no longer exists.");
  return repo.saveAlbum(parsed);
}

/** Deletes an album. Its videos are untouched — they simply stop being in it. */
export function deleteVideoAlbum(repo: VideoLibraryRepository, albumId: number): void {
  if (!repo.getAlbumById(albumId)) throw new Error("That album no longer exists.");
  repo.deleteAlbum(albumId);
}

function requireAlbum(repo: VideoLibraryRepository, albumId: number): VideoAlbum {
  const album = repo.getAlbumById(albumId);
  if (!album) throw new Error("That album no longer exists.");
  return album;
}

/**
 * Adds videos to the end of an album, in the order given. Videos already in it stay
 * where they are, so adding a selection twice does not duplicate anything.
 */
export function addVideosToAlbum(repo: VideoLibraryRepository, input: AlbumVideosInput): { added: number } {
  const parsed = albumVideosSchema.parse(input);
  requireAlbum(repo, parsed.albumId);
  const missing = parsed.videoIds.filter((id) => !repo.getVideoById(id));
  if (missing.length > 0) throw new Error(`${missing.length === 1 ? "A video" : "Some videos"} no longer exist.`);
  const already = new Set(repo.listAlbumVideoIds(parsed.albumId));
  const fresh = [...new Set(parsed.videoIds)].filter((id) => !already.has(id));
  repo.addVideosToAlbum(parsed.albumId, fresh);
  return { added: fresh.length };
}

export function removeVideosFromAlbum(repo: VideoLibraryRepository, input: AlbumVideosInput): void {
  const parsed = albumVideosSchema.parse(input);
  requireAlbum(repo, parsed.albumId);
  repo.removeVideosFromAlbum(parsed.albumId, parsed.videoIds);
}

/** Puts an album's videos in a new order. `videoIds` must be every video in it, once each. */
export function reorderAlbumVideos(repo: VideoLibraryRepository, input: ReorderAlbumInput): void {
  const parsed = reorderAlbumSchema.parse(input);
  requireAlbum(repo, parsed.albumId);
  const current = [...repo.listAlbumVideoIds(parsed.albumId)].sort((a, b) => a - b);
  const given = [...parsed.videoIds].sort((a, b) => a - b);
  if (current.length !== given.length || current.some((id, index) => id !== given[index])) {
    throw new Error("The album changed while you were reordering it. Reload and try again.");
  }
  repo.setAlbumOrder(parsed.albumId, parsed.videoIds);
}

/** The albums a video is in — what the Add to album dialog ticks. */
export function albumIdsContainingVideo(repo: VideoLibraryRepository, videoId: number): number[] {
  return repo.albumIdsContaining(videoId);
}

/**
 * The one play mode every video in a list shares, or `undefined` when they differ —
 * what decides whether "Play album" is offered (Min, 2026-12-05). All flat → `flat`;
 * all VR with the same layout (read from each first part's original name, as Play
 * does) → that layout. A mix cannot play as one stream: the player maps every frame
 * the same way. An album holding a file no browser plays (an AVI, 2026-12-07) is not
 * offered either: the run would stop at it.
 */
export function sharedPlayMode(videos: readonly Video[]): VideoModeId | undefined {
  if (videos.length === 0) return undefined;
  if (videos.some((video) => video.files.some((file) => !isPlayableVideoFileName(file.relativePath)))) return undefined;
  const modeOf = (video: Video): VideoModeId =>
    video.isVr ? guessVrFormatFromName(video.files[0]?.originalFileName ?? "") : "flat";
  const first = modeOf(videos[0]);
  return videos.every((video) => modeOf(video) === first) ? first : undefined;
}
