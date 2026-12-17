// Custom View as a filter (Min, 2026-12-17): the Home screen's "Custom View" dropdown
// narrows the list to the videos that already hold a custom view's values. A custom view
// is a prefill template (`prefill.ts`) — the same row, read the other way round.
//
// The match rule, field by field:
//   - categories, tags: the video has EVERY one the view names (case ignored)
//   - language, isVr, hasCaptions: equal
//   - personalRating: at least that many stars
//   - description, personalNote: ignored — they are text to fill in, not a property to match
// A view naming none of the matched fields matches every video. Pure: no Node imports.

import { splitPrefillList, VIDEO_PREFILL_RATINGS, type VideoPrefillTemplate } from "./prefill";
import type { Video } from "./types";

type MatchableVideo = Pick<Video, "categories" | "tags" | "language" | "isVr" | "hasCaptions" | "personalRating">;

function hasEvery(have: readonly string[], want: readonly string[]): boolean {
  const lower = new Set(have.map((name) => name.toLowerCase()));
  return want.every((name) => lower.has(name.toLowerCase()));
}

/** Whether one video holds every matched value of the custom view. */
export function videoMatchesCustomView(video: MatchableVideo, view: Pick<VideoPrefillTemplate, "fields">): boolean {
  for (const entry of view.fields) {
    switch (entry.field) {
      case "categories":
        if (!hasEvery(video.categories, splitPrefillList(entry.value))) return false;
        break;
      case "tags":
        if (!hasEvery(video.tags, splitPrefillList(entry.value))) return false;
        break;
      case "language":
        if (entry.value !== "" && video.language !== entry.value) return false;
        break;
      case "isVr":
      case "hasCaptions":
        if ((entry.value === "yes" || entry.value === "no") && video[entry.field] !== (entry.value === "yes")) return false;
        break;
      case "personalRating":
        if ((VIDEO_PREFILL_RATINGS as readonly string[]).includes(entry.value) && video.personalRating < Number(entry.value)) {
          return false;
        }
        break;
      case "description":
      case "personalNote":
        break;
    }
  }
  return true;
}

/** The videos that match the custom view, in their original order. */
export function filterVideosByCustomView<T extends MatchableVideo>(
  videos: readonly T[],
  view: Pick<VideoPrefillTemplate, "fields">,
): T[] {
  return videos.filter((video) => videoMatchesCustomView(video, view));
}
