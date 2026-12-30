"use server";

// The Video Library's server actions: authorise, validate through the library's own
// schemas (inside each use-case), call the use-case, revalidate. No logic lives here.
//
// Every export opens with `requireModuleAccess` (or `requireAdmin` for the folders)
// INSIDE the try, so a denial renders as an inline error rather than an unhandled
// rejection. A server action is its own POST endpoint: no layout or page check runs
// before it, so the guard is the only thing protecting it. The slug is matched exactly.

import { revalidatePath } from "next/cache";
import type { ImageUploadInput } from "@/lib/shared/image-upload";
import {
  addVideoPartsFromIntake,
  addVideoScreenshot,
  addVideosToAlbum,
  findExistingVideoForIntake,
  type ExistingVideoForIntake,
  albumIdsContainingVideo,
  deleteVideoAlbum,
  removeVideosFromAlbum,
  reorderAlbumVideos,
  saveVideoAlbum,
  setFavoriteVideoNote,
  setVideosFavorite,
  clearWatchPosition,
  getVideoLibrarySettings,
  isIntakeFolderEraseAllowed,
  recordWatchPosition,
  setVideoLibrarySwitch,
  setVideoIntakeQueueLimit,
  setVideoAutopilotPause,
  setVideoFfmpegPath,
  startServerAutopilot,
  videoAutopilotJobs,
  listIntakeTagRules,
  type AutopilotJobSnapshot,
  type ServerAutopilotInput,
  setVideoPersonal,
  createVideoBookmark,
  updateVideoBookmark,
  deleteVideoBookmark,
  type CreateBookmarkInput,
  type UpdateBookmarkInput,
  type VideoLibrarySwitch,
  type VideoPersonalInput,
  type ResumePoint,
  type WatchPositionInput,
  type SaveVideoAlbumInput,
  prefillFromIntake,
  inspectIntakeFolder,
  eraseIntakeSourceFolder,
  browseIntakeFiles,
  fileVideoFromPickedFiles,
  fileShortVideos,
  discardIntakeUploads,
  type DiscardIntakeUploadsInput,
  type FilePickedVideoInput,
  type FileShortVideosInput,
  type ShortVideoBatchResult,
  type IntakeBrowseListing,
  videoFolderSchema,
  removeVideoPart,
  reorderVideoParts,
  findMissingVideoParts,
  type MissingVideoPart,
  clearActorHeadshot,
  clearCategoryIcon,
  deleteActorProfile,
  getActorWithVideos,
  renameActor,
  saveActor,
  setActorFavorite,
  setActorHeadshot,
  type Video,
  type VideoActor,
  clearTagIcon,
  clearVideoThumbnail,
  deleteCategory,
  deleteTag,
  mergeTags,
  renameCategory,
  renameTag,
  cleanUpDuplicateFile,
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
  deleteSavedVideoFilter,
  deleteIntakeTagRule,
  saveIntakeTagRule,
  type SaveIntakeTagRuleInput,
  saveSavedVideoFilter,
  type SaveVideoFilterInput,
  type FolderListing,
  type IntakeFolderSummary,
  type IntakePartPrefill,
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

// ---------------------------------------------------------------------------
// Videos
// ---------------------------------------------------------------------------

/** Files one intake .mp4: moves it into the library and writes its entry. */
export async function fileVideoAction(input: FileVideoInput): Promise<ActionResult & { id?: number }> {
  try {
    const reader = await requireModuleAccess(ACCESS_MODULE_SLUG);
    const video = await fileVideoFromIntake(deps.videoLibraryRepo, videoLibraryFiles(), input, reader.id);
    refreshModule();
    // The id goes back so the form can open the editor, where pictures are added.
    return { ok: true, id: video.id };
  } catch (error) {
    return toErrorResult(error, "Could not file that video.");
  }
}

/**
 * "Erase source folder after intake" (2026-12-15): erases a just-filed metadata folder
 * and everything left in it. Refused while both erase switches are off ("Erase source
 * folder after intake" and, 2026-12-21, "Automatic Delete source folder"), so a stale
 * form cannot erase after an admin turned them off; lib refuses any folder that is not a
 * release folder (`eraseIntakeSourceFolder`).
 */
export async function eraseIntakeFolderAction(folder: string): Promise<ActionResult & { folder?: string }> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    if (!isIntakeFolderEraseAllowed(getVideoLibrarySettings(deps.moduleRepo, deps.moduleSettingsRepo))) {
      throw new Error("Both erase-source-folder switches are off in Configuration.");
    }
    return { ok: true, folder: await eraseIntakeSourceFolder(videoLibraryFiles(), folder) };
  } catch (error) {
    return toErrorResult(error, "Could not erase that folder.");
  }
}

