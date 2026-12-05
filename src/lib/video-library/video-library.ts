// The Video Library's use-cases: functions that take data and return data, callable
// identically from the web app and the CLI.
//
// ## The ordering rule
//
// Two stores are in play — the database (the catalogue) and the share (the files) —
// and they cannot be written atomically. Every operation is sequenced so a failure
// leaves the RECOVERABLE state, the rule the Document Library set:
//
// - **Filing** moves the file FIRST, then writes the row. If the row fails, the file is
//   moved back to intake, so a file never sits in the library with no entry.
// - **Adding a screenshot** writes the JPEG first, then the row. A crash between leaves
//   an orphan picture — invisible and harmless.
// - **Deleting** removes rows FIRST, then files. A crash between leaves files nothing
//   points at, still on disk, rather than an entry pointing at a deleted file.

import { inspectMp4 } from "@/lib/video";
import { decodeImageUpload, type ImageUploadInput } from "@/lib/shared/image-upload";
import {
  fileNameLooksVr,
  guessTitleFromFileName,
  guessVideoCodeFromFileName,
  libraryPathFor,
  nextScreenshotSlot,
  screenshotFolderFor,
  screenshotRelativePath,
  withCollisionSuffix,
} from "./library-layout";
import type {
  VideoImageProcessor,
  VideoLibraryFiles,
  VideoLibraryRepository,
} from "./ports";
import {
  VIDEO_IMAGE_MAX_UPLOAD_BYTES,
  VIDEO_MAX_SCREENSHOTS,
  VIDEO_SCREENSHOT_MAX_EDGE,
  VIDEO_THUMBNAIL_MAX_EDGE,
  deleteVideoSchema,
  fileVideoSchema,
  intakeFileNameSchema,
  purgeRecycledVideosSchema,
  updateVideoSchema,
  videoFilterSchema,
  videoImageUploadSchema,
  videoTaxonomySchema,
  type DeleteVideoInput,
  type FileVideoInput,
  type PurgeRecycledVideosInput,
  type UpdateVideoInput,
  type VideoFilterInput,
  type VideoImageUploadInput,
} from "./schema";
import type {
  IntakeFile,
  IntakePrefill,
  RecycledVideo,
  Video,
  VideoScreenshot,
  VideoTaxonomyItem,
  VideoWithScreenshots,
} from "./types";

/** How many collision suffixes to try before giving up. Far beyond any real clash. */
const MAX_COLLISION_ATTEMPTS = 100;

function requireLibraryRoot(files: VideoLibraryFiles): string {
  if (files.libraryRoot.trim() === "") {
    throw new Error("No library folder is set. An administrator can set one in Video Library → Configuration.");
  }
  return files.libraryRoot;
}

function requireIntakeRoot(files: VideoLibraryFiles): string {
  if (files.intakeRoot.trim() === "") {
    throw new Error("No intake folder is set. An administrator can set one in Video Library → Configuration.");
  }
  return files.intakeRoot;
}

/** Refuses a code another live video already holds. `exceptId` is the video being edited. */
function assertCodeIsFree(repo: VideoLibraryRepository, videoCode: string, exceptId?: number): void {
  if (videoCode === "") return;
  const holder = repo.findVideoByCode(videoCode);
  if (holder && holder.id !== exceptId) {
    throw new Error(`Video ID ${videoCode} is already used by “${holder.title}”.`);
  }
}

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

export function listVideos(repo: VideoLibraryRepository, filter: Partial<VideoFilterInput> = {}): Video[] {
  return repo.listVideos(videoFilterSchema.parse(filter));
}

export function getVideo(repo: VideoLibraryRepository, id: number): VideoWithScreenshots | undefined {
  const video = repo.getVideoById(id);
  if (!video) return undefined;
  return { video, screenshots: repo.listScreenshots(id) };
}

// ---------------------------------------------------------------------------
// Intake
// ---------------------------------------------------------------------------

/** The .mp4 files waiting at the top of the intake folder, newest first. */
export async function listIntakeFiles(files: VideoLibraryFiles): Promise<IntakeFile[]> {
  const intakeRoot = requireIntakeRoot(files);
  const listed = await files.store.listIntake(intakeRoot);
  return [...listed].sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt) || a.fileName.localeCompare(b.fileName));
}

