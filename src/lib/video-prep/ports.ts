// What Video Library Preparation needs from the outside world. The real ones are wired
// in `src/lib/wiring.ts`; the tests use `fakes.ts`. Absolute paths throughout.

/**
 * The filesystem. Deliberately narrow: nothing is ever overwritten, and the only
 * deletes are an input file after its folder is complete (when asked) and a half-built
 * output folder this run itself created.
 */
export interface VideoPrepFileStore {
  /** Whether the path exists and is a folder. */
  isFolder(folder: string): Promise<boolean>;
  /** Sub-folder names directly inside `folder`, sorted. Hidden and NAS system folders left out. */
  listFolders(folder: string): Promise<string[]>;
  /** The names of the regular files directly inside `folder` — not recursive. */
  listFiles(folder: string): Promise<string[]>;
  /** Whether anything (file or folder) is at the path. */
  exists(target: string): Promise<boolean>;
  /** Creates ONE folder whose parent exists. Throws when something is already there. */
  makeFolder(folder: string): Promise<void>;
  /**
   * Copies a file, refusing to overwrite `to`. Asks the filesystem for a copy-on-write
   * clone first (instant on Btrfs within one volume), and falls back to a normal copy.
   */
  copyFile(from: string, to: string): Promise<void>;
  /**
   * Moves a file, refusing to overwrite `to` (2026-12-23). A rename when both are on one
   * volume — instant, whatever the size; across volumes, a copy, a size check, then the
   * original deleted. Says which it did.
   */
  moveFile(from: string, to: string): Promise<"renamed" | "copied">;
  /** A file's size in bytes. */
  fileSize(file: string): Promise<number>;
  /** Writes a new file, refusing to overwrite. */
  writeFile(file: string, data: Uint8Array | string): Promise<void>;
  /** Deletes one file. */
  deleteFile(file: string): Promise<void>;
  /** Deletes a folder and everything in it — only ever one this run created. */
  removeFolder(folder: string): Promise<void>;
  /**
   * Removes a folder only when it is empty (VR mode, after its parts were moved out).
   * Resolves `false`, touching nothing, when anything is still in it.
   */
  removeFolderIfEmpty(folder: string): Promise<boolean>;
}

/**
 * Fetches pictures as JPEG bytes (a PNG or WebP converted). Throws, with a readable
 * reason, when there is none usable. The real one is `createImageFetcher`.
 */
export interface CoverFetcher {
  fetchCover(coverUrl: string): Promise<Uint8Array>;
  /** One screenshot (2026-12-27). */
  fetchScreenshot(url: string): Promise<Uint8Array>;
}
