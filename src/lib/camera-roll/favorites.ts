import { resolveWithinRoot } from "./paths";
import type { CameraRollFavoriteRepository } from "./ports";
import type { CameraRollFavorite } from "./types";

// The household's saved folders. One list, offered in both the source and the target
// pickers, shared like the TODO lists: everyone with Tools sees and can remove them.

export type FavoriteResult =
  | { ok: true; favorite: CameraRollFavorite }
  | { ok: false; error: string };

export function listFavorites(repo: CameraRollFavoriteRepository): CameraRollFavorite[] {
  return repo.list();
}

/** Saves a folder. Refused outside the root, so the list never offers a path a run would refuse. */
export function addFavorite(
  repo: CameraRollFavoriteRepository,
  root: string,
  folder: string,
  createdBy?: number,
): FavoriteResult {
  const resolved = resolveWithinRoot(root, folder);
  if (resolved === undefined) {
    return {
      ok: false,
      error: root.trim() === "" ? "No root folder is set up yet." : `Only folders inside ${root} can be saved.`,
    };
  }
  return { ok: true, favorite: repo.add(resolved, createdBy) };
}

export function removeFavorite(repo: CameraRollFavoriteRepository, id: number): boolean {
  return repo.remove(id);
}
