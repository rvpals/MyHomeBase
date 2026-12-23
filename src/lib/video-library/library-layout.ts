// Where a filed video lands inside the library folder, and where its screenshots go.
// Pure: every rule here is decided from strings, so it is tested without a disk.
//
// The layout (decided with Min, 2026-12-04; parts 2026-12-05; category folder 2026-12-07):
//
//   <library>/Drama/3DVR/3DVR-344.mp4        the FIRST category, then the code's prefix,
//                                            named after the code
//   <library>/Drama/3DVR/3DVR-344-part2.mp4  one part of a several-part video
//   <library>/Drama/MISC/holiday.mp4         no code, or no clear prefix: MISC, original name
//   <library>/MISC/3DVR/3DVR-344.mp4         no category chosen: the MISC category
//   <library>/Drama/3DVR/3DVR-344.jpg        the thumbnail, beside the video (2026-12-13)
//   <library>/Drama/3DVR/3DVR-344-01.jpg     a screenshot, beside the video (2026-12-12):
//                                            the Video ID (or the entry's id) + -01..-03
//
// Screenshots used to go in <library>/images/vid_17/screenshot-1.jpg; the
// `relocate-screenshots` CLI command moves those.
//
// A video always has a category — filing or saving one with none gives it MISC
// (DEFAULT_VIDEO_CATEGORY) — so every filed path starts with a category folder. With
// several categories, the first one (chip order) decides the folder.
//
// Grouped by prefix under the category because commercial codes already group that way
// and a folder of thousands of files is slow to browse in File Station. Editing the code
// does not move or rename anything. Changing the FIRST category does (Min, 2026-12-14):
// every file in the video's folder — parts, thumbnail, screenshots, `.nfo` — moves to the
// new category folder under the same prefix folder and the same names
// (`relocateToCategoryFolder`). Both folders are on the library share, so each move is a
// rename. Parts added later join the folder the video's first part is in.
//
// A filed name keeps the intake file's own extension (V19): .mp4, .m4v, .mov, .mkv, .webm.

import { videoExtensionOf } from "@/lib/video/formats";
import { fitVideoTitle } from "./schema";

/** Where a video with no code, or no clear prefix, is filed. */
export const MISC_FOLDER = "MISC";

/** Where screenshots live, under the library folder. Reserved: no prefix may claim it. */
export const IMAGES_FOLDER = "images";

/**
 * The category a video gets when none was chosen (Min, 2026-12-07). Filing and saving
 * both apply it, so every video has a category and every filed path a category folder.
 */
export const DEFAULT_VIDEO_CATEGORY = "MISC";

/**
 * The category the New Video form starts with (Min, 2026-12-14). Only a starting value on
 * the form: a save with no category still gets MISC (`DEFAULT_VIDEO_CATEGORY`), and short
 * videos keep their own.
 */
export const DEFAULT_NEW_VIDEO_CATEGORY = "JAV";

/**
 * The categories a video is saved with: the ones given, or `[MISC]` when there are none.
 * Pure, so the browser form, the CLI and a test all get the same answer.
 */
export function withDefaultCategory(categories: readonly string[]): string[] {
  return categories.length > 0 ? [...categories] : [DEFAULT_VIDEO_CATEGORY];
}

/**
 * A category name as a folder name on the share.
 *
 * The characters Windows/SMB refuses in a name (`\ / : * ? " < > |` and control
 * characters) become `_`; trailing dots and spaces, which SMB silently strips, are
 * trimmed. A name that ends up empty, or that is the screenshots folder (`images`, any
 * case — on SMB `IMAGES/` and `images/` are one folder), becomes `<name>_` / `MISC` so a
 * video can never land among the screenshots.
 */
export function categoryFolderName(category: string): string {
  const cleaned = category
    // Control characters too: SMB refuses them in a name.
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_")
    .trim()
    .replace(/[. ]+$/, "");
  if (cleaned === "") return DEFAULT_VIDEO_CATEGORY;
  if (cleaned.toLowerCase() === IMAGES_FOLDER) return `${cleaned}_`;
  return cleaned;
}

/** The category folder a video files into: its first category, or MISC. */
export function categoryFolderFor(categories: readonly string[]): string {
  return categoryFolderName(withDefaultCategory(categories)[0]);
}