/**
 * Files picked files (Pick files on the NAS, 2026-12-10): moves the parts and the `.nfo`
 * into the library, then deletes the `<ID>.jpg`. A delete that failed comes back as
 * `warnings` — the video is filed either way.
 */
export async function filePickedVideoAction(
  input: FilePickedVideoInput,
): Promise<ActionResult & { id?: number; warnings?: string[] }> {
  try {
    const reader = await requireModuleAccess(ACCESS_MODULE_SLUG);
    const { video, warnings } = await fileVideoFromPickedFiles(deps.videoLibraryRepo, videoLibraryFiles(), input, reader.id);
    refreshModule();
    return { ok: true, id: video.id, warnings };
  } catch (error) {
    return toErrorResult(error, "Could not file that video.");
  }
}

/**
 * Files short videos in a batch (2026-12-11): each file its own video. The screen sends
 * a big selection in chunks, one call each, so its progress bar moves and no request
 * runs long. A file that fails is reported in `result`, not as a failed action.
 */
export async function fileShortVideosAction(
  input: FileShortVideosInput,
): Promise<ActionResult & { result?: ShortVideoBatchResult }> {
  try {
    const reader = await requireModuleAccess(ACCESS_MODULE_SLUG);
    const result = await fileShortVideos(deps.videoLibraryRepo, videoLibraryFiles(), input, reader.id);
    if (result.filed.length > 0) refreshModule();
    return { ok: true, result };
  } catch (error) {
    return toErrorResult(error, "Could not file those videos.");
  }
}

/** "Upload several files": deletes uploads that failed to file or were removed before filing. */
export async function discardIntakeUploadsAction(
  input: DiscardIntakeUploadsInput,
): Promise<ActionResult & { result?: { deleted: string[]; failed: { fileName: string; error: string }[] } }> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    const result = await discardIntakeUploads(videoLibraryFiles(), input);
    return { ok: true, result };
  } catch (error) {
    return toErrorResult(error, "Could not delete those uploads.");
  }
}

export async function updateVideoAction(input: UpdateVideoInput): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    // Changing the first category moves the files too (2026-12-14).
    await updateVideo(deps.videoLibraryRepo, videoLibraryFiles(), input);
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
        ? "Moved to Recycled Videos. Its files were left where they are."
        : result.leftBehind.length === 0
          ? "Deleted, with its files and screenshots."
          : `Deleted, but these files could not be removed: ${result.leftBehind.join(", ")}`;
    return { ok: true, message };
  } catch (error) {
    return toErrorResult(error, "Could not delete that video.");
  }
}

/**
 * Video Review's automatic clean-up: deletes ONE planned spare copy for good. The screen
 * calls it file by file so its log can say which one is going. No revalidate here: the
 * screen refreshes once at the end rather than after every file.
 */
export async function cleanUpDuplicateAction(fileId: number): Promise<ActionResult & { message?: string }> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    const { leftBehind } = await cleanUpDuplicateFile(deps.videoLibraryRepo, videoLibraryFiles(), fileId);
    return {
      ok: true,
      message: leftBehind.length === 0 ? "removed" : `removed, but could not delete: ${leftBehind.join(", ")}`,
    };
  } catch (error) {
    return toErrorResult(error, "Could not remove that file.");
  }
}

