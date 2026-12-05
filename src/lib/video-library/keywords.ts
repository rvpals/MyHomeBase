// The Keywords section: the words the library's titles and descriptions actually use,
// ranked, so a reader can find videos by browsing the vocabulary rather than guessing
// a search term.
//
// Simpler than the Document Library's, which also reads OCR'd file text: a video has
// no text to read, so only what was typed counts. The tokenizer and stopwords are the
// shared ones, so "the" and "and" are never ranked and both libraries agree on what a
// word is. Pure functions over videos the caller already read.

import { normalizeWord, tokenizeWords } from "@/lib/shared/word-tokens";
import type { Video } from "./types";

export interface VideoKeyword {
  word: string;
  /** How many videos use it — the rank. */
  videoCount: number;
  /** How many times in all — the tie-break. */
  occurrences: number;
}

export interface VideoKeywordRanking {
  keywords: VideoKeyword[];
  /** Distinct words before the limit, so the screen can say "top 200 of 1,240". */
  totalWords: number;
  videosScanned: number;
}

/** How many words the screen lists. */
export const DEFAULT_VIDEO_KEYWORD_LIMIT = 200;

/** The text a video contributes: its title and description. */
function textOf(video: Video): string {
  return `${video.title} ${video.description}`;
}

/** Ranks the words across `videos`, leaving out `excludedWords` on top of the stopwords. */
export function rankVideoKeywords(
  videos: readonly Video[],
  options: { limit?: number; excludedWords?: readonly string[] } = {},
): VideoKeywordRanking {
  const limit = options.limit ?? DEFAULT_VIDEO_KEYWORD_LIMIT;
  const extra = new Set((options.excludedWords ?? []).map(normalizeWord).filter((word) => word !== ""));
  const occurrences = new Map<string, number>();
  const videosByWord = new Map<string, Set<number>>();
  for (const video of videos) {
    for (const word of tokenizeWords(textOf(video), extra)) {
      occurrences.set(word, (occurrences.get(word) ?? 0) + 1);
      let seen = videosByWord.get(word);
      if (!seen) {
        seen = new Set<number>();
        videosByWord.set(word, seen);
      }
      seen.add(video.id);
    }
  }
  const ranked = [...videosByWord.entries()]
    .map(([word, ids]) => ({ word, videoCount: ids.size, occurrences: occurrences.get(word) ?? 0 }))
    .sort(
      (left, right) =>
        right.videoCount - left.videoCount ||
        right.occurrences - left.occurrences ||
        left.word.localeCompare(right.word),
    );
  return {
    keywords: limit <= 0 ? [] : ranked.slice(0, limit),
    totalWords: ranked.length,
    videosScanned: videos.length,
  };
}

/** The videos using `keyword`, matched by the same rule that ranked it. */
export function videosForKeyword(videos: readonly Video[], keyword: string): Video[] {
  const word = normalizeWord(keyword);
  if (word === "") return [];
  return videos.filter((video) => tokenizeWords(textOf(video)).includes(word));
}