/**
 * The code's prefix, upper-cased — or `undefined` when it has no clear one.
 *
 * A clear prefix is the text before the first `-`: 2–10 characters, letters and digits
 * only, at least one letter. So `3DVR-344` -> `3DVR`, but `ABC123` (no dash),
 * `1234-56` (no letter) and `-12` (nothing before the dash) have none.
 */
export function videoCodePrefix(videoCode: string): string | undefined {
  const dash = videoCode.indexOf("-");
  if (dash <= 0) return undefined;
  const prefix = videoCode.slice(0, dash);
  if (!/^[A-Za-z0-9]{2,10}$/.test(prefix) || !/[A-Za-z]/.test(prefix)) return undefined;
  return prefix.toUpperCase();
}

/**
 * The prefix sub-folder, under the category folder: the code's prefix, or `MISC`.
 *
 * A prefix of `IMAGES` also goes to `MISC`. Before the category folder (2026-12-07) this
 * kept videos out of the top-level screenshots folder; it is kept so an `images` folder
 * never appears anywhere in the video tree, which would read as screenshots in File Station.
 */
export function libraryFolderFor(videoCode: string): string {
  const prefix = videoCodePrefix(videoCode);
  if (prefix === undefined || prefix.toLowerCase() === IMAGES_FOLDER) return MISC_FOLDER;
  return prefix;
}

/**
 * The file's name in the library: `<CODE>.mp4`, or the intake name when there is no
 * code. The intake name is already a valid file name on this share — it is sitting there.
 * The extension is the intake file's own, lower-cased (V19): `ABP-073.mkv` stays a
 * Matroska file, because renaming a container never converts it.
 */
export function libraryFileNameFor(videoCode: string, intakeFileName: string): string {
  return videoCode === "" ? intakeFileName : `${videoCode.toUpperCase()}${videoExtensionOf(intakeFileName)}`;
}

/**
 * Where a video's `.nfo` goes (2026-12-07): beside its first part, named like it, the name
 * media players look for. `Drama/ABP/ABP-073.mp4` -> `Drama/ABP/ABP-073.nfo`; for a
 * several-part video the `-part1` comes off, so `ABP-073-part1.mp4` -> `ABP-073.nfo`, one
 * file describing the whole video.
 */
export function nfoPathFor(firstPartPath: string, isMultiPart: boolean): string {
  const slash = firstPartPath.lastIndexOf("/");
  const dot = firstPartPath.lastIndexOf(".");
  const stem = dot > slash ? firstPartPath.slice(0, dot) : firstPartPath;
  return `${isMultiPart ? stem.replace(/-part1$/i, "") : stem}.nfo`;
}

/**
 * Where a same-name companion of a part goes (2026-12-15): beside the part, named like it
 * with its own extension, lower-cased as a video's is. `Drama/ABP/ABP-073.mp4` with
 * `A123.SRT` -> `Drama/ABP/ABP-073.srt`.
 */
export function sameNamePathFor(partPath: string, companionFileName: string): string {
  const slash = partPath.lastIndexOf("/");
  const dot = partPath.lastIndexOf(".");
  const stem = dot > slash ? partPath.slice(0, dot) : partPath;
  const extDot = companionFileName.lastIndexOf(".");
  return `${stem}${extDot > 0 ? companionFileName.slice(extDot).toLowerCase() : ""}`;
}

/**
 * Every place a video's `.nfo` may be, for a permanent delete: named as `nfoPathFor`
 * would have named it, with the video as filed and as it is now (a part removed since
 * can make one video of several). Missing ones are simply not there.
 */
export function nfoPathCandidates(firstPartPath: string): string[] {
  return [...new Set([nfoPathFor(firstPartPath, false), nfoPathFor(firstPartPath, true)])];
}

/** `3DVR/3DVR-344.mp4` with n = 2 -> `3DVR/3DVR-344-2.mp4`. n = 1 is unchanged. */
export function withCollisionSuffix(relativePath: string, n: number): string {
  if (n <= 1) return relativePath;
  const dot = relativePath.lastIndexOf(".");
  const slash = relativePath.lastIndexOf("/");
  if (dot <= slash) return `${relativePath}-${n}`;
  return `${relativePath.slice(0, dot)}-${n}${relativePath.slice(dot)}`;
}

/**
 * The folder a NEW video's files go into: `<category>/<prefix>`. `categories` are the
 * video's, in chip order; an empty list files under MISC.
 */