/** Revalidates once, after the clean-up's last file. */
export async function finishDuplicateCleanupAction(): Promise<ActionResult> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  refreshModule();
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Favourites and albums (migration 0196) — shared by the household
// ---------------------------------------------------------------------------

/** ♡ / ♥ on one video, or a bulk selection. */
export async function setFavoriteAction(videoIds: number[], isFavorite: boolean): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    setVideosFavorite(deps.videoLibraryRepo, { videoIds, isFavorite });
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not change the favourites.");
  }
}

export async function setFavoriteNoteAction(videoId: number, note: string): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    setFavoriteVideoNote(deps.videoLibraryRepo, { videoId, note });
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not save that note.");
  }
}

// ---------------------------------------------------------------------------
// Personal rating and note (migration 0202) — one value per video, shared
// ---------------------------------------------------------------------------

/** A star click or a note's blur on the Personal tab or the Tree panel. Either field alone. */
export async function setVideoPersonalAction(input: VideoPersonalInput): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    setVideoPersonal(deps.videoLibraryRepo, input);
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not save that.");
  }
}

// ---------------------------------------------------------------------------
// Bookmarks (migration 0203) — shared by the household
// ---------------------------------------------------------------------------

/**
 * A bookmark from the player (🔖 in the window, A / X in a headset). No revalidation
 * here: the player is still open over the screen, and the play buttons refresh once it
 * closes, as for the watch position.
 */
export async function createBookmarkAction(input: CreateBookmarkInput): Promise<ActionResult> {
  try {
    const user = await requireModuleAccess(ACCESS_MODULE_SLUG);
    createVideoBookmark(deps.videoLibraryRepo, input, user.id);
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not save that bookmark.");
  }
}

/** Edit's dialog: the time, the note, or both. */
export async function updateBookmarkAction(input: UpdateBookmarkInput): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    updateVideoBookmark(deps.videoLibraryRepo, input);
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not save that bookmark.");
  }
}

export async function deleteBookmarkAction(id: number): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    deleteVideoBookmark(deps.videoLibraryRepo, id);
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not delete that bookmark.");
  }
}

// ---------------------------------------------------------------------------
// Watch positions (migration 0201) — each reader's own
// ---------------------------------------------------------------------------

/**
 * One position report from the player. The reader is the session's, never the client's.
 * No revalidation: this runs every 15 s while a video plays, and re-rendering the screen
 * behind the player each time would cost for nothing. The play buttons refresh the
 * screen once, when the player closes.
 */
export async function saveWatchPositionAction(
  input: WatchPositionInput,
): Promise<ActionResult & { resume?: ResumePoint | null }> {
  try {
    const user = await requireModuleAccess(ACCESS_MODULE_SLUG);
    const { resumePlayback } = getVideoLibrarySettings(deps.moduleRepo, deps.moduleSettingsRepo);
    const outcome = recordWatchPosition(deps.videoLibraryRepo, user.id, input, resumePlayback);
    // `null`: the spot was cleared (watched to the end). Absent: nothing changed.
    if (outcome.kind === "saved") return { ok: true, resume: outcome.resume };
    if (outcome.kind === "cleared") return { ok: true, resume: null };
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not remember where you stopped.");
  }
}

/** "Start over": forgets the reader's spot in one video. */
export async function clearWatchPositionAction(videoId: number): Promise<ActionResult> {
  try {
    const user = await requireModuleAccess(ACCESS_MODULE_SLUG);
    clearWatchPosition(deps.videoLibraryRepo, user.id, videoId);
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not forget where you stopped.");
  }
}

/** Creates (no id) or renames (id) an album. Returns its id, for "create and add". */
export async function saveAlbumAction(input: SaveVideoAlbumInput): Promise<ActionResult & { id?: number }> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    const album = saveVideoAlbum(deps.videoLibraryRepo, input);
    refreshModule();
    return { ok: true, id: album.id };
  } catch (error) {
    return toErrorResult(error, "Could not save that album.");
  }
}

