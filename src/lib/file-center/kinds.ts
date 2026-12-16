import type { EntryKind } from "./types";

// What a file is, from its name alone. Pure — the screen imports it for the type
// filter, the server for listings, zip and downloads.
//
// By extension only, never by reading the file: a listing of 20,000 photos over SMB
// cannot afford to open each one, and the extension is what the reader sees too.

const EXTENSIONS: Record<Exclude<EntryKind, "folder" | "other">, readonly string[]> = {
  video: ["mp4", "mkv", "avi", "mov", "wmv", "m4v", "webm", "mpg", "mpeg", "ts", "m2ts", "mts", "flv", "3gp", "vob"],
  image: [
    "jpg", "jpeg", "png", "gif", "bmp", "webp", "heic", "heif", "tif", "tiff", "svg",
    "raw", "dng", "cr2", "cr3", "nef", "arw", "orf", "rw2", "raf",
  ],
  audio: ["mp3", "flac", "m4a", "aac", "wav", "ogg", "opus", "wma", "aiff", "aif", "ape", "alac"],
  document: [
    "pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "odt", "ods", "odp", "rtf", "txt",
    "md", "csv", "json", "xml", "html", "htm", "log", "epub",
  ],
  archive: ["zip", "7z", "rar", "tar", "gz", "tgz", "bz2", "xz", "zst", "iso", "dmg"],
};

const KIND_BY_EXTENSION = new Map<string, EntryKind>(
  Object.entries(EXTENSIONS).flatMap(([kind, extensions]) =>
    extensions.map((extension) => [extension, kind as EntryKind] as const),
  ),
);

/**
 * Formats that are already compressed, so deflating them in a zip costs NAS CPU and
 * saves next to nothing. Office files and EPUBs are zips inside.
 */
const ALREADY_COMPRESSED = new Set<string>([
  ...EXTENSIONS.video,
  ...EXTENSIONS.archive,
  "jpg", "jpeg", "png", "gif", "webp", "heic", "heif", "dng", "cr2", "cr3", "nef", "arw", "orf", "rw2", "raf",
  "mp3", "flac", "m4a", "aac", "ogg", "opus", "wma", "ape",
  "docx", "xlsx", "pptx", "odt", "ods", "odp", "epub",
]);

/**
 * NAS housekeeping, Windows and macOS litter. Hidden by default; "Show hidden" brings
 * them back. Lower case, compared case-insensitively.
 */
const HOUSEKEEPING_NAMES = new Set([
  "@eadir",
  "#recycle",
  "@recycle",
  "#snapshot",
  "@tmp",
  "$recycle.bin",
  "system volume information",
  "thumbs.db",
  "desktop.ini",
]);

/** The extension, lower case and without the dot; `""` for none (or a bare dot-file). */
export function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot <= 0 ? "" : name.slice(dot + 1).toLowerCase();
}

export function kindOf(name: string, isFolder: boolean): EntryKind {
  if (isFolder) return "folder";
  return KIND_BY_EXTENSION.get(extensionOf(name)) ?? "other";
}

export function isAlreadyCompressed(name: string): boolean {
  return ALREADY_COMPRESSED.has(extensionOf(name));
}

export function isHiddenName(name: string): boolean {
  return name.startsWith(".") || HOUSEKEEPING_NAMES.has(name.toLowerCase());
}

/**
 * MIME types for the ones a browser can show inline. Anything else downloads.
 *
 * Deliberately short, and deliberately WITHOUT html and svg: a file opened inline is
 * served from this app's own origin, so an HTML or SVG file someone left on the NAS
 * would run its scripts with the reader's session. Those download instead.
 */
const INLINE_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  gif: "image/gif",
  webp: "image/webp",
  bmp: "image/bmp",
  pdf: "application/pdf",
  txt: "text/plain; charset=utf-8",
  log: "text/plain; charset=utf-8",
  md: "text/plain; charset=utf-8",
  csv: "text/plain; charset=utf-8",
  json: "text/plain; charset=utf-8",
  mp4: "video/mp4",
  m4v: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  wav: "audio/wav",
  ogg: "audio/ogg",
  flac: "audio/flac",
};

/** The type to serve a file with inline, or `undefined` when it must download. */
export function inlineContentType(name: string): string | undefined {
  return INLINE_TYPES[extensionOf(name)];
}
