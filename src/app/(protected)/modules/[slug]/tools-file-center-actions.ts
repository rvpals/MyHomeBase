"use server";

// File Center's server actions. Thin adapters: authorise, validate through the module's
// zod schemas, call `@/lib/file-center`. Every path a client posts is confined to the
// admin's root folder inside `lib`, not here.
//
// Uploads and downloads are route handlers instead (`/api/tools/file-center/…`): an
// action can neither receive a body past Next's 4 MB cap nor hand the browser a file.

import {
  FILE_CENTER_MODULE_SLUG,
  FileCenterError,
  addFavoritesSchema,
  browseFolders,
  createFolder,
  createFolderSchema,
  fileCenterJobSchema,
  fileCenterJobs,
  getFileCenterRoot,
  listFavorites,
  listFolder,
  removeFavorite,
  removeFavoriteSchema,
  saveFavorites,
  searchFolder,
  searchSchema,
  startFileCenterJob,
  type AddFavoritesSchemaInput,
  type FileCenterFavorite,
  type FileCenterJobSchemaInput,
  type FolderListing,
  type JobFailure,
  type JobSnapshot,
  type SearchResult,
} from "@/lib/file-center";
import { deps } from "@/lib/wiring";
import { requireModuleAccess } from "../../require-access";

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
  console.error(`[file-center] ${fallback}`, error);
  return { ok: false, error: `${fallback} ${error instanceof Error ? error.message : ""}`.trim() };
}

/** Read per call, so a root the admin just changed applies with no restart. */
function currentRoot(): string {
  return getFileCenterRoot(deps.moduleRepo, deps.moduleSettingsRepo);
}

export interface ListFolderResult extends ActionResult {
  listing?: FolderListing;
}

/** One folder's entries, hidden ones flagged. */
export async function listFileCenterFolderAction(path: string): Promise<ListFolderResult> {
  try {
    await requireModuleAccess(FILE_CENTER_MODULE_SLUG);
    if (typeof path !== "string") return { ok: false, error: "That path is not valid." };
    return { ok: true, listing: await listFolder(currentRoot(), path, deps.fileCenterFiles) };
  } catch (error) {
    return toErrorResult(error, "Could not open that folder.");
  }
}

export interface SearchActionResult extends ActionResult {
  result?: SearchResult;
}

/** "Include subfolders": the filter applied to the tree below `path`. */
export async function searchFileCenterAction(path: string, query: string, includeHidden: boolean): Promise<SearchActionResult> {
  try {
    await requireModuleAccess(FILE_CENTER_MODULE_SLUG);
    const parsed = searchSchema.safeParse({ path, query, includeHidden });
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the search." };
    const result = await searchFolder(currentRoot(), parsed.data.path, parsed.data.query, { includeHidden: parsed.data.includeHidden }, deps.fileCenterFiles);
    return { ok: true, result };
  } catch (error) {
    return toErrorResult(error, "Could not search.");
  }
}

export interface BrowseFoldersResult extends ActionResult {
  listing?: { path: string; parent: string | null; folders: string[] };
}

/** One level of folders for the destination picker (`FolderBrowser`), confined to the root. */
export async function browseFileCenterFoldersAction(path: string): Promise<BrowseFoldersResult> {
  try {
    await requireModuleAccess(FILE_CENTER_MODULE_SLUG);
    return { ok: true, listing: await browseFolders(currentRoot(), typeof path === "string" ? path : "", deps.fileCenterFiles) };
  } catch (error) {
    return toErrorResult(error, "Could not open that folder.");
  }
}

export interface CreateFolderResult extends ActionResult {
  path?: string;
}

export async function createFileCenterFolderAction(parent: string, name: string): Promise<CreateFolderResult> {
  try {
    await requireModuleAccess(FILE_CENTER_MODULE_SLUG);
    const parsed = createFolderSchema.safeParse({ parent, name });
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the name." };
    return { ok: true, path: await createFolder(currentRoot(), parsed.data.parent, parsed.data.name, deps.fileCenterFiles) };
  } catch (error) {
    return toErrorResult(error, "Could not create the folder.");
  }
}

export interface StartJobActionResult extends ActionResult {
  jobId?: number;
}

/** Checks a copy / move / delete / zip and starts it in the background. Returns at once. */
export async function startFileCenterJobAction(input: FileCenterJobSchemaInput): Promise<StartJobActionResult> {
  try {
    await requireModuleAccess(FILE_CENTER_MODULE_SLUG);
    const parsed = fileCenterJobSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the request." };
    const started = await startFileCenterJob(parsed.data, currentRoot(), deps.fileCenterFiles, fileCenterJobs());
    return started.ok ? { ok: true, jobId: started.jobId } : { ok: false, error: started.error };
  } catch (error) {
    return toErrorResult(error, "Could not start that.");
  }
}

/** Every kept job, newest first, for the poll. */
export async function listFileCenterJobsAction(): Promise<JobSnapshot[]> {
  await requireModuleAccess(FILE_CENTER_MODULE_SLUG);
  return fileCenterJobs().snapshots();
}

export async function cancelFileCenterJobAction(jobId: number): Promise<ActionResult> {
  await requireModuleAccess(FILE_CENTER_MODULE_SLUG);
  if (!Number.isInteger(jobId)) return { ok: false, error: "That job is not valid." };
  return fileCenterJobs().cancel(jobId) ? { ok: true } : { ok: false, error: "That job has already finished." };
}

export interface FavoritesActionResult extends ActionResult {
  /** The whole list after the change, so the screen just replaces its copy. */
  favorites?: FileCenterFavorite[];
  /** Folders refused one by one, when some were saved and some weren't. */
  failures?: JobFailure[];
}

/** Saves folders as favorites, each with its own optional description. Shared by the household. */
export async function addFileCenterFavoritesAction(input: AddFavoritesSchemaInput): Promise<FavoritesActionResult> {
  try {
    const user = await requireModuleAccess(FILE_CENTER_MODULE_SLUG);
    const parsed = addFavoritesSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the folders." };
    const outcome = await saveFavorites(deps.fileCenterFavoriteRepo, currentRoot(), parsed.data.folders, deps.fileCenterFiles, user.id);
    const favorites = listFavorites(deps.fileCenterFavoriteRepo);
    if (outcome.saved.length === 0) {
      return { ok: false, error: outcome.failures[0]?.message ?? "Nothing was saved.", favorites, failures: outcome.failures };
    }
    return { ok: true, favorites, failures: outcome.failures };
  } catch (error) {
    return toErrorResult(error, "Could not save the favorites.");
  }
}

export async function removeFileCenterFavoriteAction(id: number): Promise<FavoritesActionResult> {
  try {
    await requireModuleAccess(FILE_CENTER_MODULE_SLUG);
    const parsed = removeFavoriteSchema.safeParse({ id });
    if (!parsed.success) return { ok: false, error: "That favorite is not valid." };
    removeFavorite(deps.fileCenterFavoriteRepo, parsed.data.id);
    return { ok: true, favorites: listFavorites(deps.fileCenterFavoriteRepo) };
  } catch (error) {
    return toErrorResult(error, "Could not remove that favorite.");
  }
}
