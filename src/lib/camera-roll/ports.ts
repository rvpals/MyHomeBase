import type { CameraRollFavorite, SourceFile } from "./types";

/**
 * Everything the sorter needs from the filesystem. Absolute paths throughout.
 *
 * Deliberately small: no delete, no overwrite. `transfer` refuses to replace an
 * existing file, and the sorter never asks to remove anything — a move is the only
 * way a source file goes away, and only when "Keep the original files intact" is off.
 */
export interface CameraRollFileStore {
  /** Whether the path exists and is a folder. */
  isFolder(folder: string): Promise<boolean>;
  /** The sub-folder names directly inside `folder`, sorted. Hidden ones are left out. */
  listFolders(folder: string): Promise<string[]>;
  /** The regular files directly inside `folder` — not sub-folders, not recursive. */
  listFiles(folder: string): Promise<SourceFile[]>;
  /** Every entry name in `folder` (files and folders), or `[]` when it doesn't exist. */
  listNames(folder: string): Promise<string[]>;
  /** Creates the folder (and parents) if it isn't there. */
  ensureFolder(folder: string): Promise<void>;
  /**
   * Copies or moves `from` to `to`, never overwriting `to`. A copy keeps the original's
   * last-modified time, so a video dated from its file time reads the same after
   * copying. A move across shares falls back to copy-then-delete.
   */
  transfer(from: string, to: string, mode: "copy" | "move"): Promise<void>;
  /** Renames within one folder, never overwriting. */
  rename(from: string, to: string): Promise<void>;
  /** The first `length` bytes of a file (fewer if it is shorter). */
  readHead(file: string, length: number): Promise<Uint8Array>;
  /** `length` bytes from `offset`. */
  readRange(file: string, offset: number, length: number): Promise<Uint8Array>;
  /** The whole file — for a gallery thumbnail only. */
  readAll(file: string): Promise<Uint8Array>;
  /** SHA-256 of the whole file, lower-case hex. Streamed: a big video is never held whole. */
  hashFile(file: string): Promise<string>;
  /** Size in bytes and last-modified time. */
  stat(file: string): Promise<{ size: number; modifiedAt: Date }>;
}

/** Makes a small JPEG. Satisfied by the journal's `SharpPhotoThumbnailRenderer`. */
export interface ThumbnailMaker {
  render(bytes: Uint8Array, options: { size: number }): Promise<Uint8Array>;
}

/** The household's saved folders. Shared — no method is scoped by user. */
export interface CameraRollFavoriteRepository {
  list(): CameraRollFavorite[];
  /** Saves a path, or returns the existing row when it is already saved. */
  add(path: string, createdBy?: number): CameraRollFavorite;
  /** Whether a row was removed. */
  remove(id: number): boolean;
}
