"use server";

// Picture Gallery → Picture Browser's server actions. A clone of File Center's
// (`tools-file-center-actions.ts`), cut down to browsing and favorites, and pointed at
// the photo archive instead of File Center's root. Thin adapters: authorise, validate
// through File Center's zod schemas, call `@/lib/file-center`, whose use-cases take the
// root as an argument and confine every posted path to it.
//
// READ-ONLY over the archive. Only listing, searching and `confineFolder` (inside
// `saveFavorites`) touch the disk, and all of them only read. The archive holds the
// household's only copies of these photographs (see journal-photos/file-store.ts), so
// no copy/move/delete/upload action exists here -- don't add one.
//
// Opening and downloading are a route handler (`/api/gallery/picture-browser/download`);
// the hover thumbnails are `/api/gallery/picture-browser/thumb`. The folder is
// `pictureBrowserRoot()`: the Configuration section's starting folder, else the archive.

import {
  FileCenterError,
  addFavoritesSchema,
  listFavorites,
  listFolder,
  removeFavorite,
  removeFavoriteSchema,
  saveFavorites,
  searchFolder,
  searchSchema,
  type AddFavoritesSchemaInput,
  type FileCenterFavorite,
  type FolderListing,
  type JobFailure,
  type SearchResult,
} from "@/lib/file-center";
import { deps } from "@/lib/wiring";
import { requireModuleAccess } from "../../require-access";
import { pictureBrowserRoot } from "./gallery-browse-root";

const PICTURE_GALLERY_MODULE_SLUG = "picture-gallery";

export interface ActionResult {
  ok: boolean;
  error?: string;
}

/**
 * A refusal keeps its own words; anything else is logged with context and shown as the
 * fallback plus its message, so a NAS-only fault is still diagnosable from the screen.
 */
function toErrorResult(error: unknown, fallback: string): ActionResult {
  if (error instanceof FileCenterError) return { ok: false, error: error.message };
  console.error(`[picture-browser] ${fallback}`, error);
  return { ok: false, error: `${fallback} ${error instanceof Error ? error.message : ""}`.trim() };
}

export interface ListFolderResult extends ActionResult {
  listing?: FolderListing;
}

/** One folder's entries, hidden ones flagged. */
export async function listPictureBrowserFolderAction(path: string): Promise<ListFolderResult> {
  try {
    await requireModuleAccess(PICTURE_GALLERY_MODULE_SLUG);
    if (typeof path !== "string") return { ok: false, error: "That path is not valid." };
    return { ok: true, listing: await listFolder(pictureBrowserRoot(), path, deps.fileCenterFiles) };
  } catch (error) {
    return toErrorResult(error, "Could not open that folder.");
  }
}

export interface SearchActionResult extends ActionResult {
  result?: SearchResult;
}

/** "Include subfolders": the filter applied to the tree below `path`. */
export async function searchPictureBrowserAction(path: string, query: string, includeHidden: boolean): Promise<SearchActionResult> {
  try {
    await requireModuleAccess(PICTURE_GALLERY_MODULE_SLUG);
    const parsed = searchSchema.safeParse({ path, query, includeHidden });
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the search." };
    const result = await searchFolder(pictureBrowserRoot(), parsed.data.path, parsed.data.query, { includeHidden: parsed.data.includeHidden }, deps.fileCenterFiles);
    return { ok: true, result };
  } catch (error) {
    return toErrorResult(error, "Could not search.");
  }
}

export interface FavoritesActionResult extends ActionResult {
  /** The whole list after the change, so the screen just replaces its copy. */
  favorites?: FileCenterFavorite[];
  /** Folders refused one by one, when some were saved and some weren't. */
  failures?: JobFailure[];
}

/** Saves folders as favorites, each with its own optional description. Shared by the household. */
export async function addPictureBrowserFavoritesAction(input: AddFavoritesSchemaInput): Promise<FavoritesActionResult> {
  try {
    const user = await requireModuleAccess(PICTURE_GALLERY_MODULE_SLUG);
    const parsed = addFavoritesSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the folders." };
    const outcome = await saveFavorites(deps.pictureBrowserFavoriteRepo, pictureBrowserRoot(), parsed.data.folders, deps.fileCenterFiles, user.id);
    const favorites = listFavorites(deps.pictureBrowserFavoriteRepo);
    if (outcome.saved.length === 0) {
      return { ok: false, error: outcome.failures[0]?.message ?? "Nothing was saved.", favorites, failures: outcome.failures };
    }
    return { ok: true, favorites, failures: outcome.failures };
  } catch (error) {
    return toErrorResult(error, "Could not save the favorites.");
  }
}

export async function removePictureBrowserFavoriteAction(id: number): Promise<FavoritesActionResult> {
  try {
    await requireModuleAccess(PICTURE_GALLERY_MODULE_SLUG);
    const parsed = removeFavoriteSchema.safeParse({ id });
    if (!parsed.success) return { ok: false, error: "That favorite is not valid." };
    removeFavorite(deps.pictureBrowserFavoriteRepo, parsed.data.id);
    return { ok: true, favorites: listFavorites(deps.pictureBrowserFavoriteRepo) };
  } catch (error) {
    return toErrorResult(error, "Could not remove that favorite.");
  }
}
