import { constants } from "node:fs";
import { access, copyFile, mkdir, readdir, rm, stat, unlink, writeFile } from "node:fs/promises";
import { listChildFolders } from "@/lib/shared/file-root";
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
    await copyFile(from, to, constants.COPYFILE_EXCL);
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

  async removeFolder(folder: string): Promise<void> {
    await rm(folder, { recursive: true, force: true });
  }
}
