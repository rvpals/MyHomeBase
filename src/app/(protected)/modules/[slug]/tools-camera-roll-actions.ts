"use server";

// Camera Roll Sorter's server actions. Thin adapters: authorise, validate through the
// module's zod schema, call `@/lib/camera-roll`. Every path a client posts is confined
// to the admin's root folder inside `lib`, not here.

import { revalidatePath } from "next/cache";
import {
  CAMERA_ROLL_MODULE_SLUG,
  addFavorite,
  addFavoriteSchema,
  browseCameraRollFolders,
  cameraRollRunSchema,
  cameraRollRuns,
  getCameraRollRoot,
  removeFavorite,
  removeFavoriteSchema,
  startCameraRollRun,
  type CameraRollFavorite,
  type CameraRollFolderListing,
  type CameraRollRunSchemaInput,
  type CameraRollRunSnapshot,
} from "@/lib/camera-roll";
import { deps } from "@/lib/wiring";
import { requireModuleAccess } from "../../require-access";

const CAMERA_ROLL_PATH = "/modules/tools/camera-roll-sorter";

export interface ActionResult {
  ok: boolean;
  error?: string;
}

function toErrorResult(error: unknown, fallback: string): ActionResult {
  return { ok: false, error: error instanceof Error ? error.message : fallback };
}

/** Read per call, so a root the admin just changed applies with no restart. */
function currentRoot(): string {
  return getCameraRollRoot(deps.moduleRepo, deps.moduleSettingsRepo);
}

export interface BrowseCameraRollResult extends ActionResult {
  listing?: CameraRollFolderListing;
}

/** One level of the folders under the root, for the Browse dialog. */
export async function browseCameraRollFoldersAction(path: string): Promise<BrowseCameraRollResult> {
  try {
    await requireModuleAccess(CAMERA_ROLL_MODULE_SLUG);
    return { ok: true, listing: await browseCameraRollFolders(currentRoot(), path, deps.cameraRollFiles) };
  } catch (error) {
    return toErrorResult(error, "Could not open that folder.");
  }
}

export interface StartCameraRollResult extends ActionResult {
  runId?: number;
}

/** Checks the request and starts the sort in the background. Returns at once. */
export async function startCameraRollSortAction(
  input: CameraRollRunSchemaInput,
): Promise<StartCameraRollResult> {
  try {
    await requireModuleAccess(CAMERA_ROLL_MODULE_SLUG);
    const parsed = cameraRollRunSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the form." };

    const result = await startCameraRollRun(
      parsed.data,
      currentRoot(),
      { files: deps.cameraRollFiles, thumbnails: deps.photoThumbnailRenderer },
      cameraRollRuns(),
    );
    return result.ok ? { ok: true, runId: result.runId } : { ok: false, error: result.error };
  } catch (error) {
    return toErrorResult(error, "Could not start the sort.");
  }
}

/** A run's progress and its log lines from `sinceLine` on, for the one-second poll. */
export async function getCameraRollRunAction(
  runId: number,
  sinceLine: number,
): Promise<CameraRollRunSnapshot | undefined> {
  await requireModuleAccess(CAMERA_ROLL_MODULE_SLUG);
  if (!Number.isInteger(runId) || !Number.isInteger(sinceLine) || sinceLine < 0) return undefined;
  return cameraRollRuns().snapshot(runId, sinceLine);
}

export interface FavoriteActionResult extends ActionResult {
  favorites?: CameraRollFavorite[];
}

export async function addCameraRollFavoriteAction(path: string): Promise<FavoriteActionResult> {
  try {
    const user = await requireModuleAccess(CAMERA_ROLL_MODULE_SLUG);
    const parsed = addFavoriteSchema.safeParse({ path });
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Choose a folder." };

    const result = addFavorite(deps.cameraRollFavoriteRepo, currentRoot(), parsed.data.path, user.id);
    if (!result.ok) return { ok: false, error: result.error };
    revalidatePath(CAMERA_ROLL_PATH);
    return { ok: true, favorites: deps.cameraRollFavoriteRepo.list() };
  } catch (error) {
    return toErrorResult(error, "Could not save that favorite.");
  }
}

export async function removeCameraRollFavoriteAction(id: number): Promise<FavoriteActionResult> {
  try {
    await requireModuleAccess(CAMERA_ROLL_MODULE_SLUG);
    const parsed = removeFavoriteSchema.safeParse({ id });
    if (!parsed.success) return { ok: false, error: "That favorite is not valid." };

    removeFavorite(deps.cameraRollFavoriteRepo, parsed.data.id);
    revalidatePath(CAMERA_ROLL_PATH);
    return { ok: true, favorites: deps.cameraRollFavoriteRepo.list() };
  } catch (error) {
    return toErrorResult(error, "Could not remove that favorite.");
  }
}