export function videoFolderFor(categories: readonly string[], videoCode: string): string {
  return `${categoryFolderFor(categories)}/${libraryFolderFor(videoCode)}`;
}

/**
 * The folder a filed video's files are in — that of its FIRST part. Where parts added
 * later go, so one video's parts never split across folders even after its code changes
 * (a category change moves every part, so the first part's folder is still the right one). A path with no folder (never written by this layout) gives `""`.
 */
export function folderOfPath(relativePath: string): string {
  const slash = relativePath.lastIndexOf("/");
  return slash < 0 ? "" : relativePath.slice(0, slash);
}

/** The category folder a filed path is in: its first segment, or `""` with no folder. */
export function categoryFolderOfPath(relativePath: string): string {
  const slash = relativePath.indexOf("/");
  return slash < 0 ? "" : relativePath.slice(0, slash);
}

/**
 * The same file under another category folder (2026-12-14): only the first segment
 * changes. `MISC/ABP/ABP-073.mp4` from `MISC` to `JAV` -> `JAV/ABP/ABP-073.mp4`.
 * `undefined` when the path is not under `fromFolder` (compared ignoring case, as SMB
 * does) — an old `images/vid_17/…` screenshot, say — which then stays where it is.
 */
export function relocateToCategoryFolder(
  relativePath: string,
  fromFolder: string,
  toFolder: string,
): string | undefined {
  if (fromFolder === "" || categoryFolderOfPath(relativePath).toLowerCase() !== fromFolder.toLowerCase()) {
    return undefined;
  }
  return `${toFolder}${relativePath.slice(fromFolder.length)}`;
}

/** The first-choice path for a one-part video, before any collision suffix. */
export function libraryPathFor(folder: string, videoCode: string, intakeFileName: string): string {
  const name = libraryFileNameFor(videoCode, intakeFileName);
  return folder === "" ? name : `${folder}/${name}`;
}

/**
 * The first-choice path for one part (migration 0195), before any collision suffix.
 * `folder` is `videoFolderFor(...)` for a new video, or `folderOfPath(part 1)` for parts
 * added to a filed one.
 *
 * A one-part video keeps `<folder>/CODE.mp4`. A part of a several-part video is
 * `<folder>/CODE-part2.mp4` — `-part`, not a bare `-2`, so a part can never be mistaken
 * for the `-2` a name clash gets. With no code, each part keeps its own intake name,
 * which already tells the parts apart.
 */
export function libraryPartPathFor(
  folder: string,
  videoCode: string,
  intakeFileName: string,
  partNumber: number,
  isMultiPart: boolean,
): string {
  if (!isMultiPart || videoCode === "") return libraryPathFor(folder, videoCode, intakeFileName);
  const name = `${videoCode.toUpperCase()}-part${partNumber}${videoExtensionOf(intakeFileName)}`;
  return folder === "" ? name : `${folder}/${name}`;
}

/**
 * Intake files that look like parts of the same release as `fileName` — the same
 * guessed video code (`3DVR-344A.mp4`, `3DVR-344_2.mp4`, `3dvr-344 part3.mp4`). What the
 * Intake screen's "select the other parts" offers. Empty when the name carries no code.
 */
export function siblingPartNames(fileName: string, intakeFileNames: readonly string[]): string[] {
  const code = guessVideoCodeFromFileName(fileName);
  if (code === "") return [];
  return intakeFileNames.filter((name) => name !== fileName && guessVideoCodeFromFileName(name) === code);
}

/**
 * The OLD folder for one video's screenshots (before 2026-12-12). Nothing is written here
 * any more; it is still emptied and removed when the video is purged, and
 * `relocateLegacyScreenshots` moves what is left in it.
 */
export function screenshotFolderFor(videoId: number): string {
  return `${IMAGES_FOLDER}/vid_${videoId}`;
}

/** Whether a stored screenshot path is in the old `images/vid_<id>/` place. */
export function isLegacyScreenshotPath(relativePath: string): boolean {
  return relativePath.toLowerCase().startsWith(`${IMAGES_FOLDER}/`);
}

/**
 * What a video's screenshot names start with (Min, 2026-12-12): its Video ID, or — for a
 * video with none, like a short video — its internal id. `ABP-073` -> `ABP-073`; no ID,
 * entry #17 -> `17`.
 */
export function screenshotStemFor(videoId: number, videoCode: string): string {
  return videoCode === "" ? String(videoId) : videoCode.toUpperCase();
}

