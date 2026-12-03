import { createHash } from "node:crypto";
import { constants, createReadStream } from "node:fs";
import { access, copyFile, mkdir, open, readFile, readdir, rename, stat, unlink, utimes } from "node:fs/promises";
import path from "node:path";
import { createConcurrencyLimit } from "../shared/concurrency";
import type { CameraRollFileStore } from "./ports";
import type { SourceFile } from "./types";

// The real filesystem behind the Camera Roll Sorter. The only file in the module that
// touches `node:fs`. Never overwrites and never deletes, except the source half of a
// cross-share move — see `transfer`.

/** Synology's index folders and the recycle bin: never offered in the browser. */
const SKIPPED_FOLDERS = new Set(["@eadir", "#recycle", "@recycle", "$recycle.bin", "system volume information"]);

/** Stat calls in flight while listing a roll — enough to hide SMB latency, not a flood. */
const STAT_CONCURRENCY = 8;

function codeOf(error: unknown): string | undefined {
  return typeof error === "object" && error !== null && "code" in error
    ? String((error as { code: unknown }).code)
    : undefined;
}

async function exists(file: string): Promise<boolean> {
  try {
    await access(file, constants.F_OK);
    return true;
  } catch {
    return false;
  }
}

/** A copy that refuses to overwrite and keeps the original's times. */
async function copyKeepingTimes(from: string, to: string): Promise<void> {
  const original = await stat(from);
  await copyFile(from, to, constants.COPYFILE_EXCL);
  // Without this the copy is stamped "now" on Linux, and a video dated from its file
  // time would be named after the moment it was copied.
  await utimes(to, original.atime, original.mtime);
}

export class NodeCameraRollFileStore implements CameraRollFileStore {
  async isFolder(folder: string): Promise<boolean> {
    try {
      return (await stat(folder)).isDirectory();
    } catch {
      return false;
    }
  }

  async listFolders(folder: string): Promise<string[]> {
    let entries;
    try {
      entries = await readdir(folder, { withFileTypes: true });
    } catch (error) {
      const code = codeOf(error);
      throw new Error(
        code === "ENOENT"
          ? `There is no folder at ${folder}.`
          : `The server cannot open ${folder} (${code ?? "unknown error"}).`,
      );
    }
    return entries
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .filter((name) => !name.startsWith(".") && !SKIPPED_FOLDERS.has(name.toLowerCase()))
      .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
  }

  async listFiles(folder: string): Promise<SourceFile[]> {
    const entries = await readdir(folder, { withFileTypes: true });
    const limit = createConcurrencyLimit(STAT_CONCURRENCY);
    const files = await Promise.all(
      entries
        .filter((entry) => entry.isFile())
        .map((entry) =>
          limit(async () => ({
            name: entry.name,
            modifiedAt: (await stat(path.join(folder, entry.name))).mtime,
          })),
        ),
    );
    return files.sort((a, b) => a.name.localeCompare(b.name));
  }

  async listNames(folder: string): Promise<string[]> {
    try {
      return await readdir(folder);
    } catch (error) {
      if (codeOf(error) === "ENOENT") return [];
      throw error;
    }
  }

  async ensureFolder(folder: string): Promise<void> {
    await mkdir(folder, { recursive: true });
  }

  async transfer(from: string, to: string, mode: "copy" | "move"): Promise<void> {
    if (mode === "copy") {
      await copyKeepingTimes(from, to);
      return;
    }
    // `rename` silently replaces an existing file on Linux, so look first. The names
    // were planned to be free; this is the belt to that plan's braces.
    if (await exists(to)) throw new Error(`${path.basename(to)} already exists there.`);
    try {
      await rename(from, to);
    } catch (error) {
      // Source and target on different shares/volumes: a rename can't cross them.
      if (codeOf(error) !== "EXDEV") throw error;
      await copyKeepingTimes(from, to);
      await unlink(from);
    }
  }

  async rename(from: string, to: string): Promise<void> {
    if (await exists(to)) throw new Error(`${path.basename(to)} already exists.`);
    await rename(from, to);
  }

  async readHead(file: string, length: number): Promise<Uint8Array> {
    return this.readRange(file, 0, length);
  }

  async readRange(file: string, offset: number, length: number): Promise<Uint8Array> {
    const handle = await open(file, "r");
    try {
      const buffer = Buffer.alloc(length);
      const { bytesRead } = await handle.read(buffer, 0, length, offset);
      return new Uint8Array(buffer.buffer, buffer.byteOffset, bytesRead);
    } finally {
      await handle.close();
    }
  }

  async readAll(file: string): Promise<Uint8Array> {
    return new Uint8Array(await readFile(file));
  }

  async hashFile(file: string): Promise<string> {
    // Streamed in 1 MiB chunks, so a multi-gigabyte video costs a buffer, not its size.
    const hash = createHash("sha256");
    for await (const chunk of createReadStream(file, { highWaterMark: 1024 * 1024 })) {
      hash.update(chunk as Buffer);
    }
    return hash.digest("hex");
  }

  async stat(file: string): Promise<{ size: number; modifiedAt: Date }> {
    const info = await stat(file);
    return { size: info.size, modifiedAt: info.mtime };
  }
}