/**
 * What the New Video form starts with for one intake file: its size, its length from
 * the mp4 header, and a code, title and VR flag guessed from its name and header.
 *
 * A header that cannot be read is not an error — the form still opens, with a length
 * of 0 and the reason in `problems`, because the reader can still file the video.
 */
export async function prefillFromIntake(files: VideoLibraryFiles, rawFileName: string): Promise<IntakePrefill> {
  const intakeRoot = requireIntakeRoot(files);
  const fileName = intakeFileNameSchema.parse(rawFileName);
  const stat = await files.store.statFile(intakeRoot, fileName);
  if (!stat) throw new Error(`“${fileName}” is no longer in the intake folder.`);

  let durationSeconds = 0;
  let headerSaysVr = false;
  let problems: string[] = [];
  try {
    const facts = await inspectMp4(
      (start, length) => files.store.readRange(intakeRoot, fileName, start, length),
      stat.bytes,
    );
    durationSeconds = Math.round(facts.durationSeconds ?? 0);
    headerSaysVr = facts.video?.stereo !== undefined || facts.video?.fieldOfView !== undefined;
    problems = facts.problems;
  } catch (error) {
    problems = [`The file's header could not be read (${error instanceof Error ? error.message : String(error)}).`];
  }

  return {
    fileName,
    byteSize: stat.bytes,
    durationSeconds,
    videoCode: guessVideoCodeFromFileName(fileName),
    title: guessTitleFromFileName(fileName),
    isVr: headerSaysVr || fileNameLooksVr(fileName),
    problems,
  };
}

/**
 * Files one intake .mp4 as a new video: moves it into the library, then writes its row.
 *
 * The destination is `library-layout.ts`'s rule, with a `-2`, `-3`… suffix when the
 * name is already used on disk or by any entry (a binned one included, since its file
 * is still there and a restore will want it).
 */
export async function fileVideoFromIntake(
  repo: VideoLibraryRepository,
  files: VideoLibraryFiles,
  input: FileVideoInput,
  createdBy: number | null,
): Promise<Video> {
  const parsed = fileVideoSchema.parse(input);
  const intakeRoot = requireIntakeRoot(files);
  const libraryRoot = requireLibraryRoot(files);

  const stat = await files.store.statFile(intakeRoot, parsed.intakeFileName);
  if (!stat) throw new Error(`“${parsed.intakeFileName}” is no longer in the intake folder.`);
  assertCodeIsFree(repo, parsed.videoCode);

  const relativePath = await chooseLibraryPath(repo, files, libraryRoot, parsed.videoCode, parsed.intakeFileName);
  await files.store.moveFile(intakeRoot, parsed.intakeFileName, libraryRoot, relativePath);

  try {
    return repo.createVideo({
      videoCode: parsed.videoCode,
      title: parsed.title,
      description: parsed.description,
      durationSeconds: parsed.durationSeconds,
      isVr: parsed.isVr,
      language: parsed.language,
      hasCaptions: parsed.hasCaptions,
      categories: parsed.categories,
      tags: parsed.tags,
      originalFileName: parsed.intakeFileName,
      relativePath,
      fileSizeBytes: stat.bytes,
      createdBy,
    });
  } catch (error) {
    // Put the file back where the reader dropped it, so the failure leaves things as
    // they were. If even that fails, say where the file is rather than losing it.
    try {
      await files.store.moveFile(libraryRoot, relativePath, intakeRoot, parsed.intakeFileName);
    } catch (moveBackError) {
      throw new Error(
        `The video could not be saved, and its file could not be moved back to the intake folder. It is at ${relativePath} in the library folder. (${
          error instanceof Error ? error.message : String(error)
        }; ${moveBackError instanceof Error ? moveBackError.message : String(moveBackError)})`,
      );
    }
    throw error;
  }
}

