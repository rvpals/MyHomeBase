import { createReadStream, createWriteStream } from "node:fs";
import { lstat, mkdir, readdir, realpath, rename, rm, rmdir, stat, utimes } from "node:fs/promises";
import type { Readable, Writable } from "node:stream";
import { finished, pipeline } from "node:stream/promises";
import { Transform } from "node:stream";
import { codeOf } from "./errors";
import type { CopyOptions, FileCenterFileStore, FileFacts, FolderItem } from "./ports";

// The real filesystem behind File Center. The only file in the module that touches
// `node:fs`.

export class NodeFileCenterFileStore implements FileCenterFileStore {
  async readFolder(folder: string): Promise<FolderItem[]> {
    const entries = await readdir(folder, { withFileTypes: true });
    return entries.map((entry) => ({
      name: entry.name,
      isFolder: entry.isDirectory(),
      isFile: entry.isFile(),
      isSymbolicLink: entry.isSymbolicLink(),
    }));
  }

  async stat(target: string): Promise<FileFacts> {
    const facts = await stat(target);
    return { isFolder: facts.isDirectory(), size: facts.size, modifiedAt: facts.mtime };
  }

  async exists(target: string): Promise<boolean> {
    try {
      // `lstat`, so a broken link still counts as "the name is taken".
      await lstat(target);
      return true;
    } catch (error) {
      if (codeOf(error) === "ENOENT") return false;
      throw error;
    }
  }

  realPath(target: string): Promise<string> {
    return realpath(target);
  }

  async makeFolder(folder: string): Promise<void> {
    await mkdir(folder, { recursive: true });
  }

  rename(from: string, to: string): Promise<void> {
    return rename(from, to);
  }

  async copyFile(from: string, to: string, options: CopyOptions): Promise<void> {
    const original = await stat(from);
    // A counting pass-through rather than `fs.copyFile`: the progress bar needs bytes as
    // they move, and Cancel needs a point between chunks to stop at. `copyFile` is one
    // opaque call that can run for minutes on a big video over SMB.
    const counter = new Transform({
      transform(chunk: Buffer, _encoding, callback) {
        options.onBytes?.(chunk.length);
        callback(null, chunk);
      },
    });
    const output = createWriteStream(to);
    try {
      await pipeline(createReadStream(from), counter, output, { signal: options.signal });
    } catch (error) {
      // Let the file close before the caller deletes it: on Windows an open file can't
      // be removed, and a cancelled copy would leave its `.part` behind.
      await finished(output).catch(() => undefined);
      throw error;
    }
    // Without this the copy is stamped "now", and sorting by date would put every copied
    // file at the top.
    await utimes(to, original.atime, original.mtime);
  }

  async remove(target: string): Promise<void> {
    await rm(target, { recursive: true, force: false });
  }

  async removeEmptyFolder(folder: string): Promise<boolean> {
    try {
      await rmdir(folder);
      return true;
    } catch (error) {
      if (codeOf(error) === "ENOTEMPTY" || codeOf(error) === "EEXIST") return false;
      throw error;
    }
  }

  openRead(file: string): Readable {
    return createReadStream(file);
  }

  openWrite(file: string): Writable {
    return createWriteStream(file);
  }
}
