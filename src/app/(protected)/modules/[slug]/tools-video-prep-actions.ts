"use server";

// Video Library Preparation's server actions. Thin adapters: authorise, validate through
// the module's zod schema, call `@/lib/video-prep`. Every path a client posts is confined
// to the admin's root folder inside `lib`, not here.

import {
  VIDEO_PREP_MODULE_SLUG,
  browseVideoPrepFolders,
  getVideoPrepRoot,
  startVideoPrepRun,
  videoPrepRunSchema,
  videoPrepRuns,
  type VideoPrepFolderListing,
  type VideoPrepRunSchemaInput,
  type VideoPrepRunSnapshot,
} from "@/lib/video-prep";
import { deps } from "@/lib/wiring";
import { requireModuleAccess } from "../../require-access";

export interface ActionResult {
  ok: boolean;
  error?: string;
}

function toErrorResult(error: unknown, fallback: string): ActionResult {
  return { ok: false, error: error instanceof Error ? error.message : fallback };
}

/** Read per call, so a root the admin just changed applies with no restart. */
function currentRoot(): string {
  return getVideoPrepRoot(deps.moduleRepo, deps.moduleSettingsRepo);
}

export interface BrowseVideoPrepResult extends ActionResult {
  listing?: VideoPrepFolderListing;
}

/** One level of the folders under the root, for the Browse dialog. */
export async function browseVideoPrepFoldersAction(path: string): Promise<BrowseVideoPrepResult> {
  try {
    await requireModuleAccess(VIDEO_PREP_MODULE_SLUG);
    return { ok: true, listing: await browseVideoPrepFolders(currentRoot(), path, deps.videoPrepDeps.files) };
  } catch (error) {
    return toErrorResult(error, "Could not open that folder.");
  }
}

export interface StartVideoPrepResult extends ActionResult {
  runId?: number;
}

/** Checks the request and starts the run in the background. Returns at once. */
export async function startVideoPrepAction(input: VideoPrepRunSchemaInput): Promise<StartVideoPrepResult> {
  try {
    await requireModuleAccess(VIDEO_PREP_MODULE_SLUG);
    const parsed = videoPrepRunSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Check the form." };
    const result = await startVideoPrepRun(parsed.data, currentRoot(), deps.videoPrepDeps, videoPrepRuns());
    return result.ok ? { ok: true, runId: result.runId } : { ok: false, error: result.error };
  } catch (error) {
    return toErrorResult(error, "Could not start the preparation.");
  }
}

/** A run's progress and its log lines from `sinceLine` on, for the one-second poll. */
export async function getVideoPrepRunAction(runId: number, sinceLine: number): Promise<VideoPrepRunSnapshot | undefined> {
  await requireModuleAccess(VIDEO_PREP_MODULE_SLUG);
  if (!Number.isInteger(runId) || !Number.isInteger(sinceLine) || sinceLine < 0) return undefined;
  return videoPrepRuns().snapshot(runId, sinceLine);
}

/** Asks the running run to stop after the file it is working on. */
export async function stopVideoPrepAction(runId: number): Promise<ActionResult> {
  try {
    await requireModuleAccess(VIDEO_PREP_MODULE_SLUG);
    if (!Number.isInteger(runId)) return { ok: false, error: "That run is not valid." };
    return videoPrepRuns().requestStop(runId) ? { ok: true } : { ok: false, error: "That run is not running any more." };
  } catch (error) {
    return toErrorResult(error, "Could not stop the preparation.");
  }
}