export async function deleteAlbumAction(albumId: number): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    deleteVideoAlbum(deps.videoLibraryRepo, albumId);
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not delete that album.");
  }
}

/** The albums one video is in — read when the Add to album dialog opens. */
export async function albumsContainingAction(videoId: number): Promise<ActionResult & { albumIds?: number[] }> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    return { ok: true, albumIds: albumIdsContainingVideo(deps.videoLibraryRepo, videoId) };
  } catch (error) {
    return toErrorResult(error, "Could not read the albums.");
  }
}

export async function addToAlbumAction(albumId: number, videoIds: number[]): Promise<ActionResult & { added?: number }> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    const result = addVideosToAlbum(deps.videoLibraryRepo, { albumId, videoIds });
    refreshModule();
    return { ok: true, added: result.added };
  } catch (error) {
    return toErrorResult(error, "Could not add to that album.");
  }
}

export async function removeFromAlbumAction(albumId: number, videoIds: number[]): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    removeVideosFromAlbum(deps.videoLibraryRepo, { albumId, videoIds });
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not take that out of the album.");
  }
}

export async function reorderAlbumAction(albumId: number, videoIds: number[]): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    reorderAlbumVideos(deps.videoLibraryRepo, { albumId, videoIds });
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not reorder the album.");
  }
}

// ---------------------------------------------------------------------------
// Parts (migration 0195)
// ---------------------------------------------------------------------------

/**
 * Reads intake files' headers (size, length) for the File a video form, when a reader
 * ticks another intake file as a part. Read-only: nothing moves until File video.
 */
export async function inspectIntakePartsAction(
  intakeFileNames: string[],
  /** A metadata folder's full path, when the parts come from one rather than intake. */
  sourceFolder?: string,
): Promise<ActionResult & { parts?: IntakePartPrefill[] }> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    const prefill = await prefillFromIntake(videoLibraryFiles(), intakeFileNames, sourceFolder);
    return { ok: true, parts: prefill.parts };
  } catch (error) {
    return toErrorResult(error, "Could not read that intake file.");
  }
}

/**
 * "Check for duplicate video ID before saving" (2026-12-27): the video already holding an
 * ID typed into the New Video form, by Save's own rule. Read-only.
 */
export async function findExistingVideoForIntakeAction(
  rawVideoCode: unknown,
): Promise<ActionResult & { existing?: ExistingVideoForIntake }> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    return { ok: true, existing: findExistingVideoForIntake(deps.videoLibraryRepo, rawVideoCode) };
  } catch (error) {
    return toErrorResult(error, "Could not check that video ID.");
  }
}

export async function addPartsAction(videoId: number, intakeFileNames: string[]): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    await addVideoPartsFromIntake(deps.videoLibraryRepo, videoLibraryFiles(), { videoId, intakeFileNames });
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not add those parts.");
  }
}

/**
 * Removes one part — DELETING its file, or with `toIntake` moving it back to the intake
 * folder (a part added from intake this visit). The screen has already warned and asked.
 */
export async function removePartAction(fileId: number, toIntake = false): Promise<ActionResult & { message?: string }> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    const result = await removeVideoPart(deps.videoLibraryRepo, videoLibraryFiles(), fileId, { toIntake: toIntake === true });
    refreshModule();
    return {
      ok: true,
      message: result.movedToIntake
        ? `Removed, and moved back to the intake folder as ${result.movedToIntake}.`
        : result.leftBehind.length === 0
          ? "Removed, and its file deleted."
          : `Removed, but its file could not be deleted: ${result.leftBehind.join(", ")}`,
    };
  } catch (error) {
    return toErrorResult(error, "Could not remove that part.");
  }
}

