// In-memory stand-ins for the tests. Paths are compared exactly as given, so a test
// builds them with `path.join` the way the run does.

import path from "node:path";
import { ScrapeError, type MovieMetadataSource, type ScrapedMovie } from "@/lib/video-metadata";
import type { CoverFetcher, VideoPrepFileStore } from "./ports";

export class FakeVideoPrepFileStore implements VideoPrepFileStore {
  readonly folders = new Set<string>();
  readonly files = new Map<string, Uint8Array | string>();
  /** Set to make the next copy to a path containing this text throw. */
  failCopyTo?: string;
  /** Set to make deletes throw. */
  failDeletes = false;

  constructor(folders: string[] = []) {
    for (const folder of folders) this.folders.add(path.resolve(folder));
  }

  addFile(file: string, data: Uint8Array | string = new Uint8Array(1000)): void {
    this.files.set(path.resolve(file), data);
  }

  read(file: string): Uint8Array | string | undefined {
    return this.files.get(path.resolve(file));
  }

  async isFolder(folder: string) {
    return this.folders.has(path.resolve(folder));
  }

  async listFolders(folder: string) {
    const parent = path.resolve(folder);
    return [...this.folders].filter((entry) => path.dirname(entry) === parent && entry !== parent).map((entry) => path.basename(entry)).sort();
  }

  async listFiles(folder: string) {
    const parent = path.resolve(folder);
    return [...this.files.keys()].filter((file) => path.dirname(file) === parent).map((file) => path.basename(file));
  }

  async exists(target: string) {
    const resolved = path.resolve(target);
    return this.folders.has(resolved) || this.files.has(resolved);
  }

  async makeFolder(folder: string) {
    const resolved = path.resolve(folder);
    if (await this.exists(resolved)) throw new Error("EEXIST");
    if (!this.folders.has(path.dirname(resolved))) throw new Error("ENOENT");
    this.folders.add(resolved);
  }

  async copyFile(from: string, to: string) {
    const data = this.files.get(path.resolve(from));
    if (data === undefined) throw new Error(`ENOENT ${from}`);
    if (this.failCopyTo !== undefined && to.includes(this.failCopyTo)) throw new Error("disk full");
    await this.writeFile(to, data);
  }

  async fileSize(file: string) {
    const data = this.files.get(path.resolve(file));
    if (data === undefined) throw new Error(`ENOENT ${file}`);
    return typeof data === "string" ? Buffer.byteLength(data) : data.length;
  }

  async writeFile(file: string, data: Uint8Array | string) {
    const resolved = path.resolve(file);
    if (this.files.has(resolved)) throw new Error("EEXIST");
    if (!this.folders.has(path.dirname(resolved))) throw new Error("ENOENT");
    this.files.set(resolved, data);
  }

  async deleteFile(file: string) {
    if (this.failDeletes) throw new Error("EACCES");
    this.files.delete(path.resolve(file));
  }

  async removeFolder(folder: string) {
    const resolved = path.resolve(folder);
    this.folders.delete(resolved);
    for (const file of [...this.files.keys()]) if (file.startsWith(resolved + path.sep)) this.files.delete(file);
  }
}

/** A movie for `id`, every field filled. */
export function fakeMovie(id: string, overrides: Partial<ScrapedMovie> = {}): ScrapedMovie {
  return {
    source: "fake",
    sourceUrl: `https://example.test/${id}`,
    id,
    contentId: id.toLowerCase().replace("-", "00"),
    title: `Title of ${id}`,
    originalTitle: "",
    description: `Plot of ${id}`,
    releaseDate: "2024-01-02",
    runtimeMinutes: 100,
    director: "",
    maker: "Maker",
    label: "",
    series: "",
    genres: ["Drama"],
    actresses: [{ name: "Someone", japaneseName: "", thumbUrl: "" }],
    coverUrl: `https://example.test/${id}pl.jpg`,
    screenshotUrls: [],
    trailerUrl: "",
    ...overrides,
  };
}

/** A source that knows `movies` (by ID) and answers anything else with `missing`. */
export function fakeSource(
  movies: Record<string, ScrapedMovie>,
  missing: () => Error = () => new ScrapeError("not_found", "r18.dev has no such video."),
): MovieMetadataSource & { asked: string[] } {
  const asked: string[] = [];
  return {
    name: "r18dev",
    asked,
    async lookup(videoId) {
      asked.push(videoId);
      const movie = movies[videoId];
      if (!movie) throw missing();
      return movie;
    },
  };
}

export function fakeCovers(fail = false): CoverFetcher {
  return {
    async fetchCover() {
      if (fail) throw new Error("No usable cover (it is too small to be a cover).");
      return new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3]);
    },
  };
}
