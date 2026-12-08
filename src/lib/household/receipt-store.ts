// The HSA receipt folder: the port the use-cases depend on, and its Node implementation.
//
// Unlike the photo archive (read-only by design), this folder is WRITTEN — it is where
// the app files receipts. Every path a use-case passes is relative to the configured
// root and is resolved through `resolveInside`, which refuses anything that would land
// outside it, so a crafted path can't write or delete elsewhere on the share.

import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  checkWritableRoot,
  errorCode,
  listChildFolders,
  resolveInsideRoot,
} from "@/lib/shared/file-root";

/** One level of the folder browser. */
export interface FolderListing {
  /** The folder being shown, as the server resolved it. */
  path: string;
  /** Its parent, or `null` at a filesystem root. */
  parent: string | null;
  /** Sub-folder names, alphabetical. Hidden and NAS-housekeeping folders are left out. */
  folders: string[];
}

export type ReceiptRootCheck =
  | { kind: "ok"; path: string }
  | { kind: "not-configured" }
  | { kind: "missing"; path: string }
  | { kind: "not-a-directory"; path: string }
  | { kind: "not-writable"; path: string; reason: string };

export interface ReceiptFileStore {
  /** Writes (or overwrites) a file, creating its year folder if needed. */
  write(root: string, relativePath: string, data: Buffer): Promise<void>;
  /** The bytes, or `undefined` if the file is not there. */
  read(root: string, relativePath: string): Promise<Buffer | undefined>;
  exists(root: string, relativePath: string): Promise<boolean>;
  /** Renames within the root, creating the destination's folder if needed. */
  move(root: string, fromPath: string, toPath: string): Promise<void>;
  /** Deletes a file. A file that is already gone is not an error. */
  remove(root: string, relativePath: string): Promise<void>;
  /** Whether the root exists, is a folder, and accepts a write. */
  checkRoot(root: string): Promise<ReceiptRootCheck>;
  /** The folder browser. An empty `absolutePath` starts at the server's filesystem root. */
  listFolders(absolutePath: string): Promise<FolderListing>;
}

/** NAS housekeeping folders nobody files a receipt into. Same list as the photo store. */
const SKIPPED_FOLDERS = new Set(["@eadir", ".@__thumb", "#recycle", ".ds_store"]);

/**
 * Resolves a relative path inside `root`, refusing one that escapes it.
 *
 * Exported for its test: this is the guard that stands between a stored or crafted
 * `receipt_path` and the rest of the share.
 */
export function resolveInside(root: string, relativePath: string): string {
  return resolveInsideRoot(root, relativePath, {
    notSet: "No receipt folder is set.",
    outside: "That receipt path is outside the receipt folder.",
  });
}

export class NodeReceiptFileStore implements ReceiptFileStore {
  async write(root: string, relativePath: string, data: Buffer): Promise<void> {
    const target = resolveInside(root, relativePath);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, data);
  }

  async read(root: string, relativePath: string): Promise<Buffer | undefined> {
    try {
      return await readFile(resolveInside(root, relativePath));
    } catch (error) {
      if (errorCode(error) === "ENOENT") return undefined;
      throw error;
    }
  }

  async exists(root: string, relativePath: string): Promise<boolean> {
    try {
      await stat(resolveInside(root, relativePath));
      return true;
    } catch (error) {
      if (errorCode(error) === "ENOENT") return false;
      throw error;
    }
  }

  async move(root: string, fromPath: string, toPath: string): Promise<void> {
    const from = resolveInside(root, fromPath);
    const to = resolveInside(root, toPath);
    await mkdir(path.dirname(to), { recursive: true });
    await rename(from, to);
  }

  async remove(root: string, relativePath: string): Promise<void> {
    // `force` makes a missing file a no-op. Never recursive: this deletes one file.
    await rm(resolveInside(root, relativePath), { force: true });
  }

  async checkRoot(root: string): Promise<ReceiptRootCheck> {
    // A probe write, not `access(W_OK)` alone. See `probeWritableFolder`.
    return checkWritableRoot(root, ".myhomebase-write-test-");
  }

  async listFolders(absolutePath: string): Promise<FolderListing> {
    return listChildFolders(absolutePath, SKIPPED_FOLDERS);
  }
}
