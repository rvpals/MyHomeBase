"use server";

// The Video Library's server actions: authorise, validate through the library's own
// schemas (inside each use-case), call the use-case, revalidate. No logic lives here.
//
// Every export opens with `requireModuleAccess` (or `requireAdmin` for the folders)
// INSIDE the try, so a denial renders as an inline error rather than an unhandled
// rejection. A server action is its own POST endpoint: no layout or page check runs
// before it, so the guard is the only thing protecting it. The slug is matched exactly.

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { SESSION_COOKIE_NAME, getCurrentUser } from "@/lib/auth";
import type { ImageUploadInput } from "@/lib/shared/image-upload";
import {
  addVideoScreenshot,
  clearCategoryIcon,
  clearTagIcon,
  clearVideoThumbnail,
  deleteCategory,
  deleteTag,
  deleteVideo,
  describeVideoFolderCheck,
  fileVideoFromIntake,
  purgeRecycledVideos,
  removeVideoScreenshot,
  restoreRecycledVideos,
  saveCategory,
  saveTag,
  setCategoryIcon,
  setTagIcon,
  deleteVideoPrefillTemplate,
  saveVideoPrefillTemplate,
  setVideoKeywordIgnored,
  setVideoLibraryFolder,
  setVideoPrefillTemplateEnabled,
  setVideoThumbnail,
  updateVideo,
  type FileVideoInput,
  type SaveVideoPrefillTemplateInput,
  type FolderListing,
  type UpdateVideoInput,
  type VideoFolderKind,
} from "@/lib/video-library";
import { deps } from "@/lib/wiring";
import { requireAdmin, requireModuleAccess } from "../../require-access";
import { videoLibraryFiles } from "./video-library-root";

/** The module these actions belong to, matched exactly by `requireModuleAccess`. */
const ACCESS_MODULE_SLUG = "video-library";

const VIDEO_LIBRARY_PATH = "/modules/video-library";

export interface ActionResult {
  ok: boolean;
  error?: string;
}

function toErrorResult(error: unknown, fallback: string): ActionResult {
  return { ok: false, error: error instanceof Error ? error.message : fallback };
}

/** Revalidates the whole module: a filed or deleted video changes several screens. */
function refreshModule(): void {
  revalidatePath(VIDEO_LIBRARY_PATH, "layout");
}

/** Who is filing this, for attribution. `null` when the session has gone stale. */
async function currentUserId(): Promise<number | null> {
  const sessionId = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  return getCurrentUser(sessionId, deps.sessionRepo, deps.userRepo)?.id ?? null;
}

// ---------------------------------------------------------------------------
// Videos
// ---------------------------------------------------------------------------

/** Files one intake .mp4: moves it into the library and writes its entry. */
export async function fileVideoAction(input: FileVideoInput): Promise<ActionResult & { id?: number }> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    const video = await fileVideoFromIntake(deps.videoLibraryRepo, videoLibraryFiles(), input, await currentUserId());
    refreshModule();
    // The id goes back so the form can open the editor, where pictures are added.
    return { ok: true, id: video.id };
  } catch (error) {
    return toErrorResult(error, "Could not file that video.");
  }
}

export async function updateVideoAction(input: UpdateVideoInput): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    updateVideo(deps.videoLibraryRepo, input);
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not save that video.");
  }
}

/**
 * Deletes a video. `deleteFile` arrives from the confirmation's checkbox: unticked goes
 * to the bin with the file kept, ticked removes the entry, the file and its screenshots.
 */
export async function deleteVideoAction(
  id: number,
  deleteFile: boolean,
): Promise<ActionResult & { message?: string }> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    const result = await deleteVideo(deps.videoLibraryRepo, videoLibraryFiles(), { id, deleteFile });
    refreshModule();
    const message =
      result.outcome === "recycled"
        ? "Moved to Recycled Videos. The file was left where it is."
        : result.leftBehind.length === 0
          ? "Deleted, with its file and screenshots."
          : `Deleted, but these files could not be removed: ${result.leftBehind.join(", ")}`;
    return { ok: true, message };
  } catch (error) {
    return toErrorResult(error, "Could not delete that video.");
  }
}

// ---------------------------------------------------------------------------
// Thumbnail and screenshots
// ---------------------------------------------------------------------------

export async function setThumbnailAction(videoId: number, image: ImageUploadInput): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    await setVideoThumbnail(deps.videoLibraryRepo, deps.videoImageProcessor, { videoId, image });
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not save that thumbnail.");
  }
}

export async function clearThumbnailAction(videoId: number): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    clearVideoThumbnail(deps.videoLibraryRepo, videoId);
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not remove the thumbnail.");
  }
}

export async function addScreenshotAction(videoId: number, image: ImageUploadInput): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    await addVideoScreenshot(deps.videoLibraryRepo, videoLibraryFiles(), deps.videoImageProcessor, { videoId, image });
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not save that screenshot.");
  }
}

export async function removeScreenshotAction(screenshotId: number): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    await removeVideoScreenshot(deps.videoLibraryRepo, videoLibraryFiles(), screenshotId);
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not remove that screenshot.");
  }
}

// ---------------------------------------------------------------------------
// The recycle bin
// ---------------------------------------------------------------------------