async function chooseLibraryPath(
  repo: VideoLibraryRepository,
  files: VideoLibraryFiles,
  libraryRoot: string,
  videoCode: string,
  intakeFileName: string,
): Promise<string> {
  const preferred = libraryPathFor(videoCode, intakeFileName);
  for (let n = 1; n <= MAX_COLLISION_ATTEMPTS; n += 1) {
    const candidate = withCollisionSuffix(preferred, n);
    if (repo.isRelativePathTaken(candidate)) continue;
    if (await files.store.exists(libraryRoot, candidate)) continue;
    return candidate;
  }
  throw new Error(`Too many files are already named like ${preferred} in the library folder.`);
}

// ---------------------------------------------------------------------------
// Editing and deleting
// ---------------------------------------------------------------------------

/** Saves a video's fields. The file is never moved, even when the code changes. */
export function updateVideo(repo: VideoLibraryRepository, input: UpdateVideoInput): Video {
  const parsed = updateVideoSchema.parse(input);
  if (!repo.getVideoById(parsed.id)) throw new Error("That video no longer exists.");
  assertCodeIsFree(repo, parsed.videoCode, parsed.id);
  return repo.updateVideo(parsed.id, {
    videoCode: parsed.videoCode,
    title: parsed.title,
    description: parsed.description,
    durationSeconds: parsed.durationSeconds,
    isVr: parsed.isVr,
    language: parsed.language,
    hasCaptions: parsed.hasCaptions,
    categories: parsed.categories,
    tags: parsed.tags,
  });
}

export interface DeleteVideoResult {
  /** `recycled`: in the bin, file kept. `purged`: entry, file and screenshots gone. */
  outcome: "recycled" | "purged";
  /** Files that could not be removed, by relative path — reported, not swallowed. */
  leftBehind: string[];
}

/**
 * Deletes a video: to the bin with its file kept, or — with `deleteFile` — for good,
 * file and screenshots included.
 */
export async function deleteVideo(
  repo: VideoLibraryRepository,
  files: VideoLibraryFiles,
  input: DeleteVideoInput,
): Promise<DeleteVideoResult> {
  const parsed = deleteVideoSchema.parse(input);
  const existing = repo.getVideoById(parsed.id);
  if (!existing) throw new Error("That video no longer exists.");

  if (!parsed.deleteFile) {
    repo.recycleVideo(parsed.id);
    return { outcome: "recycled", leftBehind: [] };
  }

  const libraryRoot = requireLibraryRoot(files);
  const screenshotPaths = repo.listScreenshots(parsed.id).map((shot) => shot.relativePath);
  repo.deleteVideo(parsed.id);
  const leftBehind = await removeVideoFiles(files, libraryRoot, parsed.id, existing.relativePath, screenshotPaths);
  return { outcome: "purged", leftBehind };
}

/**
 * Deletes a video's .mp4 and screenshots, then its (now empty) screenshot folder.
 * Every file is attempted; the ones that fail are returned rather than stopping the rest.
 */
async function removeVideoFiles(
  files: VideoLibraryFiles,
  libraryRoot: string,
  videoId: number,
  videoPath: string,
  screenshotPaths: string[],
): Promise<string[]> {
  const leftBehind: string[] = [];
  for (const relativePath of [videoPath, ...screenshotPaths]) {
    try {
      await files.store.deleteFile(libraryRoot, relativePath);
    } catch {
      leftBehind.push(relativePath);
    }
  }
  try {
    await files.store.removeEmptyFolder(libraryRoot, screenshotFolderFor(videoId));
  } catch {
    // An emptied folder that will not go is clutter, not a failure the reader can act on.
  }
  return leftBehind;
}

// ---------------------------------------------------------------------------
// The recycle bin
// ---------------------------------------------------------------------------

export function listRecycledVideos(repo: VideoLibraryRepository): RecycledVideo[] {
  return repo.listRecycledVideos();
}

/**
 * Puts binned videos back at their original ids.
 *
 * Refused for one whose code a live video has taken since — two entries with one code
 * is exactly what the code check exists to stop. The others are still restored.
 */
