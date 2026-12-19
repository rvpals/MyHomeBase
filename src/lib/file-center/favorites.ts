import { FileCenterError } from "./errors";
import { confineFolder, resolveRoot } from "./paths";
import type { FileCenterFavoriteRepository, FileCenterFileStore } from "./ports";
import type { FileCenterFavorite, JobFailure } from "./types";

// File Center's favorite folders: one list for the household, shared like the Camera Roll
// Sorter's (Min, 2026-12-18). Paths are stored RELATIVE to the root, the same as every
// other path File Center hands the browser, so a click opens it with no translation.
//
// A folder is confined to the root when it is saved. One that is later moved, deleted
// or left outside a changed root stays listed: opening it is refused with the usual
// "no longer exists", and it can be removed from the list.

export interface FavoriteRequest {
  path: string;
  /** Blank keeps an existing favorite's description; anything else replaces it. */
  description: string;
}

export interface SaveFavoritesOutcome {
  saved: FileCenterFavorite[];
  /** Folders refused one by one (gone, not a folder, outside the root). */
  failures: JobFailure[];
}

export function listFavorites(repo: FileCenterFavoriteRepository): FileCenterFavorite[] {
  return repo.list();
}

/**
 * Saves each folder that really is a folder inside the root. A refusal for one folder
 * doesn't stop the rest; no root at all refuses the whole call.
 */
export async function saveFavorites(
  repo: FileCenterFavoriteRepository,
  root: string,
  requests: readonly FavoriteRequest[],
  store: FileCenterFileStore,
  createdBy?: number,
): Promise<SaveFavoritesOutcome> {
  resolveRoot(root);
  const saved: FileCenterFavorite[] = [];
  const failures: JobFailure[] = [];
  for (const request of requests) {
    try {
      const folder = await confineFolder(root, request.path, store);
      const description = request.description.trim();
      saved.push(repo.save(folder.relative, description === "" ? undefined : description, createdBy));
    } catch (error) {
      if (!(error instanceof FileCenterError)) throw error;
      failures.push({ path: request.path, message: error.message });
    }
  }
  return { saved, failures };
}

export function removeFavorite(repo: FileCenterFavoriteRepository, id: number): boolean {
  return repo.remove(id);
}