export async function restoreVideosAction(recycledIds: number[]): Promise<ActionResult & { message?: string }> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    const result = restoreRecycledVideos(deps.videoLibraryRepo, recycledIds);
    refreshModule();
    const restored = `${result.restored.length} restored`;
    const refused = result.refused.map((entry) => `“${entry.title}” not restored: ${entry.reason}`);
    return { ok: true, message: [restored, ...refused].join(" ") };
  } catch (error) {
    return toErrorResult(error, "Could not restore those videos.");
  }
}

export async function purgeVideosAction(
  recycledIds: number[],
  deleteFiles: boolean,
): Promise<ActionResult & { message?: string }> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    const result = await purgeRecycledVideos(deps.videoLibraryRepo, videoLibraryFiles(), { recycledIds, deleteFiles });
    refreshModule();
    const noun = result.purgedCount === 1 ? "video" : "videos";
    const message =
      result.leftBehind.length === 0
        ? `${result.purgedCount} ${noun} removed for good${deleteFiles ? ", with their files" : ""}.`
        : `${result.purgedCount} ${noun} removed, but these files could not be deleted: ${result.leftBehind.join(", ")}`;
    return { ok: true, message };
  } catch (error) {
    return toErrorResult(error, "Could not remove those videos.");
  }
}

// ---------------------------------------------------------------------------
// Categories and tags
// ---------------------------------------------------------------------------

export async function saveCategoryAction(name: string, description: string): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    saveCategory(deps.videoLibraryRepo, { name, description });
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not save that category.");
  }
}

export async function saveTagAction(name: string, description: string): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    saveTag(deps.videoLibraryRepo, { name, description });
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not save that tag.");
  }
}

export async function deleteCategoryAction(name: string): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    deleteCategory(deps.videoLibraryRepo, name);
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not delete that category.");
  }
}

export async function deleteTagAction(name: string): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    deleteTag(deps.videoLibraryRepo, name);
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not delete that tag.");
  }
}

export async function saveCategoryIconAction(name: string, mimeType: string, base64Data: string): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    setCategoryIcon(deps.videoLibraryRepo, name, { mimeType, base64Data } as ImageUploadInput);
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not save that icon.");
  }
}

export async function saveTagIconAction(name: string, mimeType: string, base64Data: string): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    setTagIcon(deps.videoLibraryRepo, name, { mimeType, base64Data } as ImageUploadInput);
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not save that icon.");
  }
}

export async function clearCategoryIconAction(name: string): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    clearCategoryIcon(deps.videoLibraryRepo, name);
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not remove that icon.");
  }
}

export async function clearTagIconAction(name: string): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    clearTagIcon(deps.videoLibraryRepo, name);
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not remove that icon.");
  }
}

// ---------------------------------------------------------------------------
// Keywords and prefill templates
// ---------------------------------------------------------------------------

/** The Keywords screen's ✕ (ignore) and its "bring back" (unignore). */
export async function setKeywordIgnoredAction(
  word: string,
  ignore: boolean,
): Promise<ActionResult & { ignored?: string[] }> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    const ignored = setVideoKeywordIgnored(deps.moduleRepo, deps.moduleSettingsRepo, word, ignore);
    refreshModule();
    return { ok: true, ignored };
  } catch (error) {
    return toErrorResult(error, "Could not update the ignored words.");
  }
}

export async function saveTemplateAction(input: SaveVideoPrefillTemplateInput): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    saveVideoPrefillTemplate(deps.videoLibraryRepo, input);
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not save that template.");
  }
}

export async function deleteTemplateAction(id: number): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    deleteVideoPrefillTemplate(deps.videoLibraryRepo, id);
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not delete that template.");
  }
}

export async function setTemplateEnabledAction(id: number, isEnabled: boolean): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    setVideoPrefillTemplateEnabled(deps.videoLibraryRepo, id, isEnabled);
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not change that template.");
  }
}

// ---------------------------------------------------------------------------
// Configuration — admin only
// ---------------------------------------------------------------------------

export async function saveVideoFolderAction(kind: VideoFolderKind, rawPath: string): Promise<ActionResult> {
  try {
    await requireAdmin();
    await setVideoLibraryFolder(deps.moduleRepo, deps.moduleSettingsRepo, deps.videoLibraryFileStore, kind, rawPath);
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not save that folder.");
  }
}

export async function checkVideoFolderAction(rawPath: string): Promise<{ ok: boolean; message?: string; error?: string }> {
  try {
    await requireAdmin();
    const check = await deps.videoLibraryFileStore.checkFolder(rawPath);
    const message = describeVideoFolderCheck(check);
    return check.kind === "ok" ? { ok: true, message } : { ok: false, error: message };
  } catch (error) {
    return toErrorResult(error, "Could not check that folder.");
  }
}

export interface BrowseFoldersResult extends ActionResult {
  listing?: FolderListing;
}

export async function browseVideoFoldersAction(path: string): Promise<BrowseFoldersResult> {
  try {
    await requireAdmin();
    return { ok: true, listing: await deps.videoLibraryFileStore.listFolders(path) };
  } catch (error) {
    return toErrorResult(error, "Could not open that folder.");
  }
}