export function restoreRecycledVideos(
  repo: VideoLibraryRepository,
  recycledIds: number[],
): { restored: Video[]; refused: { title: string; reason: string }[] } {
  const restored: Video[] = [];
  const refused: { title: string; reason: string }[] = [];
  for (const recycledId of recycledIds) {
    const binned = repo.getRecycledVideo(recycledId);
    if (!binned) continue;
    const holder = binned.videoCode === "" ? undefined : repo.findVideoByCode(binned.videoCode);
    if (holder) {
      refused.push({ title: binned.title, reason: `Video ID ${binned.videoCode} is now used by “${holder.title}”.` });
      continue;
    }
    if (repo.isVideoIdTaken(binned.videoId)) {
      refused.push({ title: binned.title, reason: `Entry #${binned.videoId} is taken.` });
      continue;
    }
    restored.push(repo.restoreRecycledVideo(recycledId));
  }
  return { restored, refused };
}

/** Removes bin rows for good — and, with `deleteFiles`, their .mp4s and screenshots. */
export async function purgeRecycledVideos(
  repo: VideoLibraryRepository,
  files: VideoLibraryFiles,
  input: PurgeRecycledVideosInput,
): Promise<{ purgedCount: number; leftBehind: string[] }> {
  const parsed = purgeRecycledVideosSchema.parse(input);
  const libraryRoot = parsed.deleteFiles ? requireLibraryRoot(files) : "";
  let purgedCount = 0;
  const leftBehind: string[] = [];
  for (const recycledId of parsed.recycledIds) {
    const binned = repo.getRecycledVideo(recycledId);
    if (!binned) continue;
    const screenshotPaths = repo.listRecycledScreenshotPaths(recycledId);
    repo.deleteRecycledVideo(recycledId);
    purgedCount += 1;
    if (parsed.deleteFiles) {
      leftBehind.push(
        ...(await removeVideoFiles(files, libraryRoot, binned.videoId, binned.relativePath, screenshotPaths)),
      );
    }
  }
  return { purgedCount, leftBehind };
}

// ---------------------------------------------------------------------------
// Thumbnail and screenshots
// ---------------------------------------------------------------------------

/** Shrinks a picture to 640px and stores it as the video's thumbnail, replacing any. */
export async function setVideoThumbnail(
  repo: VideoLibraryRepository,
  processor: VideoImageProcessor,
  input: VideoImageUploadInput,
): Promise<void> {
  const parsed = videoImageUploadSchema.parse(input);
  if (!repo.getVideoById(parsed.videoId)) throw new Error("That video no longer exists.");
  const decoded = decodeImageUpload(parsed.image, VIDEO_IMAGE_MAX_UPLOAD_BYTES);
  const shrunk = await processor.shrinkToJpeg(decoded, VIDEO_THUMBNAIL_MAX_EDGE);
  repo.setThumbnail(parsed.videoId, { data: shrunk.data, mimeType: "image/jpeg" });
}

export function clearVideoThumbnail(repo: VideoLibraryRepository, videoId: number): void {
  if (!repo.getVideoById(videoId)) throw new Error("That video no longer exists.");
  repo.setThumbnail(videoId, null);
}

/** Only for the thumbnail route. */
export function getVideoThumbnail(repo: VideoLibraryRepository, videoId: number) {
  return repo.getThumbnail(videoId);
}

/**
 * Shrinks a picture to 1280px and files it as the video's next screenshot, in the
 * lowest free slot of three. Refused when all three are taken.
 */
export async function addVideoScreenshot(
  repo: VideoLibraryRepository,
  files: VideoLibraryFiles,
  processor: VideoImageProcessor,
  input: VideoImageUploadInput,
): Promise<VideoScreenshot> {
  const parsed = videoImageUploadSchema.parse(input);
  const libraryRoot = requireLibraryRoot(files);
  if (!repo.getVideoById(parsed.videoId)) throw new Error("That video no longer exists.");

  const slot = nextScreenshotSlot(
    repo.listScreenshots(parsed.videoId).map((shot) => shot.sortOrder),
    VIDEO_MAX_SCREENSHOTS,
  );
  if (slot === undefined) {
    throw new Error(`A video can have at most ${VIDEO_MAX_SCREENSHOTS} screenshots. Remove one first.`);
  }

  const decoded = decodeImageUpload(parsed.image, VIDEO_IMAGE_MAX_UPLOAD_BYTES);
  const shrunk = await processor.shrinkToJpeg(decoded, VIDEO_SCREENSHOT_MAX_EDGE);
  const relativePath = screenshotRelativePath(parsed.videoId, slot);
  await files.store.writeFile(libraryRoot, relativePath, shrunk.data);
  return repo.addScreenshot({
    videoId: parsed.videoId,
    relativePath,
    width: shrunk.width,
    height: shrunk.height,
    byteSize: shrunk.data.length,
    sortOrder: slot,
  });
}