/** The parts whose files are gone from the library folder — the Art tab asks first. Read-only. */
export async function findMissingPartsAction(videoId: number): Promise<ActionResult & { missing?: MissingVideoPart[] }> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    return { ok: true, missing: await findMissingVideoParts(deps.videoLibraryRepo, videoLibraryFiles(), videoId) };
  } catch (error) {
    return toErrorResult(error, "Could not check the video's files.");
  }
}

export async function reorderPartsAction(videoId: number, fileIds: number[]): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    reorderVideoParts(deps.videoLibraryRepo, { videoId, fileIds });
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not reorder the parts.");
  }
}

// ---------------------------------------------------------------------------
// Thumbnail and screenshots
// ---------------------------------------------------------------------------

export async function setThumbnailAction(videoId: number, image: ImageUploadInput): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    await setVideoThumbnail(deps.videoLibraryRepo, videoLibraryFiles(), deps.videoImageProcessor, { videoId, image });
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not save that thumbnail.");
  }
}

export async function clearThumbnailAction(videoId: number): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    await clearVideoThumbnail(deps.videoLibraryRepo, videoLibraryFiles(), videoId);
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

/** Merges the ticked tags into one: retags every video, then deletes the old tags. */
export async function mergeTagsAction(from: string[], to: string): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    mergeTags(deps.videoLibraryRepo, { from, to });
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not merge those tags.");
  }
}

/** Renames one category on every video; onto an existing category the two merge. Files don't move. */
export async function renameCategoryAction(from: string, to: string): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    renameCategory(deps.videoLibraryRepo, { from, to });
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not rename that category.");
  }
}

/** Renames one tag on every video; onto an existing tag the two merge. */
export async function renameTagAction(from: string, to: string): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    renameTag(deps.videoLibraryRepo, { from, to });
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not rename that tag.");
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
// Actors (migrations 0205, 0206) — Meta Data's Actors card
// ---------------------------------------------------------------------------

export async function saveActorAction(name: string, description: string): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    saveActor(deps.videoLibraryRepo, { name, description });
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not save that actor.");
  }
}

export async function deleteActorProfileAction(name: string): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    deleteActorProfile(deps.videoLibraryRepo, name);
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not delete that profile.");
  }
}

export async function renameActorAction(from: string, to: string): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    renameActor(deps.videoLibraryRepo, { from, to });
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not rename that actor.");
  }
}

export async function saveActorHeadshotAction(name: string, mimeType: string, base64Data: string): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    await setActorHeadshot(deps.videoLibraryRepo, deps.videoImageProcessor, name, {
      mimeType,
      base64Data,
    } as ImageUploadInput);
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not save that headshot.");
  }
}

export async function clearActorHeadshotAction(name: string): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    clearActorHeadshot(deps.videoLibraryRepo, name);
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not remove that headshot.");
  }
}

/** The heart on the Performers card and cover flow (migration 0209). */
export async function setActorFavoriteAction(name: string, isFavorite: boolean): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    setActorFavorite(deps.videoLibraryRepo, { name, isFavorite });
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not change that favourite.");
  }
}

/** The works dialog: the actor and every live video naming them. A read, so no refresh. */
export async function actorWorksAction(
  name: string,
): Promise<ActionResult & { actor?: VideoActor; videos?: Video[] }> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    return { ok: true, ...getActorWithVideos(deps.videoLibraryRepo, name) };
  } catch (error) {
    return toErrorResult(error, "Could not load that actor's videos.");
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

// ---------------------------------------------------------------------------
// Library Entries' saved filters (migration 0207)
// ---------------------------------------------------------------------------

/** Creates (no id) or edits (id) a saved filter. Returns its id so the screen can select it. */
export async function saveVideoFilterAction(input: SaveVideoFilterInput): Promise<ActionResult & { id?: number }> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    const saved = saveSavedVideoFilter(deps.videoLibraryRepo, input);
    refreshModule();
    return { ok: true, id: saved.id };
  } catch (error) {
    return toErrorResult(error, "Could not save that filter.");
  }
}

export async function deleteVideoFilterAction(id: number): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    deleteSavedVideoFilter(deps.videoLibraryRepo, id);
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not delete that filter.");
  }
}

