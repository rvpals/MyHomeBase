import { createHash } from "node:crypto";
import path from "node:path";
import type { CameraRollFavoriteRepository, CameraRollFileStore } from "./ports";
import type { CameraRollFavorite, SourceFile } from "./types";

// In-memory stand-ins for the tests. Paths are normalised with `path.resolve`, so the
// fake behaves the same on Windows (dev) and Linux (NAS).

interface FakeFile {
  bytes: Uint8Array;
  modifiedAt: Date;
}

export class FakeCameraRollFileStore implements CameraRollFileStore {
  readonly files = new Map<string, FakeFile>();
  readonly folders = new Set<string>();
  /** File names (base names) whose transfer should throw. */
  readonly failTransfer = new Set<string>();
  /** File names (base names) whose copy lands with its last byte flipped — same size, different content. */
  readonly corruptTransfer = new Set<string>();
  readonly transfers: { from: string; to: string; mode: string }[] = [];

  addFolder(folder: string): void {
    let current = path.resolve(folder);
    while (!this.folders.has(current)) {
      this.folders.add(current);
      const parent = path.dirname(current);
      if (parent === current) break;
      current = parent;
    }
  }

  addFile(file: string, bytes: Uint8Array = new Uint8Array(), modifiedAt = new Date(2026, 9, 6, 13, 50, 30)): void {
    this.addFolder(path.dirname(file));
    this.files.set(path.resolve(file), { bytes, modifiedAt });
  }

  namesIn(folder: string): string[] {
    const resolved = path.resolve(folder);
    return [...this.files.keys()].filter((file) => path.dirname(file) === resolved).map((file) => path.basename(file)).sort();
  }

  async isFolder(folder: string): Promise<boolean> {
    return this.folders.has(path.resolve(folder));
  }

  async listFolders(folder: string): Promise<string[]> {
    const resolved = path.resolve(folder);
    return [...this.folders].filter((entry) => entry !== resolved && path.dirname(entry) === resolved).map((entry) => path.basename(entry)).sort();
  }

  async listFiles(folder: string): Promise<SourceFile[]> {
    const resolved = path.resolve(folder);
    return [...this.files.entries()]
      .filter(([file]) => path.dirname(file) === resolved)
      .map(([file, data]) => ({ name: path.basename(file), modifiedAt: data.modifiedAt }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async listNames(folder: string): Promise<string[]> {
    return [...this.namesIn(folder), ...(await this.listFolders(folder))];
  }

  async ensureFolder(folder: string): Promise<void> {
    this.addFolder(folder);
  }

  async transfer(from: string, to: string, mode: "copy" | "move"): Promise<void> {
    if (this.failTransfer.has(path.basename(from))) throw new Error("disk full");
    const source = this.files.get(path.resolve(from));
    if (!source) throw new Error(`no such file ${from}`);
    if (this.files.has(path.resolve(to))) throw new Error("exists");
    this.transfers.push({ from: path.resolve(from), to: path.resolve(to), mode });
    const bytes = source.bytes.slice();
    if (this.corruptTransfer.has(path.basename(from)) && bytes.length > 0) bytes[bytes.length - 1] ^= 0xff;
    this.files.set(path.resolve(to), { ...source, bytes });
    if (mode === "move") this.files.delete(path.resolve(from));
  }

  async rename(from: string, to: string): Promise<void> {
    const source = this.files.get(path.resolve(from));
    if (!source) throw new Error(`no such file ${from}`);
    if (this.files.has(path.resolve(to))) throw new Error("exists");
    this.files.delete(path.resolve(from));
    this.files.set(path.resolve(to), source);
  }

  async readHead(file: string, length: number): Promise<Uint8Array> {
    return this.readRange(file, 0, length);
  }

  async readRange(file: string, offset: number, length: number): Promise<Uint8Array> {
    const data = this.files.get(path.resolve(file));
    if (!data) throw new Error(`no such file ${file}`);
    return data.bytes.slice(offset, offset + length);
  }

  async readAll(file: string): Promise<Uint8Array> {
    return this.readRange(file, 0, Number.MAX_SAFE_INTEGER);
  }

  async hashFile(file: string): Promise<string> {
    const data = this.files.get(path.resolve(file));
    if (!data) throw new Error(`no such file ${file}`);
    return createHash("sha256").update(data.bytes).digest("hex");
  }

  async stat(file: string): Promise<{ size: number; modifiedAt: Date }> {
    const data = this.files.get(path.resolve(file));
    if (!data) throw new Error(`no such file ${file}`);
    return { size: data.bytes.length, modifiedAt: data.modifiedAt };
  }
}

export class FakeCameraRollFavoriteRepository implements CameraRollFavoriteRepository {
  private rows: CameraRollFavorite[] = [];
  private nextId = 1;

  list(): CameraRollFavorite[] {
    return [...this.rows].sort((a, b) => a.path.localeCompare(b.path));
  }

  add(folder: string, createdBy?: number): CameraRollFavorite {
    const existing = this.rows.find((row) => row.path === folder);
    if (existing) return existing;
    const row = { id: this.nextId++, path: folder, createdBy, createdAt: "2026-12-02 10:00:00" };
    this.rows.push(row);
    return row;
  }

  remove(id: number): boolean {
    const before = this.rows.length;
    this.rows = this.rows.filter((row) => row.id !== id);
    return this.rows.length < before;
  }
}
