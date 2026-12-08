// Bookmarks: moments in a video, each with an optional note (migration 0203). Shared by
// the household (Min, 2026-12-07), any number per video.
//
// Made in the player (🔖 in the window, A / X in a headset) or from the CLI; listed on
// the Edit screen's Bookmarks tab, the Video Tree's picked-video panel and the Bookmarks
// section, which groups them by the video's categories or tags. Opening one plays from
// its moment and, while the module's "Show note on bookmark when playing bookmarked
// video" is on, shows the note for BOOKMARK_NOTE_SECONDS.
//
// The part is stored by file id and resolved to a place on every read, as watch
// positions are; a bookmark whose part is gone is dropped from view.

import type { VideoLibraryRepository } from "./ports";
import {
  createBookmarkSchema,
  updateBookmarkSchema,
  videoFilterSchema,
  type CreateBookmarkInput,
  type UpdateBookmarkInput,
} from "./schema";
import type { Video, VideoBookmark, VideoBookmarkEntry, VideoBookmarkGroup } from "./types";

/** How long an opened bookmark's note stays over the picture. */
export const BOOKMARK_NOTE_SECONDS = 5;

/** How the Bookmarks screen groups: every bookmark, or by its video's categories or tags. */
export type BookmarkGrouping = "all" | "category" | "tag";

/** A bookmark with its video and part, or undefined when the part has gone. */
function entryOf(bookmark: VideoBookmark, video: Video): VideoBookmarkEntry | undefined {
  const partIndex = video.files.findIndex((file) => file.id === bookmark.fileId);
  if (partIndex === -1) return undefined;
  return { bookmark, video, partIndex, fileName: video.files[partIndex].originalFileName };
}

/** Adds a bookmark at a part (by its place in play order) and a time. */
export function createVideoBookmark(
  repo: VideoLibraryRepository,
  input: CreateBookmarkInput,
  createdBy: number | null,
): VideoBookmarkEntry {
  const parsed = createBookmarkSchema.parse(input);
  const video = repo.getVideoById(parsed.videoId);
  if (!video) throw new Error("That video no longer exists.");
  const part = video.files[parsed.partIndex];
  if (!part) throw new Error("That part of the video no longer exists.");
  const bookmark = repo.createBookmark({
    videoId: video.id,
    fileId: part.id,
    positionSeconds: parsed.positionSeconds,
    note: parsed.note,
    createdBy,
  });
  return entryOf(bookmark, video)!;
}

/** Changes a bookmark's time, its note, or both. */
export function updateVideoBookmark(repo: VideoLibraryRepository, input: UpdateBookmarkInput): VideoBookmark {
  const parsed = updateBookmarkSchema.parse(input);
  const bookmark = repo.getBookmarkById(parsed.id);
  if (!bookmark) throw new Error("That bookmark no longer exists.");
  repo.updateBookmark(bookmark.id, {
    positionSeconds: parsed.positionSeconds ?? bookmark.positionSeconds,
    note: parsed.note ?? bookmark.note,
  });
  return repo.getBookmarkById(bookmark.id)!;
}

/** Deletes a bookmark. Not an error when it is already gone: the end state is what was asked for. */
export function deleteVideoBookmark(repo: VideoLibraryRepository, id: number): void {
  if (!Number.isInteger(id) || id <= 0) throw new Error("A bookmark id is a positive whole number.");
  repo.deleteBookmark(id);
}

/** One video's bookmarks, in play order: by part, then by time. */
export function listVideoBookmarks(repo: VideoLibraryRepository, videoId: number): VideoBookmarkEntry[] {
  const video = repo.getVideoById(videoId);
  if (!video) return [];
  return repo
    .listBookmarks(videoId)
    .map((bookmark) => entryOf(bookmark, video))
    .filter((entry): entry is VideoBookmarkEntry => entry !== undefined)
    .sort((a, b) => a.partIndex - b.partIndex || a.bookmark.positionSeconds - b.bookmark.positionSeconds);
}

/** Every live video's bookmarks, newest first. One read of the library, not one per bookmark. */
export function listAllBookmarks(repo: VideoLibraryRepository): VideoBookmarkEntry[] {
  const bookmarks = repo.listBookmarks();
  if (bookmarks.length === 0) return [];
  const videos = new Map(repo.listVideos(videoFilterSchema.parse({})).map((video) => [video.id, video]));
  return bookmarks
    .map((bookmark) => {
      const video = videos.get(bookmark.videoId);
      return video ? entryOf(bookmark, video) : undefined;
    })
    .filter((entry): entry is VideoBookmarkEntry => entry !== undefined);
}

/** The names a bookmark is grouped under: its video's categories, or its tags. */
function groupNamesOf(entry: VideoBookmarkEntry, by: "category" | "tag"): string[] {
  return by === "category" ? entry.video.categories : entry.video.tags;
}

/**
 * The by-category or by-tag groups, A to Z, each with how many bookmarks it holds. A
 * bookmark of a video in two categories counts in both; a video with no tags puts its
 * bookmarks in no tag group (filing always gives a category, so every one has some).
 */
export function groupBookmarks(entries: readonly VideoBookmarkEntry[], by: "category" | "tag"): VideoBookmarkGroup[] {
  const counts = new Map<string, { name: string; count: number }>();
  for (const entry of entries) {
    for (const name of groupNamesOf(entry, by)) {
      const key = name.toLowerCase();
      const group = counts.get(key) ?? { name, count: 0 };
      group.count += 1;
      counts.set(key, group);
    }
  }
  return [...counts.values()].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
}

/** The bookmarks in one group (case-insensitive name). */
export function bookmarksInGroup(
  entries: readonly VideoBookmarkEntry[],
  by: "category" | "tag",
  name: string,
): VideoBookmarkEntry[] {
  const wanted = name.trim().toLowerCase();
  return entries.filter((entry) => groupNamesOf(entry, by).some((value) => value.toLowerCase() === wanted));
}