// ---------------------------------------------------------------------------
// Meta Data → Intake Tag parsing (migration 0215)
// ---------------------------------------------------------------------------

/** Creates (no id) or edits (id) an intake tag rule. */
export async function saveIntakeTagRuleAction(input: SaveIntakeTagRuleInput): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    saveIntakeTagRule(deps.videoLibraryRepo, input);
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not save that rule.");
  }
}

export async function deleteIntakeTagRuleAction(id: number): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    deleteIntakeTagRule(deps.videoLibraryRepo, id);
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not delete that rule.");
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

/**
 * One of Configuration → Playback's switches ("Resume video when playing again", "Show
 * note on bookmark when playing bookmarked video"): household-wide, admins only.
 */
export async function setVideoLibrarySwitchAction(name: VideoLibrarySwitch, enabled: boolean): Promise<ActionResult> {
  try {
    await requireAdmin();
    setVideoLibrarySwitch(deps.moduleRepo, deps.moduleSettingsRepo, name, enabled);
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not change that setting.");
  }
}

/** Configuration → Intake → the queue limit (Min, 2026-12-17): household-wide, admins only. */
export async function setVideoIntakeQueueLimitAction(rawLimit: unknown): Promise<ActionResult> {
  try {
    await requireAdmin();
    setVideoIntakeQueueLimit(deps.moduleRepo, deps.moduleSettingsRepo, rawLimit);
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not change the queue limit.");
  }
}

// ---------------------------------------------------------------------------
// "Autopilot (#) on server" (Min, 2026-12-22): the queue filed in the background on the
// app server. Start returns at once; the Intake screen polls the job for its card and log.

/** The process's one run, its lines copied to the System Log (source `video-library/autopilot`). */
function autopilotJobs() {
  return videoAutopilotJobs({
    onLine: (tone, text) => {
      if (tone === "warning") deps.systemLogger.operational("video-library/autopilot", `Warning: ${text}`);
      else deps.systemLogger.operational("video-library/autopilot", text);
    },
    // Each ffmpeg grab's time, with the process's memory — the NAS diagnoses itself.
    onDebug: (text) =>
      deps.systemLogger.debug("video-library/autopilot", () => {
        const { rss, heapUsed } = process.memoryUsage();
        return `${text()} [rss ${Math.round(rss / 1048576)} MB, heap ${Math.round(heapUsed / 1048576)} MB]`;
      }),
  });
}

/** Starts the run with the queue's items and Start's erase answer; the filed videos are this reader's. */
export async function startServerAutopilotAction(
  input: ServerAutopilotInput,
): Promise<ActionResult & { jobId?: number }> {
  try {
    const reader = await requireModuleAccess(ACCESS_MODULE_SLUG);
    const settings = getVideoLibrarySettings(deps.moduleRepo, deps.moduleSettingsRepo);
    const started = startServerAutopilot(
      input,
      {
        repo: deps.videoLibraryRepo,
        files: videoLibraryFiles(),
        processor: deps.videoImageProcessor,
        frames: deps.videoFrameGrabber(settings.ffmpegPath),
        tagRules: listIntakeTagRules(deps.videoLibraryRepo),
        createdBy: reader.id,
      },
      autopilotJobs(),
      {
        startedBy: reader.fullName || reader.username,
        readEraseSettings: () => getVideoLibrarySettings(deps.moduleRepo, deps.moduleSettingsRepo),
      },
    );
    return started.ok ? { ok: true, jobId: started.jobId } : { ok: false, error: started.error };
  } catch (error) {
    return toErrorResult(error, "Could not start Autopilot on the server.");
  }
}

/** The run for the card: running, or the last one finished. Nothing when there has been none. */
export async function getServerAutopilotAction(): Promise<AutopilotJobSnapshot | undefined> {
  await requireModuleAccess(ACCESS_MODULE_SLUG);
  // No revalidate here: a poll every 2 s must not re-render the page each time. The card
  // refreshes once when it sees the run finish.
  return autopilotJobs().snapshot();
}

