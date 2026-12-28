"use server";

// Video Library → Intake with metadata's server actions (Min, 2026-12-28). Thin adapters:
// authorise on the first line, call `@/lib/video-intake-metadata`. Kept apart from
// video-library-actions.ts so the Intake's own actions are untouched.
//
// Both folders are confined to Video Library Preparation's root (Administration →
// Configuration → Application) inside lib; the intake folder, library folder and ffmpeg
// come from the Video Library's settings, shared with the Intake.

import { revalidatePath } from "next/cache";
import { listIntakeTagRules, type AutopilotJobSnapshot } from "@/lib/video-library";
import {
  getIntakeMetadataSettings,
  intakeWithMetadataJobs,
  listIntakeMetadataInput,
  setIntakeMetadataSettings,
  startIntakeWithMetadata,
  type IntakeMetadataListing,
  type IntakeWithMetadataInput,
} from "@/lib/video-intake-metadata";
import { browseVideoPrepFolders, getVideoPrepRoot, type VideoPrepFolderListing } from "@/lib/video-prep";
import { deps } from "@/lib/wiring";
import { requireAdmin, requireModuleAccess } from "../../require-access";
import { videoLibraryFiles, videoLibrarySettings } from "./video-library-root";

/** The module these actions belong to, matched exactly by `requireModuleAccess`. */
const ACCESS_MODULE_SLUG = "video-library";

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

/** The run, its lines copied to the System Log (source `video-library/intake-with-metadata`). */
function jobs() {
  return intakeWithMetadataJobs({
    onLine: (tone, text) =>
      deps.systemLogger.operational("video-library/intake-with-metadata", tone === "warning" ? `Warning: ${text}` : text),
    onDebug: (text) => deps.systemLogger.debug("video-library/intake-with-metadata", text),
  });
}

/** One level of the folders under the root, for the Browse dialog. */
export async function browseIntakeMetadataFoldersAction(
  path: string,
): Promise<ActionResult & { listing?: VideoPrepFolderListing }> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    return { ok: true, listing: await browseVideoPrepFolders(currentRoot(), path, deps.videoPrepDeps.files) };
  } catch (error) {
    return toErrorResult(error, "Could not open that folder.");
  }
}

/** The input folder's .mp4 files and sub-folders, each with its ID, for the queue's picker. */
export async function listIntakeMetadataInputAction(
  inputPath: string,
): Promise<ActionResult & { listing?: IntakeMetadataListing }> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    if (typeof inputPath !== "string") return { ok: false, error: "Choose the input folder." };
    return { ok: true, listing: await listIntakeMetadataInput(currentRoot(), inputPath, deps.videoPrepDeps.files) };
  } catch (error) {
    return toErrorResult(error, "Could not read the input folder.");
  }
}

/** Starts the background run with the queue; the filed videos are this reader's. */
export async function startIntakeWithMetadataAction(
  input: IntakeWithMetadataInput,
): Promise<ActionResult & { jobId?: number }> {
  try {
    const reader = await requireModuleAccess(ACCESS_MODULE_SLUG);
    const settings = videoLibrarySettings();
    const started = await startIntakeWithMetadata(
      input,
      {
        intake: {
          repo: deps.videoLibraryRepo,
          files: videoLibraryFiles(),
          processor: deps.videoImageProcessor,
          frames: deps.videoFrameGrabber(settings.ffmpegPath),
          tagRules: listIntakeTagRules(deps.videoLibraryRepo),
          createdBy: reader.id,
        },
        prep: deps.videoPrepDeps,
        root: currentRoot(),
      },
      jobs(),
      {
        startedBy: reader.fullName || reader.username,
        readEraseSettings: () => getIntakeMetadataSettings(deps.moduleRepo, deps.moduleSettingsRepo),
      },
    );
    return started.ok ? { ok: true, jobId: started.jobId } : { ok: false, error: started.error };
  } catch (error) {
    return toErrorResult(error, "Could not start Intake with metadata.");
  }
}

/** The run for the card: running, or the last one finished. Nothing when there has been none. */
export async function getIntakeWithMetadataJobAction(): Promise<AutopilotJobSnapshot | undefined> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  // No revalidate: a poll every 2 s must not re-render the page. The card refreshes once at the end.
  return jobs().snapshot();
}

export async function stopIntakeWithMetadataAction(jobId: number): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    return jobs().stop(jobId) ? { ok: true } : { ok: false, error: "Intake with metadata has already finished." };
  } catch (error) {
    return toErrorResult(error, "Could not stop Intake with metadata.");
  }
}

/** Forgets the finished run (the card's Clear). */
export async function clearIntakeWithMetadataAction(): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    return jobs().clear() ? { ok: true } : { ok: false, error: "Intake with metadata is still running." };
  } catch (error) {
    return toErrorResult(error, "Could not clear the log.");
  }
}

/** Configuration → Intake with metadata: its cloned erase switches and queue limit. Admins only. */
export async function setIntakeMetadataSettingsAction(change: unknown): Promise<ActionResult> {
  try {
    await requireAdmin();
    setIntakeMetadataSettings(deps.moduleRepo, deps.moduleSettingsRepo, change);
    revalidatePath("/modules/video-library", "layout");
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not change that setting.");
  }
}
