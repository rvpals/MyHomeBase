import type { Readable, Writable } from "node:stream";
import type { FileCenterFavorite } from "./types";

// Everything File Center needs from the filesystem. Absolute paths throughout — every
// path has already been confined to the root by `paths.ts` before it gets here.
//
// Unlike the Camera Roll Sorter's store, this one CAN overwrite and delete: that is the
// tool's job. The safety lives in the use-cases (confinement, `.part` files, copy before
// delete), not in a store too small to do harm.

/** One name in a folder, from `readdir` — no `stat` yet. */
export interface FolderItem {
  name: string;
  isFolder: boolean;
  isFile: boolean;
  /** A link is never followed when walking, so a link can't lead a copy out of the root. */
  isSymbolicLink: boolean;
}

export interface FileFacts {
  isFolder: boolean;
  size: number;
  modifiedAt: Date;
}

export interface CopyOptions {
  signal?: AbortSignal;
  onBytes?: (bytes: number) => void;
}

export interface FileCenterFileStore {
  /** The names in a folder, unsorted. Throws when it can't be opened. */
  readFolder(folder: string): Promise<FolderItem[]>;
  /** Size, time and kind, following links. Throws `ENOENT` when it isn't there. */
  stat(target: string): Promise<FileFacts>;
  /** Whether anything (a file, a folder, even a broken link) has this name. */
  exists(target: string): Promise<boolean>;
  /** The path with every link resolved. Throws `ENOENT` when it isn't there. */
  realPath(target: string): Promise<string>;
  /** Creates the folder and any missing parents. */
  makeFolder(folder: string): Promise<void>;
  /** Renames, replacing a FILE at `to`. Throws `EXDEV` across volumes. */
  rename(from: string, to: string): Promise<void>;
  /**
   * Streams one file to `to` (created or truncated) and gives it `from`'s modified
   * time. Never a folder.
   */
  copyFile(from: string, to: string, options: CopyOptions): Promise<void>;
  /** Removes a file, or a folder and everything in it. */
  remove(target: string): Promise<void>;
  /** Removes a folder only if it is empty. Resolves `false` when it isn't. */
  removeEmptyFolder(folder: string): Promise<boolean>;
  openRead(file: string): Readable;
  /** Creates or truncates. */
  openWrite(file: string): Writable;
}

/** The household's favorite folders (`tol_file_center_favorites`). */
export interface FileCenterFavoriteRepository {
  /** Every favorite, by path A–Z. */
  list(): FileCenterFavorite[];
  /**
   * Saves a folder. One already saved keeps its row; its description is replaced only
   * when `description` is given, so re-saving with a blank box never wipes one.
   */
  save(path: string, description: string | undefined, createdBy?: number): FileCenterFavorite;
  /** `false` when no favorite has that id. */
  remove(id: number): boolean;
}
