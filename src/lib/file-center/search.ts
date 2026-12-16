import path from "node:path";
import { createConcurrencyLimit } from "../shared/concurrency";
import { FileCenterError } from "./errors";
import { isEmptyQuery, matchesFacts, matchesName, needsFileFacts, parseFileQuery } from "./filter";
import { isHiddenName, kindOf } from "./kinds";
import { describeItem, STAT_CONCURRENCY } from "./list";
import { confineFolder, joinRelative } from "./paths";
import type { FileCenterFileStore } from "./ports";
import type { FileCenterEntry, SearchResult } from "./types";

// "Include subfolders": the filter applied to a whole tree, on the server.
//
// Bounded three ways, because a reader can start it from the root of a share holding a
// million files and the request must still come back: a result cap, a depth cap and a
// cap on names looked at. Hitting any of them sets `truncated`, and the screen says
// "showing the first N" rather than pretending that was everything.

export const MAX_SEARCH_RESULTS = 5_000;
export const MAX_SEARCH_DEPTH = 12;
export const MAX_SEARCH_VISITED = 200_000;

export interface SearchOptions {
  includeHidden: boolean;
  now?: Date;
}

/**
 * Walks `relative` breadth-first, nearest matches first. Links are listed when they
 * match but never descended into. A folder that can't be opened is skipped, not fatal.
 */
export async function searchFolder(
  root: string,
  relative: string,
  queryText: string,
  options: SearchOptions,
  store: FileCenterFileStore,
): Promise<SearchResult> {
  const query = parseFileQuery(queryText, options.now);
  if (isEmptyQuery(query)) throw new FileCenterError("Type something to search for.");
  const start = await confineFolder(root, relative, store);
  const limit = createConcurrencyLimit(STAT_CONCURRENCY);
  const factsNeeded = needsFileFacts(query);

  const results: FileCenterEntry[] = [];
  const queue: { absolute: string; relative: string; depth: number }[] = [
    { absolute: start.absolute, relative: start.relative, depth: 0 },
  ];
  let visited = 0;
  let truncated = false;

  while (queue.length > 0) {
    const folder = queue.shift()!;
    let items;
    try {
      items = await store.readFolder(folder.absolute);
    } catch {
      continue;
    }

    const matched = [];
    for (const item of items) {
      visited += 1;
      if (!options.includeHidden && isHiddenName(item.name)) continue;
      if (matchesName(query, { name: item.name, kind: kindOf(item.name, item.isFolder) })) matched.push(item);
      if (item.isFolder && !item.isSymbolicLink) {
        if (folder.depth + 1 <= MAX_SEARCH_DEPTH) {
          queue.push({
            absolute: path.join(folder.absolute, item.name),
            relative: joinRelative(folder.relative, item.name),
            depth: folder.depth + 1,
          });
        } else {
          truncated = true;
        }
      }
    }

    // Stat only what matched by name: sizes and dates for the rows shown, and for the
    // size/date half of the query. A tree's worth of stats would be the slow part.
    const described = await Promise.all(
      matched.map((item) => limit(() => describeItem(folder.absolute, folder.relative, item, store))),
    );
    for (const entry of described) {
      if (factsNeeded && !matchesFacts(query, entry)) continue;
      results.push(entry);
      if (results.length >= MAX_SEARCH_RESULTS) return { path: start.relative, entries: results, truncated: true };
    }
    if (visited >= MAX_SEARCH_VISITED) return { path: start.relative, entries: results, truncated: true };
  }

  return { path: start.relative, entries: results, truncated };
}