export async function stopServerAutopilotAction(jobId: number): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    return autopilotJobs().stop(jobId)
      ? { ok: true }
      : { ok: false, error: "Autopilot on the server has already finished." };
  } catch (error) {
    return toErrorResult(error, "Could not stop Autopilot.");
  }
}

/** Forgets the finished run (the card's Clear). */
export async function clearServerAutopilotAction(): Promise<ActionResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    return autopilotJobs().clear() ? { ok: true } : { ok: false, error: "Autopilot is still running." };
  } catch (error) {
    return toErrorResult(error, "Could not clear the Autopilot log.");
  }
}

/** Configuration → Intake → ffmpeg path (Min, 2026-12-22): household-wide, admins only. */
export async function setVideoFfmpegPathAction(rawPath: unknown): Promise<ActionResult> {
  try {
    await requireAdmin();
    setVideoFfmpegPath(deps.moduleRepo, deps.moduleSettingsRepo, rawPath);
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not change the ffmpeg path.");
  }
}

/** Configuration's Test: runs `ffmpeg -version` with this path (or, blank, the one found). Admins only. */
export async function testFfmpegAction(rawPath: string): Promise<ActionResult & { message?: string }> {
  try {
    await requireAdmin();
    const path = typeof rawPath === "string" ? rawPath.trim() : "";
    return { ok: true, message: await deps.videoFrameGrabber(path).version() };
  } catch (error) {
    return toErrorResult(error, "ffmpeg could not be run.");
  }
}

/** Configuration → Intake → Autopilot pause (Min, 2026-12-22): household-wide, admins only. */
export async function setVideoAutopilotPauseAction(rawSeconds: unknown): Promise<ActionResult> {
  try {
    await requireAdmin();
    setVideoAutopilotPause(deps.moduleRepo, deps.moduleSettingsRepo, rawSeconds);
    refreshModule();
    return { ok: true };
  } catch (error) {
    return toErrorResult(error, "Could not change the autopilot pause.");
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

/**
 * The folder browser for "Intake from a folder that contains meta data". Module access,
 * not admin, by decision (Min, 2026-12-07): anyone with the module may browse the NAS's
 * folder tree to pick a release folder. Folder names only — no file is read here.
 */
export async function browseIntakeSourceFoldersAction(path: string): Promise<BrowseFoldersResult> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    return { ok: true, listing: await deps.videoLibraryFileStore.listFolders(videoFolderSchema.parse(path)) };
  } catch (error) {
    return toErrorResult(error, "Could not open that folder.");
  }
}

/** What a picked metadata folder holds — shown before File it. */
export async function inspectIntakeFolderAction(
  folder: string,
): Promise<ActionResult & { summary?: IntakeFolderSummary }> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    return { ok: true, summary: await inspectIntakeFolder(videoLibraryFiles(), folder) };
  } catch (error) {
    return toErrorResult(error, "Could not read that folder.");
  }
}

/**
 * One level of the "Pick files on the NAS" browser: sub-folders and video files, each
 * with its related files. `folder` is relative to the intake folder and the use-case
 * refuses anything that would leave it. Module access, like the folder browser above.
 */
export async function browseIntakeFilesAction(
  folder: string,
): Promise<ActionResult & { listing?: IntakeBrowseListing }> {
  try {
    await requireModuleAccess(ACCESS_MODULE_SLUG);
    return { ok: true, listing: await browseIntakeFiles(videoLibraryFiles(), folder) };
  } catch (error) {
    return toErrorResult(error, "Could not open that folder.");
  }
}

export async function browseVideoFoldersAction(path: string): Promise<BrowseFoldersResult> {
  try {
    await requireAdmin();
    return { ok: true, listing: await deps.videoLibraryFileStore.listFolders(path) };
  } catch (error) {
    return toErrorResult(error, "Could not open that folder.");
  }
}