/** Removes one screenshot: the row first, then its file. */
export async function removeVideoScreenshot(
  repo: VideoLibraryRepository,
  files: VideoLibraryFiles,
  screenshotId: number,
): Promise<void> {
  const shot = repo.getScreenshotById(screenshotId);
  if (!shot) return;
  const libraryRoot = requireLibraryRoot(files);
  repo.deleteScreenshot(screenshotId);
  await files.store.deleteFile(libraryRoot, shot.relativePath);
}

/** One screenshot's bytes for the serving route, checked to belong to `videoId`. */
export async function readVideoScreenshot(
  repo: VideoLibraryRepository,
  files: VideoLibraryFiles,
  videoId: number,
  screenshotId: number,
): Promise<Buffer | undefined> {
  const shot = repo.getScreenshotById(screenshotId);
  if (!shot || shot.videoId !== videoId || files.libraryRoot.trim() === "") return undefined;
  return files.store.readFile(files.libraryRoot, shot.relativePath);
}

// ---------------------------------------------------------------------------
// Categories and tags
// ---------------------------------------------------------------------------

/** The ceiling on one taxonomy icon — the Document Library's 128 KB. */
export const MAX_VIDEO_TAXONOMY_ICON_BYTES = 128 * 1024;

export function listCategories(repo: VideoLibraryRepository): VideoTaxonomyItem[] {
  return repo.listCategories();
}

export function listTags(repo: VideoLibraryRepository): VideoTaxonomyItem[] {
  return repo.listTags();
}

export function saveCategory(
  repo: VideoLibraryRepository,
  input: { name: string; description?: string },
): VideoTaxonomyItem {
  const parsed = videoTaxonomySchema.parse(input);
  return repo.upsertCategory(parsed.name, parsed.description);
}

export function saveTag(repo: VideoLibraryRepository, input: { name: string; description?: string }): VideoTaxonomyItem {
  const parsed = videoTaxonomySchema.parse(input);
  return repo.upsertTag(parsed.name, parsed.description);
}

/** Deletes a category; videos simply stop being filed under it. Never deletes a video. */
export function deleteCategory(repo: VideoLibraryRepository, name: string): void {
  repo.deleteCategory(name);
}

export function deleteTag(repo: VideoLibraryRepository, name: string): void {
  repo.deleteTag(name);
}

function findTaxonomy(items: VideoTaxonomyItem[], name: string) {
  return items.find((item) => item.name.toLowerCase() === name.trim().toLowerCase());
}

export function setCategoryIcon(repo: VideoLibraryRepository, name: string, input: ImageUploadInput): void {
  if (!findTaxonomy(repo.listCategories(), name)) throw new Error(`No category named "${name}".`);
  repo.setCategoryIcon(name, decodeImageUpload(input, MAX_VIDEO_TAXONOMY_ICON_BYTES));
}

export function clearCategoryIcon(repo: VideoLibraryRepository, name: string): void {
  if (!findTaxonomy(repo.listCategories(), name)) throw new Error(`No category named "${name}".`);
  repo.setCategoryIcon(name, null);
}

export function setTagIcon(repo: VideoLibraryRepository, name: string, input: ImageUploadInput): void {
  if (!findTaxonomy(repo.listTags(), name)) throw new Error(`No tag named "${name}".`);
  repo.setTagIcon(name, decodeImageUpload(input, MAX_VIDEO_TAXONOMY_ICON_BYTES));
}

export function clearTagIcon(repo: VideoLibraryRepository, name: string): void {
  if (!findTaxonomy(repo.listTags(), name)) throw new Error(`No tag named "${name}".`);
  repo.setTagIcon(name, null);
}

/** Only for the icon routes. */
export function getCategoryIcon(repo: VideoLibraryRepository, name: string) {
  return repo.getCategoryIcon(name);
}

export function getTagIcon(repo: VideoLibraryRepository, name: string) {
  return repo.getTagIcon(name);
}
