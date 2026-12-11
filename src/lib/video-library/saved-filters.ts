// Library Entries: its saved filters (migration 0207) and the read that applies a filter.
// Callable identically from the web app and the CLI.
//
// A saved filter is Journal's, for videos: a name (unique, case-insensitively), an
// optional free-text category the Filtering card can group by, the reader's own
// description, and the condition tree. Shared by the household, with no owner column,
// the same as Journal's saved filters and this module's prefill templates.

import { z } from "zod";
import {
  emptyVideoFilter,
  filterVideos,
  videoEntryFilterSchema,
  type VideoEntryFilter,
} from "./entry-filter";
import { tryParseVideoFilterQuery } from "./entry-filter-query";
import type { VideoLibraryRepository } from "./ports";
import { videoFilterSchema } from "./schema";
import type { Video } from "./types";

export interface SavedVideoFilter {
  id: number;
  name: string;
  /** Free-text label to group by, e.g. "VR". `""` = uncategorised. */
  category: string;
  /** Why the filter exists, in the reader's words. `""` = none. */
  description: string;
  filter: VideoEntryFilter;
  createdAt: string;
  updatedAt: string;
}

export const SAVED_VIDEO_FILTER_NAME_MAX = 100;

/** Creating (no id) or editing (id) a saved filter. */
export const saveVideoFilterSchema = z.object({
  id: z.number().int().positive().optional(),
  name: z
    .string()
    .trim()
    .min(1, "Give the filter a name.")
    .max(SAVED_VIDEO_FILTER_NAME_MAX, `Keep the name under ${SAVED_VIDEO_FILTER_NAME_MAX} characters.`),
  // Trimmed because it is grouped on: " VR" and "VR" must not become two groups.
  category: z.string().trim().max(100, "Keep the category under 100 characters.").default(""),
  description: z.string().trim().max(1_000, "Keep the description under 1,000 characters.").default(""),
  filter: videoEntryFilterSchema,
});
export type SaveVideoFilterInput = z.input<typeof saveVideoFilterSchema>;
/** What the repository persists, after defaults. */
export type SavedVideoFilterWriteData = z.output<typeof saveVideoFilterSchema>;

export function listSavedVideoFilters(repo: VideoLibraryRepository): SavedVideoFilter[] {
  return repo.listSavedFilters();
}

export function getSavedVideoFilter(repo: VideoLibraryRepository, id: number): SavedVideoFilter | undefined {
  return repo.getSavedFilterById(id);
}

/** Creates or edits a saved filter. Names are unique, case-insensitively. */
export function saveSavedVideoFilter(repo: VideoLibraryRepository, input: SaveVideoFilterInput): SavedVideoFilter {
  const parsed = saveVideoFilterSchema.parse(input);
  const clash = repo.getSavedFilterByName(parsed.name);
  if (clash && clash.id !== parsed.id) throw new Error(`A filter named "${clash.name}" already exists.`);
  if (parsed.id !== undefined && !repo.getSavedFilterById(parsed.id)) {
    throw new Error(`Filter ${parsed.id} no longer exists.`);
  }
  return repo.saveSavedFilter(parsed);
}

/** Deletes a saved filter. Videos are not touched. */
export function deleteSavedVideoFilter(repo: VideoLibraryRepository, id: number): void {
  if (!Number.isInteger(id) || id <= 0) throw new Error(`A filter id must be a positive whole number, got ${id}.`);
  repo.deleteSavedFilter(id);
}

/** Every live video passing the filter, most recently touched first (the list's order). */
export function findVideosByFilter(repo: VideoLibraryRepository, filter: VideoEntryFilter): Video[] {
  return filterVideos(repo.listVideos(videoFilterSchema.parse({})), videoEntryFilterSchema.parse(filter));
}

/** Which filter Library Entries opens on, and why. */
export interface ResolvedVideoEntriesFilter {
  filter: VideoEntryFilter;
  /** Set when `?saved=` named a filter that exists. */
  saved?: SavedVideoFilter;
  /** Set when `?filter=` text was applied (and no saved filter was). */
  query?: string;
  /** Shown to the reader. The list then falls back to every video. */
  error?: string;
}

/**
 * Turns the screen's two params into the filter to apply. A saved filter wins over query
 * text: it is the more specific instruction, which is Journal's rule for `filterName`
 * over `filterQuery`.
 *
 * A bad id or unreadable text is reported, never swallowed. The list then shows every
 * video WITH the error above it, so a typo can't pass for "no matches", or for a slice
 * that is really the whole library.
 */
export function resolveVideoEntriesFilter(
  repo: VideoLibraryRepository,
  params: { savedId?: number; query?: string },
): ResolvedVideoEntriesFilter {
  if (params.savedId !== undefined) {
    const saved = repo.getSavedFilterById(params.savedId);
    if (saved) return { filter: saved.filter, saved };
    return { filter: emptyVideoFilter(), error: "That saved filter no longer exists, so every video is listed." };
  }
  const query = (params.query ?? "").trim();
  if (query === "") return { filter: emptyVideoFilter() };
  const parsed = tryParseVideoFilterQuery(query);
  if (!parsed.ok) return { filter: emptyVideoFilter(), query, error: `${parsed.error} Every video is listed instead.` };
  return { filter: parsed.filter, query };
}
