// File Center's shapes. Pure types — safe for client components to import.
//
// Every path in these types is RELATIVE to the configured root, with forward slashes,
// and `""` is the root itself. The browser never sees or sends an absolute path; the
// server turns a relative one into a real one inside the root (`paths.ts`).

/** What a row is, decided from its extension. Drives the icon, the type filter and zip. */
export type EntryKind = "folder" | "video" | "image" | "audio" | "document" | "archive" | "other";

export const ENTRY_KINDS: readonly EntryKind[] = [
  "folder",
  "video",
  "image",
  "audio",
  "document",
  "archive",
  "other",
];

/** One file or folder, as the screen lists it. */
export interface FileCenterEntry {
  name: string;
  /** Relative to the root, e.g. `Movies/Heat.mkv`. */
  path: string;
  isFolder: boolean;
  kind: EntryKind;
  /** Bytes; `null` for a folder (a folder's size is a walk, not a stat). */
  size: number | null;
  /** ISO-8601, or `null` when the entry could not be read (a broken link). */
  modifiedAt: string | null;
  /** NAS housekeeping (`@eaDir`, `#recycle`) or a dot-file: hidden unless asked for. */
  hidden: boolean;
}

/** One folder's contents. */
export interface FolderListing {
  /** The folder shown, relative to the root (`""` = the root). */
  path: string;
  /** Its parent, or `null` at the root — the screen cannot walk out of it. */
  parent: string | null;
  /** The root folder's own name, for the breadcrumb's first step. */
  rootName: string;
  entries: FileCenterEntry[];
}

/** What "Include subfolders" found. */
export interface SearchResult {
  /** The folder the search started from. */
  path: string;
  entries: FileCenterEntry[];
  /** True when a cap stopped the search early; the screen says so. */
  truncated: boolean;
}

/** What to do when a file with the same name is already at the destination. */
export type ConflictPolicy = "rename" | "skip" | "overwrite";

export type ZipCompression = "auto" | "store";

/** A request to change files. Validated by `fileCenterJobSchema`. */
export type FileCenterJobInput =
  | { kind: "copy" | "move"; sources: string[]; destination: string; conflict: ConflictPolicy }
  | { kind: "delete"; sources: string[]; permanent: boolean }
  | { kind: "zip"; sources: string[]; destination: string; archiveName: string; compression: ZipCompression };

export type JobKind = FileCenterJobInput["kind"];
export type JobStatus = "running" | "completed" | "failed" | "cancelled";

/** One item a job could not handle. The job carries on past it. */
export interface JobFailure {
  path: string;
  message: string;
}

/** A job as the screen sees it. Plain data, so it crosses the server-action boundary. */
export interface JobSnapshot {
  id: number;
  kind: JobKind;
  /** "Copy 3 items to /Movies". */
  label: string;
  status: JobStatus;
  /** Files handled so far, and in all. `totalItems` is 0 until the job has counted. */
  doneItems: number;
  totalItems: number;
  doneBytes: number;
  totalBytes: number;
  /** The file being worked on, relative to the root. */
  current?: string;
  /** Up to the first 200 failures; `failureCount` is the true number. */
  failures: JobFailure[];
  failureCount: number;
  /** Why the whole job stopped, when it failed outright. */
  error?: string;
  /** What the job made — a zip's path — when there is one. */
  resultPath?: string;
  startedAt: string;
  finishedAt?: string;
}

/** What a running job reports through. The adapter decides where it goes. */
export interface JobReporter {
  /** Aborted when the reader presses Cancel. Checked between files and chunks. */
  readonly signal: AbortSignal;
  /** The job has counted its work. */
  started(totalItems: number, totalBytes: number): void;
  /** Now working on this file. */
  working(path: string): void;
  /** Bytes copied, zipped or skipped. */
  bytes(count: number): void;
  /** Files finished (copied, skipped or failed). */
  itemsDone(count: number): void;
  failure(path: string, message: string): void;
}

/**
 * A saved folder (migration 0210). Shared by the household: everyone granted Tools sees
 * the same list and can remove from it.
 */
export interface FileCenterFavorite {
  id: number;
  /** Relative to the root, like every other path here; `""` is the root itself. */
  path: string;
  /** What the folder is for, in the saver's words. `""` when none was given. */
  description: string;
  /** Who saved it. Attribution only — nothing filters on it. */
  createdBy?: number;
  createdAt: string;
}
