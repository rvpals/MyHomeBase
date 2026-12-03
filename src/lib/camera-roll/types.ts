// Domain types for the Camera Roll Sorter (Tools → Camera Roll Sorter).
//
// The tool takes a folder of files copied off a camera or phone, sorts them into
// PHOTO / VIDEO / MISC sub-folders of a target folder, and renames the photos and
// videos after the moment they were taken. Nothing here knows about React or Next.

/** What a file is, decided by its extension alone. */
export type MediaKind = "photo" | "video" | "misc";

/**
 * Where a file's date comes from.
 *
 * - `exif`: a JPEG's EXIF capture time, falling back to `mtime` when it has none.
 * - `mp4`: an MP4/MOV header's `mvhd` creation time, falling back to `mtime`.
 * - `mtime`: the file's last-modified time, straight away (PNG, AVI, …).
 * - `skip`: sorted into its folder but never renamed. HEIC and RAW photos: there is
 *   no reader for their metadata here, and Min chose not to rename them from the file
 *   date alone (2026-12-02).
 */
export type DateSource = "exif" | "mp4" | "mtime" | "skip";

/** A wall-clock moment, as the camera (or the server's clock) states it. No zone. */
export interface WallClock {
  year: number;
  /** 1-12. */
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

/** One file found at the top level of the source folder. */
export interface SourceFile {
  /** The file's name, extension included. */
  name: string;
  /** Last-modified time of the ORIGINAL, read before anything copies it. */
  modifiedAt: Date;
}

/** What the run is asked to do. Parsed by `cameraRollRunSchema`. */
export interface CameraRollRunInput {
  /** Absolute folder holding the camera roll. Only its top level is read. */
  sourcePath: string;
  /** Absolute folder the PHOTO / VIDEO / MISC sub-folders are created in. */
  targetPath: string;
  /** Copy instead of move, so the source folder is left exactly as it was. */
  keepOriginals: boolean;
  /** e.g. `YYYYMMDD_HHMMSS`. See `name-format.ts`. */
  nameFormat: string;
  /**
   * Simulate only: read every file and log what WOULD happen, writing nothing — no
   * folder created, nothing copied, moved or renamed. Dates and gallery thumbnails are
   * read straight from the source files, which is read-only.
   */
  dryRun: boolean;
  /**
   * After renaming, compare every renamed photo and video with the original it was
   * copied from: size, then a SHA-256 of each. Needs `keepOriginals` (a move leaves no
   * original). Skipped on a dry run, which copies nothing. MISC is never renamed and is
   * not verified. Default false.
   */
  verifyAfter?: boolean;
}

/** The tally a finished run reports. */
export interface CameraRollSummary {
  /** A simulation: the counts are what a real run would have done. */
  dryRun: boolean;
  photos: number;
  videos: number;
  misc: number;
  /** Files given a new, dated name. */
  renamed: number;
  /** Files sorted but left with their name — HEIC/RAW, or a date that could not be read. */
  leftAsIs: number;
  /** Files that failed to copy/move or rename. Their error is in the log. */
  failed: number;
  /** Hidden and system files at the source (`.DS_Store`, `Thumbs.db`), not touched. */
  ignored: number;
  /** Renamed copies proven identical to their original. 0 when verification was off. */
  verified: number;
  /**
   * Renamed copies that differ from their original, or could not be read to compare.
   * Each one is an error line in the log. The copy is left where it is.
   */
  mismatched: number;
}

/** One renamed copy and the original it came from, for the verification pass. */
export interface VerifyPair {
  /** Absolute path of the original, in the camera roll folder. */
  originalPath: string;
  /** Absolute path of the renamed copy, in PHOTO or VIDEO. */
  copyPath: string;
}

export type LogLevel = "info" | "warn" | "error";

export interface LogLine {
  level: LogLevel;
  text: string;
}

/** What the sorter tells whoever is watching, as it goes. */
export interface CameraRollReporter {
  log(level: LogLevel, text: string): void;
  /** `done` of `total` steps (one per file moved, one per photo/video renamed). */
  progress(done: number, total: number): void;
  /** A small JPEG of a random photo, for the on-screen gallery. Never written to disk. */
  thumbnail(name: string, jpeg: Uint8Array): void;
}

export type RunStatus = "running" | "completed" | "failed";

/** One run as the screen polls it. */
export interface CameraRollRunSnapshot {
  id: number;
  status: RunStatus;
  done: number;
  total: number;
  /** Log lines from `logOffset` on — the poll asks only for what it has not seen. */
  logs: LogLine[];
  /** The index of `logs[0]` in the run's whole log. */
  logOffset: number;
  /** The newest thumbnails, oldest first, as `data:` URLs. */
  thumbnails: { name: string; dataUrl: string }[];
  summary?: CameraRollSummary;
  error?: string;
}

/** A saved folder, offered in both the source and the target pickers. Shared. */
export interface CameraRollFavorite {
  id: number;
  path: string;
  /** Who saved it. Attribution only — every Tools user can use and remove it. */
  createdBy?: number;
  createdAt: string;
}
