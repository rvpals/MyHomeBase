import type { DateSource, MediaKind } from "./types";

// Sorting a file into PHOTO / VIDEO / MISC, and choosing how its date is read.
//
// By extension only. Sniffing content would mean opening every file in the roll over
// SMB just to decide which folder it goes in, and a camera names its files honestly.
// Pure, and free of `node:*`, so the screen can import it for its own hints.

/** JPEGs carry EXIF that `readExifDateTime` can read. */
const EXIF_PHOTO = new Set(["jpg", "jpeg"]);

/** Photos with no EXIF reader here, dated from the file's last-modified time. */
const MTIME_PHOTO = new Set(["png", "gif", "bmp", "webp", "tif", "tiff"]);

/**
 * Photos that are sorted but never renamed: HEIC/HEIF and camera RAW. Their metadata
 * needs a reader this codebase doesn't have, and Min chose to leave them as they are
 * rather than rename them from a file date that is often the copy date.
 */
const SKIPPED_PHOTO = new Set([
  "heic", "heif", "dng", "cr2", "cr3", "nef", "nrw", "arw", "srf", "sr2",
  "raf", "orf", "rw2", "pef", "srw", "x3f", "raw", "3fr", "iiq", "rwl",
]);

/** ISO base-media containers: their `mvhd` box holds a creation time. */
const MP4_VIDEO = new Set(["mp4", "m4v", "mov", "3gp", "3g2", "qt"]);

/** Other video containers, dated from the file's last-modified time. */
const MTIME_VIDEO = new Set(["avi", "mkv", "mts", "m2ts", "ts", "wmv", "mpg", "mpeg", "webm", "flv"]);

/** Files a camera, an OS or a NAS leaves beside the real ones. Not touched at all. */
const SYSTEM_FILES = new Set(["thumbs.db", "desktop.ini", ".ds_store"]);

/** The extension, lower-cased, without the dot. `""` when there is none. */
export function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot <= 0 ? "" : name.slice(dot + 1).toLowerCase();
}

/** The name without its extension. `IMG_1.JPG` → `IMG_1`. */
export function stemOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot <= 0 ? name : name.slice(0, dot);
}

/**
 * Whether a file should be left alone entirely: dot-files (macOS `._IMG_1.JPG`
 * resource forks, `.DS_Store`) and Windows' `Thumbs.db` / `desktop.ini`.
 * Moving them into MISC would just scatter litter into the target.
 */
export function isIgnoredFile(name: string): boolean {
  return name.startsWith(".") || SYSTEM_FILES.has(name.toLowerCase());
}

export function classifyFile(name: string): MediaKind {
  const ext = extensionOf(name);
  if (EXIF_PHOTO.has(ext) || MTIME_PHOTO.has(ext) || SKIPPED_PHOTO.has(ext)) return "photo";
  if (MP4_VIDEO.has(ext) || MTIME_VIDEO.has(ext)) return "video";
  return "misc";
}

/** How the file's date is read. `misc` files are never renamed, so they have none. */
export function dateSourceOf(name: string): DateSource {
  const ext = extensionOf(name);
  if (EXIF_PHOTO.has(ext)) return "exif";
  if (MP4_VIDEO.has(ext)) return "mp4";
  if (MTIME_PHOTO.has(ext) || MTIME_VIDEO.has(ext)) return "mtime";
  return "skip";
}

/** Whether `sharp` can make a gallery thumbnail of it. Not HEIC: the NAS build can't. */
export function canThumbnail(name: string): boolean {
  const ext = extensionOf(name);
  return EXIF_PHOTO.has(ext) || ext === "png" || ext === "webp";
}

/** The sub-folder of the target a kind is sorted into. */
export const KIND_FOLDERS: Record<MediaKind, string> = {
  photo: "PHOTO",
  video: "VIDEO",
  misc: "MISC",
};
