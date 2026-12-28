import { constants } from "node:fs";
import { access, copyFile, mkdir, readdir, rename, rm, rmdir, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { errorCode, listChildFolders } from "@/lib/shared/file-root";
import type { VideoPrepFileStore } from "./ports";

// The real filesystem behind Video Library Preparation. The only file in the module
// that touches `node:fs`. Never overwrites: copies and writes are exclusive, and the
// output folder is created with a plain `mkdir`, which fails if anything is there.

/** Synology's index folders and the recycle bins: never offered in the browser. */
const SKIPPED_FOLDERS = new Set(["@eadir", "#recycle", "@recycle", "#snapshot", "$recycle.bin", "system volume information"]);

export class NodeVideoPrepFileStore implements VideoPrepFileStore {
  async isFolder(folder: string): Promise<boolean> {
    try {
      return (await stat(folder)).isDirectory();
    } catch {
      return false;
    }
  }

  async listFolders(folder: string): Promise<string[]> {
    return (await listChildFolders(folder, SKIPPED_FOLDERS)).folders;
  }

  async listFiles(folder: string): Promise<string[]> {
    const entries = await readdir(folder, { withFileTypes: true });
    return entries.filter((entry) => entry.isFile()).map((entry) => entry.name);
  }

  async exists(target: string): Promise<boolean> {
    try {
      await access(target, constants.F_OK);
      return true;
    } catch {
      return false;
    }
  }

  async makeFolder(folder: string): Promise<void> {
    await mkdir(folder);
  }

  async copyFile(from: string, to: string): Promise<void> {
    // FICLONE: a copy-on-write clone where the filesystem can (Btrfs, one volume) —
    // instant, no extra space — and a normal copy where it can't. Never FICLONE_FORCE.
    await copyFile(from, to, constants.COPYFILE_EXCL | constants.COPYFILE_FICLONE);
  }

  async moveFile(from: string, to: string): Promise<"renamed" | "copied"> {
    // `rename` silently replaces an existing file on Linux, so look first.
    if (await this.exists(to)) throw new Error(`${path.basename(to)} already exists there.`);
    try {
      await rename(from, to);
      return "renamed";
    } catch (error) {
      // Different volumes: a rename can't cross them. Copy, prove it, then delete.
      if (errorCode(error) !== "EXDEV") throw error;
    }
    await this.copyFile(from, to);
    const [original, copy] = await Promise.all([stat(from), stat(to)]);
    if (original.size !== copy.size) {
      await unlink(to).catch(() => undefined);
      throw new Error(`the copy is ${copy.size} bytes, the original ${original.size}`);
    }
    await unlink(from);
    return "copied";
  }

  async fileSize(file: string): Promise<number> {
    return (await stat(file)).size;
  }

  async writeFile(file: string, data: Uint8Array | string): Promise<void> {
    await writeFile(file, data, { flag: "wx" });
  }

  async deleteFile(file: string): Promise<void> {
    await unlink(file);
  }

  async removeFolderIfEmpty(folder: string): Promise<boolean> {
    try {
      // A plain rmdir: the OS refuses a folder with anything left in it.
      await rmdir(folder);
      return true;
    } catch (error) {
      const code = errorCode(error);
      if (code === "ENOTEMPTY" || code === "EEXIST") return false;
      throw error;
    }
  }

  async removeFolder(folder: string): Promise<void> {
    await rm(folder, { recursive: true, force: true });
  }
}
