// Random video (Min, 2026-12-23): the Home screen's "🎲 Random video" draws one video
// from the list on screen, optionally narrowed by tags first. These are the pure rules.
//
// No Node imports: the Home screen's dialog (a client component) imports this leaf
// directly, so the count and the draw happen in the browser.

import type { Video } from "./types";

const sameName = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: "accent" }) === 0;

/**
 * The videos carrying every tag given, in the order given. Each tag narrows: two tags
 * mean "has both", as everywhere in the library. Blank tags are ignored; no tags keeps all.
 */
export function videosWithTags<T extends Pick<Video, "tags">>(videos: readonly T[], tags: readonly string[] = []): T[] {
  const wanted = tags.map((tag) => tag.trim()).filter((tag) => tag !== "");
  return videos.filter((video) => wanted.every((tag) => video.tags.some((own) => sameName(own, tag))));
}

/**
 * One video at random from those carrying every tag, or `undefined` when none do.
 * `excludeId` skips the video just shown, so "Pick another" never repeats itself —
 * unless it is the only match, which is then picked again rather than nothing.
 * `random` is injectable so a test can pin the draw.
 */
export function pickRandomVideo<T extends Pick<Video, "id" | "tags">>(
  videos: readonly T[],
  options: { tags?: readonly string[]; excludeId?: number } = {},
  random: () => number = Math.random,
): T | undefined {
  const matching = videosWithTags(videos, options.tags);
  const pool = matching.length > 1 ? matching.filter((video) => video.id !== options.excludeId) : matching;
  if (pool.length === 0) return undefined;
  const index = Math.min(Math.floor(Math.max(random(), 0) * pool.length), pool.length - 1);
  return pool[index];
}
