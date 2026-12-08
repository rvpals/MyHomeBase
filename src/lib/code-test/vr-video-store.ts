import { createReadStream } from "node:fs";
import { open, readdir, stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { resolveUnderRoot } from "@/lib/shared/relative-path";
import type { VrVideoFileStore } from "./vr-video";

// Real filesystem access for Code Tester -> VR Video, over the configured VR video folder
// (passed in by wiring.ts).
//
// READ-ONLY, AND MUST STAY THAT WAY: only reading functions are imported from node:fs.
// Every relative path is joined through the shared `resolveUnderRoot`, the same
// traversal guard the music stream route trusts; an unsafe path resolves to nothing.

/** Synology's index folders and the share's recycle bin: never worth listing. */
const SKIPPED_FOLDERS = new Set(["@eadir", "#recycle", "#snapshot"]);

export class NodeVrVideoFileStore implements VrVideoFileStore {
  constructor(private readonly root: string) {}

  async isRootAvailable(): Promise<boolean> {
    if (this.root.trim() === "") return false;
    try {
      return (await stat(this.root)).isDirectory();
    } catch {
      return false;
    }
  }

  async listFolder(relative: string) {
    const absolute = this.absoluteOf(relative);
    if (absolute === undefined) return undefined;
    let entries;
    try {
      entries = await readdir(absolute, { withFileTypes: true });
    } catch {
      return undefined;
    }
    const folders: string[] = [];
    const files: { name: string; bytes: number }[] = [];
    for (const entry of entries) {
      if (entry.name.startsWith(".")) continue;
      if (entry.isDirectory()) {
        if (!SKIPPED_FOLDERS.has(entry.name.toLowerCase())) folders.push(entry.name);
      } else if (entry.isFile() && /\.mp4$/i.test(entry.name)) {
        try {
          files.push({ name: entry.name, bytes: (await stat(`${absolute}/${entry.name}`)).size });
        } catch {
          // A file that vanished or cannot be stat'ed is simply not offered.
        }
      }
    }
    return { folders, files };
  }

  async statFile(relative: string) {
    const absolute = this.absoluteOf(relative);
    if (absolute === undefined || relative === "") return undefined;
    try {
      const stats = await stat(absolute);
      return stats.isFile() ? { bytes: stats.size } : undefined;
    } catch {
      return undefined;
    }
  }

  async read(relative: string, start: number, length: number): Promise<Uint8Array> {
    const absolute = this.required(relative);
    const handle = await open(absolute, "r");
    try {
      const buffer = new Uint8Array(length);
      const { bytesRead } = await handle.read(buffer, 0, length, start);
      return buffer.subarray(0, bytesRead);
    } finally {
      await handle.close();
    }
  }

  async openRange(relative: string, start: number, end: number): Promise<ReadableStream<Uint8Array>> {
    const absolute = this.required(relative);
    return Readable.toWeb(createReadStream(absolute, { start, end })) as ReadableStream<Uint8Array>;
  }

  /** The root for "", a guarded join below it, or undefined when unsafe or unconfigured. */
  private absoluteOf(relative: string): string | undefined {
    if (this.root.trim() === "") return undefined;
    if (relative === "") return this.root.replace(/[/\\]+$/, "");
    return resolveUnderRoot(this.root, relative);
  }

  private required(relative: string): string {
    const absolute = relative === "" ? undefined : this.absoluteOf(relative);
    if (absolute === undefined) throw new Error(`Refusing to read a path outside the VR video root: "${relative}".`);
    return absolute;
  }
}
