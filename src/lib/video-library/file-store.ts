// The share: the Video Library's intake and library folders. The port lives in
// `ports.ts`; this is its Node implementation.
//
// NOT re-exported from the barrel: it imports `node:fs`, and a client component that
// touches the barrel would then fail the production build — the trap the Document
// Library's barrel records. `wiring.ts` imports it from here directly.
//
// Every relative path goes through `resolveInside`, which refuses one that escapes its
// root, so a crafted path cannot read, move or delete elsewhere on the share.

import { constants, createReadStream, createWriteStream } from "node:fs";
import { access, mkdir, open, readdir, readFile, rename, rm, rmdir, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { isVideoFileName } from "@/lib/video/formats";
import type { FolderListing, VideoFolderCheck, VideoLibraryFileStore } from "./ports";
import { VideoUploadTooLargeError } from "./schema";
import type { IntakeFile } from "./types";

/** NAS housekeeping folders nobody files into. Same list as the Document Library's. */
const SKIPPED_FOLDERS = new Set(["@eadir", ".@__thumb", "#recycle", "#snapshot", ".ds_store"]);

/** Resolves `relativePath` inside `root`, refusing one that escapes it. */
export function resolveInside(root: string, relativePath: string): string {
  if (root.trim() === "") throw new Error("That folder is not set.");
  const base = path.resolve(root);
  const target = path.resolve(base, relativePath);
  if (target !== base && !target.startsWith(base + path.sep)) {
    throw new Error("That path is outside its folder.");
  }
  return target;
}

function errorCode(error: unknown): string | undefined {
  return (error as NodeJS.ErrnoException)?.code;
}

export class NodeVideoLibraryFileStore implements VideoLibraryFileStore {
  async listFileNames(root: string): Promise<string[]> {
    const folder = resolveInside(root, ".");
    let entries;
    try {
      entries = await readdir(folder, { withFileTypes: true });
    } catch (error) {
      const code = errorCode(error);
      throw new Error(
        code === "ENOENT" || code === "ENOTDIR"
          ? `There is no folder at ${folder}.`
          : `The server cannot open the folder ${folder} (${code ?? "unknown error"}).`,
      );
    }
    return entries.filter((entry) => entry.isFile() && !entry.name.startsWith(".")).map((entry) => entry.name);
  }

  async listIntake(intakeRoot: string): Promise<IntakeFile[]> {
    const folder = resolveInside(intakeRoot, ".");
    let entries;
    try {
      entries = await readdir(folder, { withFileTypes: true });
    } catch (error) {
      const code = errorCode(error);
      throw new Error(
        code === "ENOENT"
          ? `There is no intake folder at ${folder}.`
          : `The server cannot open the intake folder ${folder} (${code ?? "unknown error"}).`,
      );
    }
    const files: IntakeFile[] = [];
    // Top level only, by decision: a sub-folder of the intake folder is somebody's
    // work in progress, not a drop.
    for (const entry of entries) {
      // Every container the app plays (V19), not just .mp4.
      if (!entry.isFile() || entry.name.startsWith(".") || !isVideoFileName(entry.name)) continue;
      try {
        const stats = await stat(path.join(folder, entry.name));
        files.push({ fileName: entry.name, byteSize: stats.size, modifiedAt: stats.mtime.toISOString() });
      } catch {
        // Vanished between the listing and the stat (moved by someone else): not listed.
      }
    }
    return files;
  }

  async statFile(root: string, relativePath: string): Promise<{ bytes: number } | undefined> {
    try {
      const stats = await stat(resolveInside(root, relativePath));
      return stats.isFile() ? { bytes: stats.size } : undefined;
    } catch (error) {
      if (errorCode(error) === "ENOENT") return undefined;
      throw error;
    }
  }

  async readRange(root: string, relativePath: string, start: number, length: number): Promise<Uint8Array> {
    const handle = await open(resolveInside(root, relativePath), "r");
    try {
      const buffer = Buffer.alloc(length);
      const { bytesRead } = await handle.read(buffer, 0, length, start);
      return buffer.subarray(0, bytesRead);
    } finally {
      await handle.close();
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

  async moveFile(fromRoot: string, fromRelative: string, toRoot: string, toRelative: string): Promise<void> {
    const from = resolveInside(fromRoot, fromRelative);
    const to = resolveInside(toRoot, toRelative);
    await mkdir(path.dirname(to), { recursive: true });
    // Refuse to overwrite: the caller chose a free name, and finding one taken now
    // means something else wrote there in between. Losing a video to a race is worse
    // than asking the reader to try again.
    if (await this.pathExists(to)) throw new Error(`${toRelative} already exists in the destination folder.`);
    try {
      await rename(from, to);
    } catch (error) {
      if (errorCode(error) !== "EXDEV") throw error;
      // Different volumes: rename cannot cross them, so copy then delete. Slow for a
      // multi-GB file, which is why both folders are expected on one volume. The copy
      // is verified by size before the original is removed.
      await pipeline(createReadStream(from), createWriteStream(to, { flags: "wx" }));
      const [source, copy] = await Promise.all([stat(from), stat(to)]);
      if (source.size !== copy.size) {
        await rm(to, { force: true });
        throw new Error(`The copy of ${fromRelative} came out the wrong size, so the original was kept.`);
      }
      await unlink(from);
    }
  }

  async saveIntakeUpload(
    intakeRoot: string,
    fileName: string,
    stream: ReadableStream<Uint8Array>,
    maxBytes: number,
  ): Promise<{ byteSize: number }> {
    // `path.basename` as well as the schema's check: the name must land at the top level.
    const safeName = path.basename(fileName);
    const target = resolveInside(intakeRoot, safeName);
    // A dot name, so the intake listing (which skips dotfiles) never shows it half-written.
    const partial = resolveInside(intakeRoot, `.${safeName}.${process.pid}-${Date.now()}.uploading`);
    if (await this.pathExists(target)) throw new Error(`“${safeName}” is already in the intake folder.`);

    let byteSize = 0;
    try {
      // `Readable.fromWeb` + `pipeline`: backpressure, so the request is only read as fast
      // as the share accepts it — the file never sits whole in memory.
      await pipeline(
        Readable.fromWeb(stream as Parameters<typeof Readable.fromWeb>[0]),
        async function* (source: AsyncIterable<Buffer>) {
          for await (const chunk of source) {
            byteSize += chunk.byteLength;
            // Counted per chunk, never trusting Content-Length — a claim the sender makes.
            if (byteSize > maxBytes) throw new VideoUploadTooLargeError(maxBytes);
            yield chunk;
          }
        },
        createWriteStream(partial, { flags: "wx" }),
      );
      if (byteSize === 0) throw new Error("That file is empty.");
      // Checked again: someone may have dropped a file with this name during the upload.
      if (await this.pathExists(target)) throw new Error(`“${safeName}” is already in the intake folder.`);
      await rename(partial, target);
    } catch (error) {
      await rm(partial, { force: true });
      throw error;
    }
    return { byteSize };
  }

  async deleteFile(root: string, relativePath: string): Promise<void> {
    try {
      await unlink(resolveInside(root, relativePath));
    } catch (error) {
      if (errorCode(error) === "ENOENT") return;
      throw error;
    }
  }

  async writeFile(root: string, relativePath: string, data: Buffer): Promise<void> {
    const target = resolveInside(root, relativePath);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, data);
  }

  async readFile(root: string, relativePath: string): Promise<Buffer | undefined> {
    try {
      return await readFile(resolveInside(root, relativePath));
    } catch (error) {
      if (errorCode(error) === "ENOENT") return undefined;
      throw error;
    }
  }

  async removeEmptyFolder(root: string, relativePath: string): Promise<void> {
    try {
      // `rmdir`, never a recursive `rm`: it refuses a folder with anything left in it,
      // so this can only ever remove what is already empty.
      await rmdir(resolveInside(root, relativePath));
    } catch (error) {
      const code = errorCode(error);
      if (code === "ENOENT" || code === "ENOTEMPTY" || code === "EEXIST") return;
      throw error;
    }
  }

  async checkFolder(folder: string): Promise<VideoFolderCheck> {
    const trimmed = folder.trim();
    if (trimmed === "") return { kind: "not-configured" };
    try {
      const stats = await stat(trimmed);
      if (!stats.isDirectory()) return { kind: "not-a-directory", path: trimmed };
    } catch (error) {
      if (errorCode(error) === "ENOENT") return { kind: "missing", path: trimmed };
      return { kind: "not-writable", path: trimmed, reason: errorCode(error) ?? String(error) };
    }
    // A probe write, not `access(W_OK)` alone: on an SMB share or a Synology ACL that
    // can report writable for a folder that then refuses the write.
    const probe = path.join(trimmed, `.myhomebase-write-test-${process.pid}-${Date.now()}`);
    try {
      await access(trimmed, constants.W_OK);
      await writeFile(probe, "ok");
      await rm(probe, { force: true });
      return { kind: "ok", path: trimmed };
    } catch (error) {
      return { kind: "not-writable", path: trimmed, reason: errorCode(error) ?? String(error) };
    }
  }

  async listFolders(absolutePath: string): Promise<FolderListing> {
    const start = absolutePath.trim() === "" ? path.parse(process.cwd()).root : absolutePath.trim();
    const resolved = path.resolve(start);
    let entries;
    try {
      entries = await readdir(resolved, { withFileTypes: true });
    } catch (error) {
      const code = errorCode(error);
      throw new Error(
        code === "ENOENT"
          ? `There is no folder at ${resolved}.`
          : code === "ENOTDIR"
            ? `${resolved} is a file, not a folder.`
            : `The server cannot open ${resolved} (${code ?? "unknown error"}).`,
      );
    }
    const folders = entries
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .filter((name) => !name.startsWith(".") && !SKIPPED_FOLDERS.has(name.toLowerCase()))
      .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
    const parent = path.dirname(resolved);
    return { path: resolved, parent: parent === resolved ? null : parent, folders };
  }

  private async pathExists(absolute: string): Promise<boolean> {
    try {
      await stat(absolute);
      return true;
    } catch (error) {
      if (errorCode(error) === "ENOENT") return false;
      throw error;
    }
  }
}