/**
 * Where a video's thumbnail file is written (Min, 2026-12-13): beside the video's first
 * part as `<stem>.jpg`, with the screenshots. `n` > 1 is a clash suffix, `<stem>-2.jpg`,
 * never two digits, so it can't be read as a screenshot (`-02`).
 * `Drama/ABP` + `ABP-073` -> `Drama/ABP/ABP-073.jpg`.
 */
export function thumbnailRelativePath(folder: string, stem: string, n = 1): string {
  const name = n <= 1 ? `${stem}.jpg` : `${stem}-${n}.jpg`;
  return folder === "" ? name : `${folder}/${name}`;
}

/** The most numbers a screenshot name tries before giving up. */
export const SCREENSHOT_NAME_MAX_NUMBER = 99;

/**
 * Where screenshot number `n` of a video is written (Min, 2026-12-12): beside the video's
 * first part, named `<stem>-01.jpg`, `-02`, `-03`. `folder` is `folderOfPath(part 1)`.
 * `Drama/ABP` + `ABP-073` + 2 -> `Drama/ABP/ABP-073-02.jpg`.
 */
export function screenshotRelativePath(folder: string, stem: string, n: number): string {
  const name = `${stem}-${String(n).padStart(2, "0")}.jpg`;
  return folder === "" ? name : `${folder}/${name}`;
}

/** The lowest free screenshot slot, or `undefined` when all of `1..max` are taken. */
export function nextScreenshotSlot(takenSlots: readonly number[], max: number): number | undefined {
  for (let slot = 1; slot <= max; slot += 1) {
    if (!takenSlots.includes(slot)) return slot;
  }
  return undefined;
}

/**
 * The video code a file name most likely carries, upper-cased, or `""`.
 *
 * Commercial files are usually named after the code with noise around it —
 * `[HD] 3dvr-344 (8K).mp4`, `SIVR00123.mp4` — so this looks for letters-then-digits
 * with an optional dash anywhere in the name and puts the dash back. A wrong guess
 * costs a reader one edit; it is a suggestion on the form, never applied silently.
 */
export function guessVideoCodeFromFileName(fileName: string): string {
  const stem = fileName.replace(/\.[^.]+$/, "");
  const match = /(?:^|[^A-Za-z0-9])([0-9]?[A-Za-z]{2,8})[-_ ]?(\d{2,6})(?![0-9])/.exec(stem);
  if (!match) return "";
  const [, letters, digits] = match;
  // A resolution or a frame rate is not a code ("8K", "60FPS"), and neither is a
  // camera's own file counter ("IMG_1360", "GOPR0042", "PXL_2026…").
  if (/^(?:\d?k|fps|hd|uhd|vr|x|img|vid|mvi|dsc|dscn|pxl|gopr|gh|gx|mov|clip)$/i.test(letters)) return "";
  return `${letters.toUpperCase()}-${digits}`;
}

/** A readable title from a file name: the stem, with separators turned into spaces, cut to the title limit. */
export function guessTitleFromFileName(fileName: string): string {
  return fitVideoTitle(
    fileName
      .replace(/\.[^.]+$/, "")
      .replace(/[_]+/g, " ")
      .replace(/\s+/g, " "),
  );
}

/**
 * A description from a file name: the text in its first `( … )`, trimmed, or `""`.
 * `EBODY-0495 (hotel room).mp4` -> `hotel room`. Only round brackets: square ones in
 * these names are usually quality tags (`[HD]`, `[8K]`). The library file is renamed to
 * the code when filed, so without this the bracketed words would survive only as the
 * part's original file name. A suggestion on the form, like the code and the title.
 */
export function guessDescriptionFromFileName(fileName: string): string {
  const stem = fileName.replace(/\.[^.]+$/, "");
  const match = /\(([^()]*)\)/.exec(stem);
  return match ? match[1].replace(/\s+/g, " ").trim() : "";
}

/** Whether a file name says it is VR: the usual 180/360 and stereo-layout markers. */
export function fileNameLooksVr(fileName: string): boolean {
  const lower = fileName.toLowerCase();
  return (
    /(^|[^0-9])(180|360)([^0-9]|$)/.test(lower) ||
    /(^|[^a-z])(vr|sbs|lr|tb|3dh|ou)([^a-z]|$)/.test(lower) ||
    /^\d?[a-z]*vr/.test(lower)
  );
}
