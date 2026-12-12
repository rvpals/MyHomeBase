// Short videos (Min, 2026-12-11): many small clips, filed in batches under one category
// and watched back to back from their own screen. These are the pure rules — which video
// is a short one, how the list narrows, the title a clip is filed under and the play
// queue. The batch filing itself, which touches the share, is `fileShortVideos` in
// `video-library.ts`.
//
// No Node imports: the Short Videos screen (a client component) imports this leaf
// directly, so the list narrows and the queue shuffles in the browser.

import type { VideoModeId } from "@/lib/video/formats";
import { sharedPlayMode } from "./albums";
import { VIDEO_TITLE_MAX_LENGTH } from "./schema";
import type { Video } from "./types";

/** The category a short video is filed under unless the batch picks another. */
export const SHORT_VIDEO_CATEGORY = "Short Video";

/** How many files the Intake screen sends per call: small enough for a steady progress bar. */
export const SHORT_VIDEO_BATCH_CHUNK = 25;

const sameName = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: "accent" }) === 0;

/** Whether a video is a short one: it carries the Short Video category (any case). */
export function isShortVideo(video: Pick<Video, "categories">): boolean {
  return video.categories.some((name) => sameName(name, SHORT_VIDEO_CATEGORY));
}

/**
 * The Home screen's list without the short videos (Min, 2026-12-11: hundreds of
 * thumbnail-less clips would bury the rest). They stay when the reader asks for them, or
 * when the list is already filtered to the Short Video category — hiding everything a
 * filter asked for would read as a bug.
 */
export function withoutShortVideos<T extends Pick<Video, "categories">>(
  videos: readonly T[],
  options: { showShortVideos: boolean; category?: string },
): T[] {
  if (options.showShortVideos) return [...videos];
  if (options.category !== undefined && sameName(options.category.trim(), SHORT_VIDEO_CATEGORY)) return [...videos];
  return videos.filter((video) => !isShortVideo(video));
}

/** What the Short Videos screen narrows by. */
export interface ShortVideoFilter {
  /** Every word must appear in the title, the description or a tag, any case. */
  search?: string;
  /** Each one narrows: two tags mean "has both", as everywhere in the library. */
  tags?: readonly string[];
}

/** The short videos that pass the filter, in the order given. */
export function filterShortVideos<T extends Pick<Video, "categories" | "tags" | "title" | "description">>(
  videos: readonly T[],
  filter: ShortVideoFilter = {},
): T[] {
  const words = (filter.search ?? "")
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => word !== "");
  const wantedTags = (filter.tags ?? []).map((tag) => tag.trim()).filter((tag) => tag !== "");
  return videos.filter((video) => {
    if (!isShortVideo(video)) return false;
    if (!wantedTags.every((wanted) => video.tags.some((tag) => sameName(tag, wanted)))) return false;
    if (words.length === 0) return true;
    const haystack = [video.title, video.description, ...video.tags].join("\n").toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}

/**
 * The title a short video is filed under: its original file name without the extension
 * (Min, 2026-12-11: "the title does not matter"). A name that is nothing but an extension
 * keeps the whole name, so the title is never blank.
 */
export function shortVideoTitle(fileName: string): string {
  const trimmed = fileName.trim();
  const stem = trimmed.replace(/\.[^.]+$/, "").trim();
  return (stem === "" ? trimmed : stem).slice(0, VIDEO_TITLE_MAX_LENGTH);
}

/** A shuffled copy (Fisher–Yates). `random` is injectable so a test can pin the order. */
export function shuffled<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** What "Play selected" plays: every part of every video, in order, and the one way they all play. */
export interface ShortVideoPlayQueue {
  /** The files, in play order. Empty when there is nothing to play. */
  paths: string[];
  /** How they play; `undefined` when they don't all play the same way (or one is an AVI). */
  mode: VideoModeId | undefined;
}

/**
 * The queue for the selected videos, in list order — or shuffled, video by video, so a
 * video in parts still plays its parts in order. `playPaths` maps a video id to its
 * parts' full server paths.
 */
export function shortVideoPlayQueue(
  videos: readonly Video[],
  playPaths: Readonly<Record<number, readonly string[]>>,
  options: { shuffle?: boolean; random?: () => number } = {},
): ShortVideoPlayQueue {
  const ordered = options.shuffle ? shuffled(videos, options.random) : [...videos];
  return {
    paths: ordered.flatMap((video) => [...(playPaths[video.id] ?? [])]),
    mode: sharedPlayMode(ordered),
  };
}
