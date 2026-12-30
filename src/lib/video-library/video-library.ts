// The Video Library's use-cases: functions that take data and return data, callable
// identically from the web app and the CLI.
//
// ## The ordering rule
//
// Two stores are in play — the database (the catalogue) and the share (the files) —
// and they cannot be written atomically. Every operation is sequenced so a failure
// leaves the RECOVERABLE state, the rule the Document Library set:
//
// - **Filing** moves the files FIRST, then writes the row. If a move or the row fails,
//   the moved files go back to intake, so a file never sits in the library with no entry.
// - **Editing** a video's first category moves its files FIRST, then writes the row and
//   the new paths together. If a move or the row fails, the files go back where they were.
// - **Removing a part** deletes the row first, then the file (the same reason as below).
// - **Adding a screenshot** writes the JPEG first, then the row. A crash between leaves
//   an orphan picture — invisible and harmless.
// - **Deleting** removes rows FIRST, then files. A crash between leaves files nothing
//   points at, still on disk, rather than an entry pointing at a deleted file.

import { inspectAvi, inspectMatroska, inspectMp4, joinVideoPath, videoContainerOf } from "@/lib/video";
import { decodeImageUpload, type ImageUploadInput } from "@/lib/shared/image-upload";
import {
  categoryFolderFor,
  categoryFolderOfPath,
  fileNameLooksVr,
  folderOfPath,
  relocateToCategoryFolder,
  guessDescriptionFromFileName,
  guessTitleFromFileName,
  guessVideoCodeFromFileName,
  libraryPartPathFor,
  nfoPathCandidates,
  nfoPathFor,
  sameNamePathFor,
  isLegacyScreenshotPath,
  nextScreenshotSlot,
  SCREENSHOT_NAME_MAX_NUMBER,
  screenshotFolderFor,
  screenshotRelativePath,
  screenshotStemFor,
  thumbnailRelativePath,
  videoFolderFor,
  withCollisionSuffix,
  withDefaultCategory,
} from "./library-layout";
import type {
  VideoImageProcessor,
  VideoLibraryFiles,
  VideoLibraryRepository,
  VideoPathUpdates,
} from "./ports";
import {
  VIDEO_IMAGE_MAX_UPLOAD_BYTES,
  VIDEO_INTAKE_MAX_UPLOAD_BYTES,
  VIDEO_MAX_PARTS,
  VIDEO_MAX_SCREENSHOTS,
  VIDEO_SCREENSHOT_MAX_EDGE,
  VIDEO_THUMBNAIL_MAX_EDGE,
  VIDEO_PERSONAL_NOTE_MAX,
  fitVideoTitle,
  addVideoPartsSchema,
  deleteVideoSchema,
  filePickedVideoSchema,
  fileShortVideosSchema,
  discardIntakeUploadsSchema,
  fileVideoSchema,
  VideoUploadTooLargeError,
  intakeFileNamesSchema,
  intakePickFolderSchema,
  intakeSourceFolderSchema,
  intakeUploadFileNameSchema,
  purgeRecycledVideosSchema,
  relocateScreenshotsSchema,
  type RelocateScreenshotsInput,
  reorderVideoPartsSchema,
  updateVideoSchema,
  videoCodeSchema,
  videoFilterSchema,
  videoImageUploadSchema,
  videoTaxonomySchema,
  mergeVideoTagsSchema,
  type MergeVideoTagsInput,
  renameVideoTaxonomySchema,
  type RenameVideoTaxonomyInput,
  type AddVideoPartsInput,
  type DeleteVideoInput,
  type FilePickedVideoInput,
  type FileShortVideosInput,
  type DiscardIntakeUploadsInput,
  type FileVideoInput,
  type PurgeRecycledVideosInput,
  type ReorderVideoPartsInput,
  type UpdateVideoInput,
  type VideoFilterInput,
  type VideoImageUploadInput,
} from "./schema";
import {
  describePickedVideo,
  describeVideoNfo,
  fitNfoPersonalNote,
  findRelatedFiles,
  findSameNameFiles,
  findThumbnailFileName,
  findScreenshotFileNames,
  findNfoFileName,
  folderBaseName,
  isPathInside,
  parseIntakeFolderName,
  parseVideoNfo,
  type VideoNfo,
} from "./folder-intake";
import { applyIntakeTagRules, type IntakeTagRule } from "./intake-tag-rules";
import { SHORT_VIDEO_CATEGORY, shortVideoTitle } from "./short-videos";
import type {
  IntakeBrowseListing,
  IntakeFile,
  IntakeFolderSummary,
  IntakePartPrefill,
  IntakePrefill,
  MissingVideoPart,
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

/**
 * The folder a filing reads from: the intake folder, or a metadata folder picked
 * anywhere on the NAS (Min, 2026-12-07). The second is validated as a full path and
 * refused when it is the library folder or inside it — those files are already filed,
 * and moving a file within the library would orphan the entry that holds it.
 */
function sourceRootFor(files: VideoLibraryFiles, sourceFolder: string | undefined): string {
  if (sourceFolder === undefined) return requireIntakeRoot(files);
  const folder = intakeSourceFolderSchema.parse(sourceFolder);
  if (files.libraryRoot.trim() !== "" && isPathInside(files.libraryRoot, folder)) {
    throw new Error("That folder is inside the library folder — the videos there are already filed.");
  }
  return folder;
}

/** Refuses a code another live video already holds. `exceptId` is the video being edited. */
function assertCodeIsFree(repo: VideoLibraryRepository, videoCode: string, exceptId?: number): void {
  if (videoCode === "") return;
  const holder = repo.findVideoByCode(videoCode);
  if (holder && holder.id !== exceptId) {
    throw new Error(`Video ID ${videoCode} is already used by “${holder.title}”.`);
  }
}

/** The video already holding an ID the New Video form is about to file. */
export interface ExistingVideoForIntake {
  id: number;
  /** As stored — upper-case. */
  videoCode: string;
  title: string;
}

/**
 * "Check for duplicate video ID before saving" (Min, 2026-12-27): the live video that
 * already holds `rawVideoCode`, or `undefined`. The **same rule as Save**
 * (`assertCodeIsFree`): the schema's normalising, then an exact, case-blind match — so the
 * early warning fires exactly when Save would refuse. A blank or malformed ID (half
 * typed) is no match, not an error: Save reports a malformed one in its own words.
 */
export function findExistingVideoForIntake(
  repo: VideoLibraryRepository,
  rawVideoCode: unknown,
): ExistingVideoForIntake | undefined {
  const parsed = videoCodeSchema.safeParse(rawVideoCode);
  if (!parsed.success || parsed.data === "") return undefined;
  const holder = repo.findVideoByCode(parsed.data);
  return holder ? { id: holder.id, videoCode: holder.videoCode, title: holder.title } : undefined;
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
 * Puts an uploaded `.mp4` into the intake folder under its own name, where it is then
 * listed and filed like any file dropped there on the NAS. The bytes stream straight to
 * the share; `maxBytes` is enforced as they arrive.
 *
 * `declaredBytes` (the browser's `File.size`, sent alongside) refuses an oversized file
 * before a byte is read — a courtesy only, since a sender can lie about it; the counted
 * bytes are what actually enforce the cap.
 */
export async function uploadToIntake(
  files: VideoLibraryFiles,
  input: { fileName: string; stream: ReadableStream<Uint8Array>; declaredBytes?: number },
  maxBytes: number = VIDEO_INTAKE_MAX_UPLOAD_BYTES,
): Promise<{ fileName: string; byteSize: number }> {
  const intakeRoot = requireIntakeRoot(files);
  const fileName = intakeUploadFileNameSchema.parse(input.fileName);
  if (input.declaredBytes !== undefined && input.declaredBytes > maxBytes) throw new VideoUploadTooLargeError(maxBytes);
  if (await files.store.exists(intakeRoot, fileName)) {
    throw new Error(`“${fileName}” is already in the intake folder. Rename the file and upload it again.`);
  }
  const { byteSize } = await files.store.saveIntakeUpload(intakeRoot, fileName, input.stream, maxBytes);
  return { fileName, byteSize };
}

/**
 * "Upload several files" (Min, 2026-12-29): deletes uploads from the intake folder again
 * — the ones that failed to file, or that the reader removed from the list before filing.
 * Permanent, not to a recycle bin. Top-level video files of the intake folder only
 * (`intakeFileNameSchema` refuses a path); a name already gone counts as deleted. One
 * that cannot be deleted is reported and the rest carry on.
 */
export async function discardIntakeUploads(
  files: VideoLibraryFiles,
  input: DiscardIntakeUploadsInput,
): Promise<{ deleted: string[]; failed: { fileName: string; error: string }[] }> {
  const { fileNames } = discardIntakeUploadsSchema.parse(input);
  const intakeRoot = requireIntakeRoot(files);
  const result: { deleted: string[]; failed: { fileName: string; error: string }[] } = { deleted: [], failed: [] };
  for (const fileName of fileNames) {
    try {
      await files.store.deleteFile(intakeRoot, fileName);
      result.deleted.push(fileName);
    } catch (error) {
      result.failed.push({ fileName, error: error instanceof Error ? error.message : String(error) });
    }
  }
  return result;
}

/** What one intake file's header says: its length, and whether it carries VR metadata. */
async function inspectIntakeFile(
  files: VideoLibraryFiles,
  intakeRoot: string,
  fileName: string,
): Promise<IntakePartPrefill & { headerSaysVr: boolean }> {
  const stat = await files.store.statFile(intakeRoot, fileName);
  if (!stat) throw new Error(`“${fileName}” is no longer in the intake folder.`);
  const read = (start: number, length: number) => files.store.readRange(intakeRoot, fileName, start, length);
  try {
    // V19: Matroska / WebM have their own header. They carry no VR metadata this reads,
    // so their VR guess comes from the file name alone.
    const reader = videoContainerOf(fileName)?.reader;
    if (reader === "matroska" || reader === "avi") {
      // AVI (2026-12-07) likewise: its RIFF header gives the length and nothing about VR.
      const facts = reader === "avi" ? await inspectAvi(read, stat.bytes) : await inspectMatroska(read, stat.bytes);
      return {
        fileName,
        byteSize: stat.bytes,
        durationSeconds: Math.round(facts.durationSeconds ?? 0),
        problems: facts.problems,
        headerSaysVr: false,
      };
    }
    const facts = await inspectMp4(read, stat.bytes);
    return {
      fileName,
      byteSize: stat.bytes,
      durationSeconds: Math.round(facts.durationSeconds ?? 0),
      problems: facts.problems,
      headerSaysVr: facts.video?.stereo !== undefined || facts.video?.fieldOfView !== undefined,
    };
  } catch (error) {
    // Not an error for the form: it still opens, with a length of 0 and the reason.
    return {
      fileName,
      byteSize: stat.bytes,
      durationSeconds: 0,
      problems: [`The file's header could not be read (${error instanceof Error ? error.message : String(error)}).`],
      headerSaysVr: false,
    };
  }
}

/**
 * What the New Video form starts with for one or more intake files (its parts, in the
 * order picked): each part's size and length from its mp4 header, the total length, and
 * a code, title and VR flag guessed from the first part's name and any part's header.
 * `sourceFolder` reads the files from a metadata folder instead of the intake folder.
 */
export async function prefillFromIntake(
  files: VideoLibraryFiles,
  rawFileNames: string[],
  sourceFolder?: string,
): Promise<IntakePrefill> {
  const intakeRoot = sourceRootFor(files, sourceFolder);
  const fileNames = intakeFileNamesSchema.parse(rawFileNames);
  const inspected: (IntakePartPrefill & { headerSaysVr: boolean })[] = [];
  for (const fileName of fileNames) inspected.push(await inspectIntakeFile(files, intakeRoot, fileName));
  const first = fileNames[0];
  return {
    parts: inspected.map((part) => ({
      fileName: part.fileName,
      byteSize: part.byteSize,
      durationSeconds: part.durationSeconds,
      problems: part.problems,
    })),
    durationSeconds: inspected.reduce((total, part) => total + part.durationSeconds, 0),
    videoCode: guessVideoCodeFromFileName(first),
    title: guessTitleFromFileName(first),
    description: guessDescriptionFromFileName(first),
    isVr: inspected.some((part) => part.headerSaysVr) || fileNames.some(fileNameLooksVr),
    actors: [],
    tags: [],
  };
}

// ---------------------------------------------------------------------------
// Intake from a folder that contains meta data (2026-12-07)
// ---------------------------------------------------------------------------

/** The largest thumbnail picture (`<ID>.jpg` / `fanart.jpg`) read into memory. Real ones are a few MB. */
const MAX_FANART_BYTES = 30 * 1024 * 1024;

/**
 * What a metadata folder holds — its ID and title from the folder's name, its `.mp4`
 * parts (by name), its `.nfo`, and the thumbnail picture (`<ID>.jpg`, else `fanart.jpg`). Reads only file
 * names; what the Intake screen shows before File it.
 */
export async function inspectIntakeFolder(files: VideoLibraryFiles, folder: string): Promise<IntakeFolderSummary> {
  const root = sourceRootFor(files, folder);
  const names = await files.store.listFileNames(root);
  const mp4Files = [...(await files.store.listIntake(root))].sort((a, b) =>
    a.fileName.localeCompare(b.fileName, undefined, { numeric: true, sensitivity: "base" }),
  );
  const folderName = folderBaseName(root);
  const parsed = parseIntakeFolderName(folderName);
  const videoCode = parsed.videoCode || (mp4Files[0] ? guessVideoCodeFromFileName(mp4Files[0].fileName) : "");
  return {
    folder: root,
    folderName,
    videoCode,
    title: parsed.description,
    mp4Files,
    nfoFileName: findNfoFileName(names, videoCode),
    thumbnailFileName: findThumbnailFileName(names, videoCode),
    // `<ID>_SS_##.jpg` (2026-12-27): what Tools → Video Library Preparation downloads.
    screenshotFileNames: findScreenshotFileNames(names, videoCode, VIDEO_MAX_SCREENSHOTS),
  };
}

/**
 * What the File a video form starts with for a metadata folder: every `.mp4` as a part
 * (by name), the ID from the folder's name, the title from its ` - description`, the
 * description built from the `.nfo`, and `<ID>.jpg` (else `fanart.jpg`) shrunk to the
 * thumbnail size.
 *
 * A missing or unreadable `.nfo` or picture is not an error — the form opens with
 * less filled in, and `notes` says what. A folder with no `.mp4` is refused. Nothing is
 * moved or written here.
 */
export async function prefillFromIntakeFolder(
  files: VideoLibraryFiles,
  processor: VideoImageProcessor,
  folder: string,
  /** Meta Data → Intake Tag parsing; `listIntakeTagRules(repo)`. None = genres unchanged. */
  tagRules: readonly IntakeTagRule[] = [],
): Promise<IntakePrefill> {
  const summary = await inspectIntakeFolder(files, folder);
  // `mp4Files` is the historical name: since V19 it holds every video container.
  if (summary.mp4Files.length === 0) throw new Error(`There is no video file in “${summary.folderName}”.`);
  if (summary.mp4Files.length > VIDEO_MAX_PARTS) {
    throw new Error(`“${summary.folderName}” holds ${summary.mp4Files.length} video files; a video can have at most ${VIDEO_MAX_PARTS} parts.`);
  }
  const root = summary.folder;
  const base = await prefillFromIntake(files, summary.mp4Files.map((file) => file.fileName), root);
  const notes: string[] = [];

  const nfo = await readNfo(files, root, summary.nfoFileName, summary.videoCode, notes);
  const description = nfo ? describeVideoNfo(nfo) : "";
  if (nfo && description === "") notes.push(`${summary.nfoFileName} holds none of title, plot, tagline, genre or actor.`);
  const thumbnail = await readThumbnail(files, processor, root, summary.thumbnailFileName, notes, () =>
    `No ${summary.videoCode || "<ID>"}.jpg or fanart.jpg was found, so there is no thumbnail.`,
  );
  const screenshots = await readScreenshots(files, processor, root, summary.screenshotFileNames, notes);

  return {
    ...base,
    screenshots,
    videoCode: summary.videoCode || base.videoCode,
    // The folder name's description is the title (Min's call); then the .nfo's; then the
    // guess. Cut to the title limit, never refused (Min, 2026-12-22).
    title: fitVideoTitle(summary.title || nfo?.title || base.title),
    description,
    personalNote: personalNoteOf(nfo, summary.nfoFileName, notes),
    // Into the field as well as the description's `Actor = …` line (Min, 2026-12-08).
    actors: nfo?.actors ?? [],
    // The genres as tags, as well as the description's `Genre = …` line (Min, 2026-12-09).
    // The genres as tags, rewritten by Meta Data → Intake Tag parsing (migration 0215).
    tags: applyIntakeTagRules(nfo?.genres ?? [], tagRules),
    sourceFolder: root,
    sourceFiles: summary.mp4Files,
    thumbnail,
    notes,
  };
}

/**
 * "Erase source folder after intake" (Min, 2026-12-15): erases a metadata folder that
 * has just been filed — every file and sub-folder left in it, then the folder itself.
 * Returns the folder erased.
 *
 * Refused, so a wrong path can never wipe the collection: a relative path, a folder
 * inside the library (`sourceRootFor`), the intake or library folder itself or any
 * folder holding either, and a drive or share root.
 */
export async function eraseIntakeSourceFolder(files: VideoLibraryFiles, folder: string): Promise<string> {
  const root = sourceRootFor(files, folder);
  for (const kept of [files.intakeRoot, files.libraryRoot]) {
    if (kept.trim() !== "" && isPathInside(root, kept)) {
      throw new Error(`${root} is, or holds, the Video Library's intake or library folder — it is not erased.`);
    }
  }
  if (isTopLevelPath(root)) throw new Error(`${root} is a drive or share root — it is not erased.`);
  await files.store.deleteFolder(root);
  return root;
}

/** `C:/`, `C:/x`, `/x`, `//host` or `//host/share` — too near the top to ever erase. */
function isTopLevelPath(folder: string): boolean {
  const segments = folder.split(/[\\/]+/).filter((segment) => segment !== "");
  const isUnc = /^[\\/]{2}[^\\/]/.test(folder);
  const isDrive = /^[A-Za-z]:$/.test(segments[0] ?? "");
  return segments.length < (isUnc || isDrive ? 3 : 2);
}

/**
 * The `.nfo`'s `<personal_note>` as the form's starting Personal note (Min, 2026-12-22),
 * cut to the note's limit with a line in `notes` when it had to be. `""` with no `.nfo`.
 */
function personalNoteOf(nfo: VideoNfo | undefined, nfoFileName: string | undefined, notes: string[]): string {
  if (!nfo) return "";
  const { personalNote, cut } = fitNfoPersonalNote(nfo.personalNote);
  if (cut) {
    notes.push(`${nfoFileName ?? "The .nfo"}'s personal note is longer than ${VIDEO_PERSONAL_NOTE_MAX} characters, so it was cut to fit.`);
  }
  return personalNote;
}

/**
 * Reads and parses a `.nfo`, or says in `notes` why there is none. Undefined when there
 * is no file or it cannot be read — never an error, the form opens with less filled in.
 */
async function readNfo(
  files: VideoLibraryFiles,
  root: string,
  nfoFileName: string | undefined,
  videoCode: string,
  notes: string[],
): Promise<VideoNfo | undefined> {
  if (nfoFileName === undefined) {
    notes.push(`No ${videoCode || "<ID>"}.nfo was found, so the description has no .nfo lines.`);
    return undefined;
  }
  const bytes = await files.store.readFile(root, nfoFileName);
  if (!bytes) {
    notes.push(`${nfoFileName} could not be read.`);
    return undefined;
  }
  return parseVideoNfo(bytes.toString("utf8"));
}

/**
 * Shrinks a picture to the thumbnail size, or says in `notes` why there is none. A
 * missing, oversized or unreadable picture is a note, never an error.
 */
/**
 * A metadata folder's `<ID>_SS_##.jpg` files as the form's screenshots (2026-12-27),
 * shrunk to the screenshot size, in order. One that can't be read or isn't a picture is
 * a note, not an error — the others still come.
 */
async function readScreenshots(
  files: VideoLibraryFiles,
  processor: VideoImageProcessor,
  root: string,
  fileNames: readonly string[],
  notes: string[],
): Promise<NonNullable<IntakePrefill["screenshots"]>> {
  const shots: NonNullable<IntakePrefill["screenshots"]> = [];
  for (const fileName of fileNames) {
    const stat = await files.store.statFile(root, fileName);
    const bytes = stat && stat.bytes <= MAX_FANART_BYTES ? await files.store.readFile(root, fileName) : undefined;
    if (!bytes) {
      notes.push(stat ? `${fileName} is too large to use (over 30 MB).` : `${fileName} could not be read.`);
      continue;
    }
    try {
      const shrunk = await processor.shrinkToJpeg({ data: bytes, mimeType: "image/jpeg" }, VIDEO_SCREENSHOT_MAX_EDGE);
      shots.push({ mimeType: "image/jpeg", base64Data: shrunk.data.toString("base64") });
    } catch (error) {
      notes.push(`${fileName} is not a picture this server can read (${error instanceof Error ? error.message : String(error)}).`);
    }
  }
  return shots;
}

async function readThumbnail(
  files: VideoLibraryFiles,
  processor: VideoImageProcessor,
  root: string,
  fileName: string | undefined,
  notes: string[],
  missingNote: () => string,
): Promise<IntakePrefill["thumbnail"]> {
  if (fileName === undefined) {
    notes.push(missingNote());
    return undefined;
  }
  const stat = await files.store.statFile(root, fileName);
  const bytes = stat && stat.bytes <= MAX_FANART_BYTES ? await files.store.readFile(root, fileName) : undefined;
  if (!bytes) {
    notes.push(stat ? `${fileName} is too large to use (over 30 MB).` : `${fileName} could not be read.`);
    return undefined;
  }
  try {
    const shrunk = await processor.shrinkToJpeg({ data: bytes, mimeType: "image/jpeg" }, VIDEO_THUMBNAIL_MAX_EDGE);
    return { mimeType: "image/jpeg", base64Data: shrunk.data.toString("base64") };
  } catch (error) {
    notes.push(`${fileName} is not a picture this server can read (${error instanceof Error ? error.message : String(error)}).`);
    return undefined;
  }
}

// ---------------------------------------------------------------------------
// Pick files on the NAS (Min, 2026-12-10)
//
// Browse inside the intake folder, pick one or more video files (one video's parts), and
// their `.nfo` and `<ID>.jpg` are found by the first part's ID. Filing moves the parts
// and the `.nfo` (beside the video, named like it) into the library, then DELETES the
// `.jpg` — its picture is already the thumbnail (Min's call, 2026-12-10).
// ---------------------------------------------------------------------------

/**
 * The full path of a folder inside the intake folder. The relative path is validated by
 * the schema (no `..`, nothing absolute), so the result can never leave the intake
 * folder; a library folder nested inside it is refused, as everywhere else.
 */
function pickedFolderRoot(files: VideoLibraryFiles, rawFolder: string): { root: string; relative: string } {
  const intakeRoot = requireIntakeRoot(files);
  const relative = intakePickFolderSchema.parse(rawFolder);
  const root = joinVideoPath(intakeRoot, relative);
  if (files.libraryRoot.trim() !== "" && isPathInside(files.libraryRoot, root)) {
    throw new Error("That folder is inside the library folder — the videos there are already filed.");
  }
  return { root, relative };
}

/**
 * The related files of picked parts, among their folder's files: the `.nfo` and `.jpg`
 * the first part's ID finds, and each part's same-name files (`A123.mp4` -> `A123.srt`,
 * 2026-12-15) less those two, which their own rules handle.
 */
async function relatedFilesOf(files: VideoLibraryFiles, root: string, partFileNames: string[]) {
  const names = await files.store.listFileNames(root);
  const videoCode = guessVideoCodeFromFileName(partFileNames[0] ?? "");
  const related = findRelatedFiles(names, videoCode);
  const sameName = partFileNames.flatMap((partFileName, partIndex) =>
    findSameNameFiles(names, partFileName, [related.nfoFileName, related.thumbnailFileName]).map((fileName) => ({
      partIndex,
      fileName,
    })),
  );
  return { videoCode, ...related, sameName };
}

/**
 * One level of the pick browser: its sub-folders and its video files, each with the
 * `.nfo` and `.jpg` its ID finds. `folder` is relative to the intake folder (`""` = the
 * intake folder); `parent` is `null` there, so the browser can never climb out.
 */
export async function browseIntakeFiles(files: VideoLibraryFiles, folder: string): Promise<IntakeBrowseListing> {
  const { root, relative } = pickedFolderRoot(files, folder);
  const listing = await files.store.listFolders(root);
  const names = await files.store.listFileNames(root);
  const videos = [...(await files.store.listIntake(root))].sort((a, b) =>
    a.fileName.localeCompare(b.fileName, undefined, { numeric: true, sensitivity: "base" }),
  );
  const parentOf = (path: string) => (path === "" ? null : path.split("/").slice(0, -1).join("/"));
  return {
    path: relative,
    parent: parentOf(relative),
    // A library folder nested in the intake folder is not offered: its files are filed.
    folders: listing.folders.filter(
      (name) => files.libraryRoot.trim() === "" || !isPathInside(files.libraryRoot, joinVideoPath(root, name)),
    ),
    files: videos.map((file) => {
      const videoCode = guessVideoCodeFromFileName(file.fileName);
      const related = findRelatedFiles(names, videoCode);
      return {
        ...file,
        videoCode,
        ...related,
        sameNameFileNames: findSameNameFiles(names, file.fileName, [related.nfoFileName, related.thumbnailFileName]),
      };
    }),
  };
}

/**
 * What the File a video form starts with for picked files (one video's parts, in the
 * order picked). From the first part's name `<ID> (some description).mp4`: the ID, and
 * the `( … )` text as the description's first line. From `<ID>.nfo`: its `key = value`
 * lines after that, the title, the genres as tags, the actors and artists. From
 * `<ID>.jpg`: the thumbnail. Missing pieces are notes, not errors. Nothing moves here.
 */
export async function prefillFromPickedFiles(
  files: VideoLibraryFiles,
  processor: VideoImageProcessor,
  folder: string,
  rawFileNames: string[],
  /** Meta Data → Intake Tag parsing; `listIntakeTagRules(repo)`. None = genres unchanged. */
  tagRules: readonly IntakeTagRule[] = [],
): Promise<IntakePrefill> {
  const { root, relative } = pickedFolderRoot(files, folder);
  const base = await prefillFromIntake(files, rawFileNames, root);
  const related = await relatedFilesOf(
    files,
    root,
    base.parts.map((part) => part.fileName),
  );
  const notes: string[] = [];
  if (related.videoCode === "") notes.push("No video ID was found in the file name, so no .nfo or .jpg was looked for.");

  const nfo =
    related.videoCode === "" ? undefined : await readNfo(files, root, related.nfoFileName, related.videoCode, notes);
  const fileNameText = guessDescriptionFromFileName(base.parts[0].fileName);
  const thumbnail =
    related.videoCode === ""
      ? undefined
      : await readThumbnail(files, processor, root, related.thumbnailFileName, notes, () =>
          `No ${related.videoCode}.jpg was found, so there is no thumbnail.`,
        );

  const sourceFiles = [...(await files.store.listIntake(root))].sort((a, b) =>
    a.fileName.localeCompare(b.fileName, undefined, { numeric: true, sensitivity: "base" }),
  );
  return {
    ...base,
    // The .nfo's title, else the `( … )` text, else the file-name guess. Cut to the title
    // limit, never refused (Min, 2026-12-22).
    title: fitVideoTitle(nfo?.title || fileNameText || base.title),
    description: describePickedVideo(fileNameText, nfo ? describeVideoNfo(nfo) : ""),
    personalNote: personalNoteOf(nfo, related.nfoFileName, notes),
    actors: nfo?.actors ?? [],
    tags: applyIntakeTagRules(nfo?.genres ?? [], tagRules),
    sourceFolder: root,
    sourceFiles,
    thumbnail,
    notes,
    pickFolder: relative,
    relatedFiles: {
      nfoFileName: related.nfoFileName,
      thumbnailFileName: related.thumbnailFileName,
      sameNameFileNames: related.sameName.map((entry) => entry.fileName),
    },
  };
}

/**
 * Files picked files as a new video. The parts and the `.nfo` move exactly as a metadata
 * folder's do, and so does each part's same-name files (`A123.mp4` brings `A123.srt`,
 * renamed like the part, 2026-12-15) — all in one move, back together if anything fails. Only once the entry is written
 * is the `<ID>.jpg` deleted; a delete that fails does not undo the filing — it comes
 * back in `warnings`, naming the file left behind.
 *
 * The related files are found again here, from the first part's name, rather than
 * taken from the request.
 */
export async function fileVideoFromPickedFiles(
  repo: VideoLibraryRepository,
  files: VideoLibraryFiles,
  input: FilePickedVideoInput,
  createdBy: number | null,
): Promise<{ video: Video; warnings: string[] }> {
  const parsed = filePickedVideoSchema.parse(input);
  const { root } = pickedFolderRoot(files, parsed.pickFolder);
  const related = await relatedFilesOf(files, root, parsed.intakeFileNames);
  const video = await fileParts(repo, files, parsed, root, createdBy, related.nfoFileName, related.sameName);

  const warnings: string[] = [];
  if (related.thumbnailFileName !== undefined) {
    try {
      await files.store.deleteFile(root, related.thumbnailFileName);
    } catch (error) {
      warnings.push(
        `The video was filed, but ${related.thumbnailFileName} could not be deleted (${
          error instanceof Error ? error.message : String(error)
        }). It is still in ${root}.`,
      );
    }
  }
  return { video, warnings };
}

/** What a short-video batch did: the files filed, and the ones that were not, with why. */
export interface ShortVideoBatchResult {
  filed: { fileName: string; videoId: number; relativePath: string }[];
  failed: { fileName: string; error: string }[];
}

/**
 * Files short videos in a batch (Min, 2026-12-11): each picked file becomes its own
 * one-part video — no video ID, its file name (less the extension) as the title, its
 * length and VR flag from its header, the batch's categories (Short Video when none) and
 * tags. No thumbnail, no `.nfo`, no duplicate check (Min: same size and length is no
 * proof of a duplicate).
 *
 * Each file is filed on its own through the usual filing, so a failure leaves that file
 * in the intake folder and the batch goes on; the result says which files failed and
 * why. Only a bad request as a whole (an empty list, a folder outside the intake folder,
 * no library folder) throws.
 */
export async function fileShortVideos(
  repo: VideoLibraryRepository,
  files: VideoLibraryFiles,
  input: FileShortVideosInput,
  createdBy: number | null,
): Promise<ShortVideoBatchResult> {
  const parsed = fileShortVideosSchema.parse(input);
  requireLibraryRoot(files);
  const { root } = pickedFolderRoot(files, parsed.pickFolder);
  const categories = parsed.categories.length > 0 ? parsed.categories : [SHORT_VIDEO_CATEGORY];

  const result: ShortVideoBatchResult = { filed: [], failed: [] };
  for (const fileName of parsed.intakeFileNames) {
    try {
      const part = await inspectIntakeFile(files, root, fileName);
      const fields = fileVideoSchema.omit({ sourceFolder: true }).parse({
        intakeFileNames: [fileName],
        videoCode: "",
        title: shortVideoTitle(fileName),
        durationSeconds: part.durationSeconds,
        // The header only: a file name's "180"/"360" guess is for releases, and one wrong
        // VR flag would stop "Play selected" from playing the rest as one run.
        isVr: part.headerSaysVr,
        categories,
        tags: parsed.tags,
      });
      const video = await fileParts(repo, files, fields, root, createdBy, undefined);
      result.filed.push({ fileName, videoId: video.id, relativePath: video.files[0]?.relativePath ?? "" });
    } catch (error) {
      result.failed.push({ fileName, error: error instanceof Error ? error.message : String(error) });
    }
  }
  return result;
}

/**
 * Where each part will land: the layout rule inside `folder` (`<category>/<prefix>` for a
 * new video, the first part's folder for added parts), suffixed past anything taken.
 */
async function chooseLibraryPaths(
  repo: VideoLibraryRepository,
  files: VideoLibraryFiles,
  libraryRoot: string,
  folder: string,
  videoCode: string,
  parts: { intakeFileName: string; partNumber: number }[],
  isMultiPart: boolean,
): Promise<string[]> {
  const chosen: string[] = [];
  for (const part of parts) {
    const preferred = libraryPartPathFor(folder, videoCode, part.intakeFileName, part.partNumber, isMultiPart);
    let found: string | undefined;
    for (let n = 1; n <= MAX_COLLISION_ATTEMPTS && found === undefined; n += 1) {
      const candidate = withCollisionSuffix(preferred, n);
      // Also clear of the paths chosen for this filing's earlier parts.
      if (chosen.some((path) => path.toLowerCase() === candidate.toLowerCase())) continue;
      if (repo.isRelativePathTaken(candidate)) continue;
      if (await files.store.exists(libraryRoot, candidate)) continue;
      found = candidate;
    }
    if (found === undefined) throw new Error(`Too many files are already named like ${preferred} in the library folder.`);
    chosen.push(found);
  }
  return chosen;
}

/**
 * The folder a filed video's files, thumbnail and screenshots live in: its first part's
 * folder. A video whose every part was removed falls back to the layout rule's folder
 * for its first category and code — where a re-added file and new pictures then go.
 */
function homeFolderOf(video: Pick<Video, "files" | "categories" | "videoCode">): string {
  return folderOfPath(video.files[0]?.relativePath ?? "") || videoFolderFor(video.categories, video.videoCode);
}

/**
 * Moves intake files into the library, in order. If one move fails, the ones already
 * moved go back to intake before the error is raised, so a half-filed set never lingers.
 */
async function moveIntoLibrary(
  files: VideoLibraryFiles,
  intakeRoot: string,
  libraryRoot: string,
  moves: { intakeFileName: string; relativePath: string }[],
): Promise<void> {
  const done: typeof moves = [];
  try {
    for (const move of moves) {
      await files.store.moveFile(intakeRoot, move.intakeFileName, libraryRoot, move.relativePath);
      done.push(move);
    }
  } catch (error) {
    await moveBackToIntake(files, intakeRoot, libraryRoot, done, error);
    throw error;
  }
}

/**
 * Puts moved files back where the reader dropped them. If even that fails, the error
 * says where each stranded file is rather than losing it.
 */
async function moveBackToIntake(
  files: VideoLibraryFiles,
  intakeRoot: string,
  libraryRoot: string,
  moved: { intakeFileName: string; relativePath: string }[],
  cause: unknown,
): Promise<void> {
  const stranded: string[] = [];
  for (const move of [...moved].reverse()) {
    try {
      await files.store.moveFile(libraryRoot, move.relativePath, intakeRoot, move.intakeFileName);
    } catch {
      stranded.push(move.relativePath);
    }
  }
  if (stranded.length > 0) {
    throw new Error(
      `The video could not be saved, and these files could not be moved back to the intake folder — they are in the library folder at: ${stranded.join(", ")}. (${
        cause instanceof Error ? cause.message : String(cause)
      })`,
    );
  }
}

/**
 * Files one or more intake .mp4s as a new video — several files are its parts, in the
 * order given. Moves them into the library, then writes the entry; if the entry cannot
 * be written, the files go back to intake.
 */
export async function fileVideoFromIntake(
  repo: VideoLibraryRepository,
  files: VideoLibraryFiles,
  input: FileVideoInput,
  createdBy: number | null,
): Promise<Video> {
  const parsed = fileVideoSchema.parse(input);
  // The intake folder, or a metadata folder anywhere on the NAS. A failed filing moves
  // the files back to wherever they came from.
  const intakeRoot = sourceRootFor(files, parsed.sourceFolder);
  // From a metadata folder, its `<ID>.nfo` moves too (2026-12-07), found the way the form
  // found it (`inspectIntakeFolder`: the folder's own ID, else its only `.nfo`).
  const nfoFileName =
    parsed.sourceFolder !== undefined ? (await inspectIntakeFolder(files, intakeRoot)).nfoFileName : undefined;
  return fileParts(repo, files, parsed, intakeRoot, createdBy, nfoFileName);
}

/**
 * The filing both ways share: checks, headers, library paths, the moves (with the
 * `.nfo`, when there is one, named like the video and in the same move, so a failure
 * anywhere puts every file back where it came from), then the entry.
 */
async function fileParts(
  repo: VideoLibraryRepository,
  files: VideoLibraryFiles,
  parsed: Omit<ReturnType<typeof fileVideoSchema.parse>, "sourceFolder">,
  intakeRoot: string,
  createdBy: number | null,
  nfoFileName: string | undefined,
  /** Picked files' same-name companions (2026-12-15), each beside its part, renamed like it. */
  sameNameFiles: { partIndex: number; fileName: string }[] = [],
): Promise<Video> {
  const libraryRoot = requireLibraryRoot(files);
  assertCodeIsFree(repo, parsed.videoCode);
  // A category is mandatory (Min, 2026-12-07): none chosen means MISC — both on the row
  // and as the folder, which is the first category's.
  const categories = withDefaultCategory(parsed.categories);

  // Every header read before anything moves: a vanished file stops the filing here.
  const parts: (IntakePartPrefill & { headerSaysVr: boolean })[] = [];
  for (const fileName of parsed.intakeFileNames) parts.push(await inspectIntakeFile(files, intakeRoot, fileName));

  const isMultiPart = parts.length > 1;
  const paths = await chooseLibraryPaths(
    repo,
    files,
    libraryRoot,
    videoFolderFor(categories, parsed.videoCode),
    parsed.videoCode,
    parts.map((part, index) => ({ intakeFileName: part.fileName, partNumber: index + 1 })),
    isMultiPart,
  );
  const moves = parts.map((part, index) => ({ intakeFileName: part.fileName, relativePath: paths[index] }));
  if (nfoFileName !== undefined) moves.push(await planNfoMove(files, nfoFileName, libraryRoot, paths[0], isMultiPart));
  for (const companion of sameNameFiles) {
    const wanted = sameNamePathFor(paths[companion.partIndex], companion.fileName);
    moves.push(await planCompanionMove(files, companion.fileName, libraryRoot, wanted, moves));
  }
  await moveIntoLibrary(files, intakeRoot, libraryRoot, moves);

  try {
    return repo.createVideo({
      videoCode: parsed.videoCode,
      title: parsed.title,
      description: parsed.description,
      durationSeconds: parsed.durationSeconds,
      isVr: parsed.isVr,
      language: parsed.language,
      hasCaptions: parsed.hasCaptions,
      categories,
      tags: parsed.tags,
      actors: parsed.actors,
      personalRating: parsed.personalRating,
      personalNote: parsed.personalNote,
      files: parts.map((part, index) => ({
        relativePath: paths[index],
        originalFileName: part.fileName,
        fileSizeBytes: part.byteSize,
        durationSeconds: part.durationSeconds,
      })),
      createdBy,
    });
  } catch (error) {
    await moveBackToIntake(files, intakeRoot, libraryRoot, moves, error);
    throw error;
  }
}

/**
 * Where a same-name companion goes: `wanted`, or the videos' `-2` rule when that name is
 * taken in the library or by another file of this filing (an `.nfo` of the same name).
 */
async function planCompanionMove(
  files: VideoLibraryFiles,
  fileName: string,
  libraryRoot: string,
  wanted: string,
  planned: readonly { relativePath: string }[],
): Promise<{ intakeFileName: string; relativePath: string }> {
  for (let n = 1; n <= MAX_NFO_SUFFIX; n += 1) {
    const candidate = withCollisionSuffix(wanted, n);
    if (planned.some((move) => move.relativePath.toLowerCase() === candidate.toLowerCase())) continue;
    if ((await files.store.statFile(libraryRoot, candidate)) === undefined) {
      return { intakeFileName: fileName, relativePath: candidate };
    }
  }
  throw new Error(`There is no free name for ${fileName} beside ${wanted}.`);
}

/** The most `-2`, `-3`… tried for an `.nfo` name already taken in the library. */
const MAX_NFO_SUFFIX = 99;

/**
 * Where a filing's `.nfo` goes: beside the video's first part, named like it
 * (`nfoPathFor`). A name already taken in the library gets the videos' `-2` rule rather
 * than overwriting anything.
 */
async function planNfoMove(
  files: VideoLibraryFiles,
  nfoFileName: string,
  libraryRoot: string,
  firstPartPath: string,
  isMultiPart: boolean,
): Promise<{ intakeFileName: string; relativePath: string }> {
  const wanted = nfoPathFor(firstPartPath, isMultiPart);
  for (let n = 1; n <= MAX_NFO_SUFFIX; n += 1) {
    const candidate = withCollisionSuffix(wanted, n);
    if ((await files.store.statFile(libraryRoot, candidate)) === undefined) {
      return { intakeFileName: nfoFileName, relativePath: candidate };
    }
  }
  throw new Error(`There is no free name for ${nfoFileName} beside the video in the library folder.`);
}

// ---------------------------------------------------------------------------
// Parts
// ---------------------------------------------------------------------------

/**
 * Adds intake files to a filed video as its next parts. A one-part video named
 * `CODE.mp4` keeps that name; the new parts are `CODE-part2.mp4` and on.
 */
export async function addVideoPartsFromIntake(
  repo: VideoLibraryRepository,
  files: VideoLibraryFiles,
  input: AddVideoPartsInput,
): Promise<Video> {
  const parsed = addVideoPartsSchema.parse(input);
  const intakeRoot = requireIntakeRoot(files);
  const libraryRoot = requireLibraryRoot(files);
  const video = repo.getVideoById(parsed.videoId);
  if (!video) throw new Error("That video no longer exists.");
  if (video.files.length + parsed.intakeFileNames.length > VIDEO_MAX_PARTS) {
    throw new Error(`A video can have at most ${VIDEO_MAX_PARTS} parts.`);
  }

  const parts: IntakePartPrefill[] = [];
  for (const fileName of parsed.intakeFileNames) parts.push(await inspectIntakeFile(files, intakeRoot, fileName));
  const firstPart = video.files.length + 1;
  const paths = await chooseLibraryPaths(
    repo,
    files,
    libraryRoot,
    // Next to the video's first part, wherever that is — not recomputed from the code
    // or categories, which may have changed since filing.
    homeFolderOf(video),
    video.videoCode,
    parts.map((part, index) => ({ intakeFileName: part.fileName, partNumber: firstPart + index })),
    // One file added to a video with none is named `CODE.mp4`, not `CODE-part1.mp4`.
    video.files.length + parts.length > 1,
  );
  const moves = parts.map((part, index) => ({ intakeFileName: part.fileName, relativePath: paths[index] }));
  await moveIntoLibrary(files, intakeRoot, libraryRoot, moves);

  try {
    repo.addFiles(
      video.id,
      parts.map((part, index) => ({
        relativePath: paths[index],
        originalFileName: part.fileName,
        fileSizeBytes: part.byteSize,
        durationSeconds: part.durationSeconds,
      })),
    );
  } catch (error) {
    await moveBackToIntake(files, intakeRoot, libraryRoot, moves, error);
    throw error;
  }
  return repo.getVideoById(video.id)!;
}

/**
 * Removes one part of a video and DELETES its file (Min's call, 2026-12-05 — the screen
 * asks first, with the file named), and the bookmarks in it. The row goes first, then the file, so a failed delete
 * leaves an orphan file rather than an entry pointing at nothing. The ONLY part may go
 * too (Min, 2026-12-29: replacing a file is remove-then-add), leaving an entry with no
 * file until one is added; Save warns while it has none.
 *
 * `toIntake` (Min, 2026-12-29): the file goes BACK to the intake folder under its
 * original name (suffixed `-2`… if taken) instead of being deleted — for a part added
 * from intake by mistake. The file moves first, then the row goes; a failed row delete
 * moves it back, so nothing is lost either way.
 */
export async function removeVideoPart(
  repo: VideoLibraryRepository,
  files: VideoLibraryFiles,
  fileId: number,
  options: { toIntake?: boolean } = {},
): Promise<{ leftBehind: string[]; movedToIntake?: string }> {
  const part = repo.getFileById(fileId);
  if (!part) throw new Error("That part no longer exists.");
  const libraryRoot = requireLibraryRoot(files);
  if (options.toIntake) {
    const intakeRoot = requireIntakeRoot(files);
    let intakeName: string | undefined;
    for (let n = 1; n <= MAX_COLLISION_ATTEMPTS && intakeName === undefined; n += 1) {
      const candidate = withCollisionSuffix(part.originalFileName, n);
      if (!(await files.store.exists(intakeRoot, candidate))) intakeName = candidate;
    }
    if (intakeName === undefined) throw new Error(`There is no free name for ${part.originalFileName} in the intake folder.`);
    await files.store.moveFile(libraryRoot, part.relativePath, intakeRoot, intakeName);
    try {
      repo.deleteFile(fileId);
      repo.deleteBookmarksOfFile(fileId);
    } catch (error) {
      await files.store.moveFile(intakeRoot, intakeName, libraryRoot, part.relativePath);
      throw error;
    }
    return { leftBehind: [], movedToIntake: intakeName };
  }
  repo.deleteFile(fileId);
  // Its bookmarks (migration 0203) mark moments in a file that is going away.
  repo.deleteBookmarksOfFile(fileId);
  try {
    await files.store.deleteFile(libraryRoot, part.relativePath);
    return { leftBehind: [] };
  } catch {
    return { leftBehind: [part.relativePath] };
  }
}

/**
 * The parts of a video whose files are gone from the library folder (deleted or moved
 * outside the app). Checked before the editor's Art tab offers a frame from one. A file
 * whose stat fails counts as gone: it cannot be played either way.
 */
export async function findMissingVideoParts(
  repo: VideoLibraryRepository,
  files: VideoLibraryFiles,
  videoId: number,
): Promise<MissingVideoPart[]> {
  const video = repo.getVideoById(videoId);
  if (!video) throw new Error("That video no longer exists.");
  const libraryRoot = requireLibraryRoot(files);
  const missing: MissingVideoPart[] = [];
  for (const part of video.files) {
    let isThere = false;
    try {
      isThere = (await files.store.statFile(libraryRoot, part.relativePath)) !== undefined;
    } catch {
      isThere = false;
    }
    if (!isThere) missing.push({ fileId: part.id, partNumber: part.partNumber, relativePath: part.relativePath });
  }
  return missing;
}

/** Puts a video's parts in a new play order. `fileIds` must be every part, once each. */
export function reorderVideoParts(repo: VideoLibraryRepository, input: ReorderVideoPartsInput): Video {
  const parsed = reorderVideoPartsSchema.parse(input);
  const video = repo.getVideoById(parsed.videoId);
  if (!video) throw new Error("That video no longer exists.");
  const current = video.files.map((file) => file.id).sort((a, b) => a - b);
  const given = [...parsed.fileIds].sort((a, b) => a - b);
  if (current.length !== given.length || current.some((id, index) => id !== given[index])) {
    throw new Error("The parts changed while you were reordering them. Reload and try again.");
  }
  repo.setPartOrder(video.id, parsed.fileIds);
  return repo.getVideoById(video.id)!;
}

// ---------------------------------------------------------------------------
// Editing and deleting
// ---------------------------------------------------------------------------

/**
 * Saves a video's fields. When the FIRST category's folder changes (Min, 2026-12-14), the
 * video's files move to the new category folder — see `planCategoryMove`. A code change
 * never moves or renames anything.
 *
 * All or nothing: every destination is checked free before anything moves; a failed move
 * puts back the ones already moved; the row (fields and new paths, one transaction) is
 * written only after every move, and a failed write moves the files back.
 */
export async function updateVideo(
  repo: VideoLibraryRepository,
  files: VideoLibraryFiles,
  input: UpdateVideoInput,
): Promise<Video> {
  const parsed = updateVideoSchema.parse(input);
  const existing = repo.getVideoById(parsed.id);
  if (!existing) throw new Error("That video no longer exists.");
  assertCodeIsFree(repo, parsed.videoCode, parsed.id);
  // Mandatory on an edit too (Min, 2026-12-07): removing every category gives MISC back.
  const categories = withDefaultCategory(parsed.categories);
  const fields = {
    videoCode: parsed.videoCode,
    title: parsed.title,
    description: parsed.description,
    durationSeconds: parsed.durationSeconds,
    isVr: parsed.isVr,
    language: parsed.language,
    hasCaptions: parsed.hasCaptions,
    categories,
    tags: parsed.tags,
    actors: parsed.actors,
  };

  const plan = await planCategoryMove(repo, files, existing, categories);
  if (plan === undefined) return repo.updateVideo(parsed.id, fields);

  await moveWithinLibrary(files, plan.libraryRoot, plan.moves);
  let updated: Video;
  try {
    updated = repo.updateVideo(parsed.id, fields, plan.paths);
  } catch (error) {
    await moveBackWithinLibrary(files, plan.libraryRoot, plan.moves, error);
    throw error;
  }
  // Tidy what the move emptied (`MISC/ABP`, then `MISC`). `removeEmptyFolder` refuses a
  // folder with anything left in it, so another video's folder is never touched.
  for (const folder of plan.emptiedFolders) {
    await files.store.removeEmptyFolder(plan.libraryRoot, folder).catch(() => undefined);
  }
  return updated;
}

/** One file's move inside the library folder. */
interface LibraryMove {
  from: string;
  to: string;
}

interface CategoryMovePlan {
  libraryRoot: string;
  moves: LibraryMove[];
  paths: VideoPathUpdates;
  /** The folders the files leave, deepest first — removed afterwards if empty. */
  emptiedFolders: string[];
}

/**
 * What moves when a video's first category changes, or `undefined` when its category
 * folder stays the same. Everything under the old category folder (the first part's
 * first segment) moves to the new one with the rest of its path unchanged:
 * `MISC/ABP/ABP-073.mp4` -> `JAV/ABP/ABP-073.mp4`. That is every part, the thumbnail,
 * the screenshots and the `.nfo`. A picture or `.nfo` that is not on the share is left
 * out (its row keeps its path); a missing PART refuses the save, because the share being
 * unreachable looks the same. A destination already taken refuses the save too, before
 * anything has moved — a clash is never resolved by renaming.
 */
async function planCategoryMove(
  repo: VideoLibraryRepository,
  files: VideoLibraryFiles,
  video: Video,
  categories: readonly string[],
): Promise<CategoryMovePlan | undefined> {
  const firstPart = video.files[0]?.relativePath;
  if (firstPart === undefined) return undefined;
  const from = categoryFolderOfPath(firstPart);
  const to = categoryFolderFor(categories);
  // SMB ignores case: `jav` -> `JAV` is the same folder.
  if (from === "" || from.toLowerCase() === to.toLowerCase()) return undefined;

  const libraryRoot = requireLibraryRoot(files);
  const isOnShare = async (relativePath: string) => (await files.store.statFile(libraryRoot, relativePath)) !== undefined;
  const moves: LibraryMove[] = [];
  const paths: VideoPathUpdates = { files: [], screenshots: [] };

  for (const part of video.files) {
    const target = relocateToCategoryFolder(part.relativePath, from, to);
    if (target === undefined) continue;
    if (!(await isOnShare(part.relativePath))) {
      throw new Error(`${part.relativePath} is not in the library folder, so the video was not moved to ${to}. Nothing was saved.`);
    }
    moves.push({ from: part.relativePath, to: target });
    paths.files.push({ id: part.id, relativePath: target });
  }
  for (const shot of repo.listScreenshots(video.id)) {
    const target = relocateToCategoryFolder(shot.relativePath, from, to);
    if (target === undefined || !(await isOnShare(shot.relativePath))) continue;
    moves.push({ from: shot.relativePath, to: target });
    paths.screenshots.push({ id: shot.id, relativePath: target });
  }
  const thumbnailPath = repo.getThumbnailPath(video.id);
  if (thumbnailPath !== undefined) {
    const target = relocateToCategoryFolder(thumbnailPath, from, to);
    if (target !== undefined && (await isOnShare(thumbnailPath))) {
      moves.push({ from: thumbnailPath, to: target });
      paths.thumbnailPath = target;
    }
  }
  // The `.nfo` has no row: found by the names filing gives it.
  for (const nfoPath of nfoPathCandidates(firstPart)) {
    const target = relocateToCategoryFolder(nfoPath, from, to);
    if (target !== undefined && (await isOnShare(nfoPath))) moves.push({ from: nfoPath, to: target });
  }

  for (const move of moves) {
    if (repo.isRelativePathTaken(move.to) || (await files.store.exists(libraryRoot, move.to))) {
      throw new Error(`${move.to} is already in the library folder, so the video was not moved to ${to}. Nothing was saved.`);
    }
  }

  const emptiedFolders = [...new Set([...moves.map((move) => folderOfPath(move.from)), from])]
    .filter((folder) => folder !== "")
    .sort((a, b) => b.split("/").length - a.split("/").length);
  return { libraryRoot, moves, paths, emptiedFolders };
}

/**
 * Moves files inside the library folder, in order. If one fails, the ones already moved
 * go back before the error is raised, so a video never ends up split across two folders.
 */
async function moveWithinLibrary(files: VideoLibraryFiles, libraryRoot: string, moves: LibraryMove[]): Promise<void> {
  const done: LibraryMove[] = [];
  try {
    for (const move of moves) {
      await files.store.moveFile(libraryRoot, move.from, libraryRoot, move.to);
      done.push(move);
    }
  } catch (error) {
    await moveBackWithinLibrary(files, libraryRoot, done, error);
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`The video's files could not be moved, so nothing was saved. (${reason})`);
  }
}

/** Undoes `moveWithinLibrary`. A file that will not go back is named, not lost. */
async function moveBackWithinLibrary(
  files: VideoLibraryFiles,
  libraryRoot: string,
  moved: LibraryMove[],
  cause: unknown,
): Promise<void> {
  const stranded: string[] = [];
  for (const move of [...moved].reverse()) {
    try {
      await files.store.moveFile(libraryRoot, move.to, libraryRoot, move.from);
    } catch {
      stranded.push(`${move.to} (belongs at ${move.from})`);
    }
  }
  if (stranded.length > 0) {
    throw new Error(
      `The video could not be saved, and these files could not be moved back: ${stranded.join(", ")}. (${
        cause instanceof Error ? cause.message : String(cause)
      })`,
    );
  }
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
  // The thumbnail file rides with the screenshots: both are this video's pictures.
  const thumbnailPath = repo.getThumbnailPath(parsed.id);
  const screenshotPaths = [
    ...repo.listScreenshots(parsed.id).map((shot) => shot.relativePath),
    ...(thumbnailPath === undefined ? [] : [thumbnailPath]),
  ];
  repo.deleteVideo(parsed.id);
  // For good, so out of every album and off the favourites list too. Recycling (above)
  // keeps both, which is what lets a restore bring them back.
  repo.forgetVideoInCollections(parsed.id);
  const leftBehind = await removeVideoFiles(
    files,
    libraryRoot,
    parsed.id,
    existing.files.map((file) => file.relativePath),
    screenshotPaths,
  );
  return { outcome: "purged", leftBehind };
}

/**
 * Deletes a video's parts, its `.nfo` (when one was moved in beside it, 2026-12-07), each
 * part's same-name companions (`ABP-073.srt` beside `ABP-073.mp4`, 2026-12-15) and its
 * pictures (`screenshotPaths`: the screenshots and the thumbnail file), then its old
 * (now empty) `images/vid_<id>` folder. Every file is attempted; the ones
 * that fail are returned rather than stopping the rest.
 */
async function removeVideoFiles(
  files: VideoLibraryFiles,
  libraryRoot: string,
  videoId: number,
  partPaths: string[],
  screenshotPaths: string[],
): Promise<string[]> {
  const leftBehind: string[] = [];
  // The .nfo isn't recorded anywhere: it is wherever its name says, if it is there at all.
  const nfoPaths: string[] = [];
  if (partPaths.length > 0) {
    for (const candidate of nfoPathCandidates(partPaths[0])) {
      if ((await files.store.statFile(libraryRoot, candidate).catch(() => undefined)) !== undefined) {
        nfoPaths.push(candidate);
      }
    }
  }
  // Same-name companions (2026-12-15): each part's `<its name>.*` beside it, found by name
  // like the .nfo — video files never, so another video's file is never touched.
  const companionPaths: string[] = [];
  for (const partPath of partPaths) {
    const folder = folderOfPath(partPath);
    const partFileName = partPath.slice(partPath.lastIndexOf("/") + 1);
    const names = await files.store
      .listFileNames(folder === "" ? libraryRoot : joinVideoPath(libraryRoot, folder))
      .catch(() => [] as string[]);
    for (const name of findSameNameFiles(names, partFileName)) {
      companionPaths.push(folder === "" ? name : `${folder}/${name}`);
    }
  }
  const toDelete = [...partPaths, ...nfoPaths, ...companionPaths, ...screenshotPaths];
  const unique = toDelete.filter(
    (path, index) => toDelete.findIndex((other) => other.toLowerCase() === path.toLowerCase()) === index,
  );
  for (const relativePath of unique) {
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
    const thumbnailPath = repo.getRecycledThumbnailPath(recycledId);
    const screenshotPaths = [
      ...repo.listRecycledScreenshotPaths(recycledId),
      ...(thumbnailPath === undefined ? [] : [thumbnailPath]),
    ];
    repo.deleteRecycledVideo(recycledId);
    repo.forgetVideoInCollections(binned.videoId);
    purgedCount += 1;
    if (parsed.deleteFiles) {
      leftBehind.push(
        ...(await removeVideoFiles(files, libraryRoot, binned.videoId, binned.relativePaths, screenshotPaths)),
      );
    }
  }
  return { purgedCount, leftBehind };
}

// ---------------------------------------------------------------------------
// Thumbnail and screenshots
// ---------------------------------------------------------------------------

/** The most clash suffixes a thumbnail name tries (`<ID>-2.jpg` …) before giving up. */
const THUMBNAIL_NAME_ATTEMPTS = 99;

/**
 * The first free name for a NEW thumbnail file of `video`: `<stem>.jpg` beside its first
 * part, else `<stem>-2.jpg`, `-3`… A video's target folder is its own, so a clash should
 * not happen; this only guarantees nothing is ever overwritten if it does.
 */
async function freeThumbnailPath(files: VideoLibraryFiles, libraryRoot: string, video: Video): Promise<string> {
  const folder = homeFolderOf(video);
  const stem = screenshotStemFor(video.id, video.videoCode);
  for (let n = 1; n <= THUMBNAIL_NAME_ATTEMPTS; n += 1) {
    const candidate = thumbnailRelativePath(folder, stem, n);
    if (!(await files.store.exists(libraryRoot, candidate))) return candidate;
  }
  throw new Error(`Every thumbnail name for ${stem} is taken in ${folder || "the library folder"}.`);
}

/**
 * Shrinks a picture to 640px and saves it as the video's thumbnail file, `<ID>.jpg` beside
 * the video (Min, 2026-12-13) — or `<entry id>.jpg` with no ID. Replacing a thumbnail
 * overwrites its own file; a video whose thumbnail was still the old BLOB gets a file now,
 * and the BLOB is cleared.
 */
export async function setVideoThumbnail(
  repo: VideoLibraryRepository,
  files: VideoLibraryFiles,
  processor: VideoImageProcessor,
  input: VideoImageUploadInput,
): Promise<void> {
  const parsed = videoImageUploadSchema.parse(input);
  const libraryRoot = requireLibraryRoot(files);
  const video = repo.getVideoById(parsed.videoId);
  if (!video) throw new Error("That video no longer exists.");
  const decoded = decodeImageUpload(parsed.image, VIDEO_IMAGE_MAX_UPLOAD_BYTES);
  const shrunk = await processor.shrinkToJpeg(decoded, VIDEO_THUMBNAIL_MAX_EDGE);
  const relativePath = repo.getThumbnailPath(video.id) ?? (await freeThumbnailPath(files, libraryRoot, video));
  await files.store.writeFile(libraryRoot, relativePath, shrunk.data);
  repo.setThumbnailPath(video.id, relativePath);
}

/** Removes the thumbnail: the row's path (and any old BLOB) first, then its file. */
export async function clearVideoThumbnail(
  repo: VideoLibraryRepository,
  files: VideoLibraryFiles,
  videoId: number,
): Promise<void> {
  if (!repo.getVideoById(videoId)) throw new Error("That video no longer exists.");
  const relativePath = repo.getThumbnailPath(videoId);
  repo.setThumbnailPath(videoId, null);
  if (relativePath !== undefined) await files.store.deleteFile(requireLibraryRoot(files), relativePath);
}

/**
 * Only for the thumbnail route: the file's bytes, else the old BLOB, else `undefined`.
 * A thumbnail file that has gone missing on the share is simply no picture.
 */
export async function getVideoThumbnail(
  repo: VideoLibraryRepository,
  files: VideoLibraryFiles,
  videoId: number,
): Promise<{ data: Buffer; mimeType: string } | undefined> {
  const relativePath = repo.getThumbnailPath(videoId);
  if (relativePath !== undefined) {
    if (files.libraryRoot.trim() === "") return undefined;
    const data = await files.store.readFile(files.libraryRoot, relativePath);
    return data ? { data, mimeType: "image/jpeg" } : undefined;
  }
  return repo.getThumbnail(videoId);
}

/** What `relocateLegacyThumbnails` did, one line per video. */
export interface RelocateThumbnailsResult {
  moved: { videoId: number; to: string }[];
  failed: { videoId: number; reason: string }[];
}

/**
 * Writes every live video's old BLOB thumbnail out as its `<ID>.jpg` beside the video
 * (Min, 2026-12-13), storing the path and clearing the BLOB. One video at a time: a
 * failure is reported and the rest go on. With `dryRun` nothing is written; the result
 * says what would be. Binned videos keep their BLOB, which still shows after a restore.
 */
export async function relocateLegacyThumbnails(
  repo: VideoLibraryRepository,
  files: VideoLibraryFiles,
  input: RelocateScreenshotsInput = {},
): Promise<RelocateThumbnailsResult> {
  const parsed = relocateScreenshotsSchema.parse(input);
  const libraryRoot = requireLibraryRoot(files);
  const result: RelocateThumbnailsResult = { moved: [], failed: [] };
  const chosen = new Set<string>();

  for (const videoId of repo.listVideoIdsWithLegacyThumbnail()) {
    const fail = (reason: string) => result.failed.push({ videoId, reason });
    const video = repo.getVideoById(videoId);
    const image = repo.getThumbnail(videoId);
    if (!video || !image) continue;
    if (video.files.length === 0) {
      fail("It has no part to put the thumbnail beside.");
      continue;
    }
    if (repo.getThumbnailPath(videoId) !== undefined) {
      // A file already exists for it; the BLOB is a leftover.
      if (!parsed.dryRun) repo.setThumbnailPath(videoId, repo.getThumbnailPath(videoId)!);
      continue;
    }
    let target: string;
    try {
      target = await freeThumbnailPath(files, libraryRoot, video);
      if (chosen.has(target.toLowerCase())) throw new Error(`${target} is already chosen for another video.`);
    } catch (error) {
      fail(error instanceof Error ? error.message : String(error));
      continue;
    }
    chosen.add(target.toLowerCase());
    if (parsed.dryRun) {
      result.moved.push({ videoId, to: target });
      continue;
    }
    try {
      await files.store.writeFile(libraryRoot, target, image.data);
    } catch (error) {
      fail(error instanceof Error ? error.message : String(error));
      continue;
    }
    try {
      repo.setThumbnailPath(videoId, target);
    } catch (error) {
      // The BLOB is still there, so the written file is the one to undo.
      await files.store.deleteFile(libraryRoot, target).catch(() => undefined);
      fail(error instanceof Error ? error.message : String(error));
      continue;
    }
    result.moved.push({ videoId, to: target });
  }
  return result;
}

/**
 * Shrinks a picture to 1280px and files it as the video's next screenshot, in the
 * lowest free slot of three, beside the video's first part. Refused when all three are taken.
 */
export async function addVideoScreenshot(
  repo: VideoLibraryRepository,
  files: VideoLibraryFiles,
  processor: VideoImageProcessor,
  input: VideoImageUploadInput,
): Promise<VideoScreenshot> {
  const parsed = videoImageUploadSchema.parse(input);
  const libraryRoot = requireLibraryRoot(files);
  const video = repo.getVideoById(parsed.videoId);
  if (!video) throw new Error("That video no longer exists.");

  const existing = repo.listScreenshots(parsed.videoId);
  const slot = nextScreenshotSlot(
    existing.map((shot) => shot.sortOrder),
    VIDEO_MAX_SCREENSHOTS,
  );
  if (slot === undefined) {
    throw new Error(`A video can have at most ${VIDEO_MAX_SCREENSHOTS} screenshots. Remove one first.`);
  }

  const decoded = decodeImageUpload(parsed.image, VIDEO_IMAGE_MAX_UPLOAD_BYTES);
  const shrunk = await processor.shrinkToJpeg(decoded, VIDEO_SCREENSHOT_MAX_EDGE);
  // Beside the video, `<ID>-0N.jpg` (Min, 2026-12-12); a taken name takes the next number.
  const relativePath = await freeScreenshotPath(
    files,
    libraryRoot,
    video,
    slot,
    existing.map((shot) => shot.relativePath),
  );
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

/**
 * The first free name for a screenshot of `video`, beside its first part, trying
 * `<stem>-NN.jpg` from `startAt` upward (Min, 2026-12-12: a taken name quietly gets the
 * next number). Taken = on disk, or in `taken` — the paths of the video's other
 * screenshot rows (a row's file may be missing) and any chosen earlier in the same run.
 * Compared lower-cased: SMB ignores case.
 */
async function freeScreenshotPath(
  files: VideoLibraryFiles,
  libraryRoot: string,
  video: Video,
  startAt: number,
  taken: Iterable<string>,
): Promise<string> {
  const folder = homeFolderOf(video);
  const stem = screenshotStemFor(video.id, video.videoCode);
  const held = new Set([...taken].map((path) => path.toLowerCase()));
  for (let n = Math.max(1, startAt); n <= SCREENSHOT_NAME_MAX_NUMBER; n += 1) {
    const candidate = screenshotRelativePath(folder, stem, n);
    if (held.has(candidate.toLowerCase())) continue;
    if (!(await files.store.exists(libraryRoot, candidate))) return candidate;
  }
  throw new Error(`Every screenshot name for ${stem} up to -${SCREENSHOT_NAME_MAX_NUMBER} is taken in ${folder || "the library folder"}.`);
}

/** What `relocateLegacyScreenshots` did, one line per screenshot. */
export interface RelocateScreenshotsResult {
  moved: { videoId: number; from: string; to: string }[];
  failed: { videoId: number; path: string; reason: string }[];
}

/**
 * Moves every live video's screenshots out of the old `images/vid_<id>/` folders to their
 * place beside the video (Min, 2026-12-12), updating each stored path, then removes the
 * emptied old folders. One screenshot at a time: a failure is reported and the rest go on.
 * With `dryRun` nothing moves or changes; the result says what would.
 *
 * Binned videos are not touched: their screenshots keep the old paths, which still work
 * after a restore.
 */
export async function relocateLegacyScreenshots(
  repo: VideoLibraryRepository,
  files: VideoLibraryFiles,
  input: RelocateScreenshotsInput = {},
): Promise<RelocateScreenshotsResult> {
  const parsed = relocateScreenshotsSchema.parse(input);
  const libraryRoot = requireLibraryRoot(files);
  const result: RelocateScreenshotsResult = { moved: [], failed: [] };
  const legacy = repo.listAllScreenshots().filter((shot) => isLegacyScreenshotPath(shot.relativePath));
  const chosen = new Set<string>();
  const touchedVideos = new Set<number>();

  for (const shot of legacy) {
    const fail = (reason: string) => result.failed.push({ videoId: shot.videoId, path: shot.relativePath, reason });
    const video = repo.getVideoById(shot.videoId);
    if (!video || video.files.length === 0) {
      fail("Its video has no part to put it beside.");
      continue;
    }
    if ((await files.store.statFile(libraryRoot, shot.relativePath)) === undefined) {
      fail("The file is not there.");
      continue;
    }
    let target: string;
    try {
      const others = repo
        .listScreenshots(video.id)
        .filter((other) => other.id !== shot.id)
        .map((other) => other.relativePath);
      target = await freeScreenshotPath(files, libraryRoot, video, shot.sortOrder, [...others, ...chosen]);
    } catch (error) {
      fail(error instanceof Error ? error.message : String(error));
      continue;
    }
    chosen.add(target.toLowerCase());
    if (parsed.dryRun) {
      result.moved.push({ videoId: video.id, from: shot.relativePath, to: target });
      continue;
    }
    try {
      await files.store.moveFile(libraryRoot, shot.relativePath, libraryRoot, target);
    } catch (error) {
      fail(error instanceof Error ? error.message : String(error));
      continue;
    }
    try {
      repo.setScreenshotPath(shot.id, target);
    } catch (error) {
      // The row still points at the old path, so the file goes back there.
      await files.store.moveFile(libraryRoot, target, libraryRoot, shot.relativePath).catch(() => undefined);
      fail(error instanceof Error ? error.message : String(error));
      continue;
    }
    touchedVideos.add(video.id);
    result.moved.push({ videoId: video.id, from: shot.relativePath, to: target });
  }

  for (const videoId of touchedVideos) {
    await files.store.removeEmptyFolder(libraryRoot, screenshotFolderFor(videoId)).catch(() => undefined);
  }
  return result;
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

/**
 * Every actor named on a live video (migration 0205), A–Z, with how many videos list
 * them — the editor's autocomplete and the list's filter. A free list: an actor exists
 * while some video names them.
 */
export function listVideoActors(repo: VideoLibraryRepository): { name: string; videoCount: number }[] {
  return repo.listActorNames();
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

/**
 * Merges two or more tags into one (Min, 2026-12-10): every video carrying any of
 * `from` carries `to` instead — recycled videos and saved combos included — and the old
 * tags are deleted, all in one transaction. `to` may be new, an existing tag, or one of
 * `from` (which is then kept). Returns how many live videos were retagged.
 */
export function mergeTags(repo: VideoLibraryRepository, input: MergeVideoTagsInput): { target: string; videosRetagged: number } {
  const parsed = mergeVideoTagsSchema.parse(input);
  const tags = repo.listTags();
  for (const name of parsed.from) {
    if (!findTaxonomy(tags, name)) throw new Error(`No tag named "${name}".`);
  }
  const videosRetagged = repo.mergeTags(parsed.from, parsed.to);
  const target = findTaxonomy(repo.listTags(), parsed.to)?.name ?? parsed.to;
  return { target, videosRetagged };
}

/**
 * Renames one category or tag on every video (Min, 2026-12-23) — recycled videos,
 * combos and, for a tag, intake tag rules included — in one transaction. A new name
 * keeps the description and icon; onto an existing name the two merge (the existing one
 * keeps its own description and icon, taking the old one's only where blank). Changing
 * only the case re-spells. A renamed category's video files stay in the folder they were
 * filed in (Min's call): each file's path is stored, so they still play.
 */
export function renameTaxonomy(
  repo: VideoLibraryRepository,
  kind: "category" | "tag",
  input: RenameVideoTaxonomyInput,
): { target: string; videosChanged: number } {
  const parsed = renameVideoTaxonomySchema.parse(input);
  const list = kind === "category" ? repo.listCategories() : repo.listTags();
  const source = findTaxonomy(list, parsed.from);
  if (!source) throw new Error(`No ${kind} named "${parsed.from}".`);
  if (source.name === parsed.to) throw new Error(`That is already the ${kind}'s name.`);
  const videosChanged = repo.renameTaxonomy(kind, source.name, parsed.to);
  const after = kind === "category" ? repo.listCategories() : repo.listTags();
  return { target: findTaxonomy(after, parsed.to)?.name ?? parsed.to, videosChanged };
}

export function renameCategory(repo: VideoLibraryRepository, input: RenameVideoTaxonomyInput) {
  return renameTaxonomy(repo, "category", input);
}

export function renameTag(repo: VideoLibraryRepository, input: RenameVideoTaxonomyInput) {
  return renameTaxonomy(repo, "tag", input);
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
