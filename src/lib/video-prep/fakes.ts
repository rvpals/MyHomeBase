// In-memory stand-ins for the tests. Paths are compared exactly as given, so a test
// builds them with `path.join` the way the run does.

import path from "node:path";
import {
  FallbackMovieSource,
  ScrapeError,
  type MovieMetadataSource,
  type MovieSourceChain,
  type ScrapedMovie,
} from "@/lib/video-metadata";
import type { CoverFetcher, VideoPrepFileStore } from "./ports";

export class FakeVideoPrepFileStore implements VideoPrepFileStore {
  readonly folders = new Set<string>();
  readonly files = new Map<string, Uint8Array | string>();
  /** Set to make a copy to a path containing this text throw. */
  failCopyTo?: string;
  /** Set to make a move to a path containing this text throw. */
  failMoveTo?: string;
  /** Set to make a write (not a copy or move) to a path containing this text throw. */
  failWriteTo?: string;
  /** Set to make deletes throw. */
  failDeletes = false;
  /** Every move, as `from -> to`, in order. */
  readonly moves: string[] = [];
  /** Every copy, as `from -> to`, in order. */
  readonly copies: string[] = [];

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
    this.put(to, data);
    this.copies.push(`${path.resolve(from)} -> ${path.resolve(to)}`);
  }

  async moveFile(from: string, to: string): Promise<"renamed" | "copied"> {
    const data = this.files.get(path.resolve(from));
    if (data === undefined) throw new Error(`ENOENT ${from}`);
    if (this.failMoveTo !== undefined && to.includes(this.failMoveTo)) throw new Error("permission denied");
    this.put(to, data);
    this.files.delete(path.resolve(from));
    this.moves.push(`${path.resolve(from)} -> ${path.resolve(to)}`);
    return "renamed";
  }

  /** Places a file, refusing to overwrite or to land in a missing folder. */
  private put(file: string, data: Uint8Array | string) {
    const resolved = path.resolve(file);
    if (this.files.has(resolved)) throw new Error("EEXIST");
    if (!this.folders.has(path.dirname(resolved))) throw new Error("ENOENT");
    this.files.set(resolved, data);
  }

  async fileSize(file: string) {
    const data = this.files.get(path.resolve(file));
    if (data === undefined) throw new Error(`ENOENT ${file}`);
    return typeof data === "string" ? Buffer.byteLength(data) : data.length;
  }

  async writeFile(file: string, data: Uint8Array | string) {
    if (this.failWriteTo !== undefined && file.includes(this.failWriteTo)) throw new Error("disk full");
    this.put(file, data);
  }

  async deleteFile(file: string) {
    if (this.failDeletes) throw new Error("EACCES");
    this.files.delete(path.resolve(file));
  }

  async removeFolderIfEmpty(folder: string) {
    const resolved = path.resolve(folder);
    const occupied =
      [...this.files.keys()].some((file) => file.startsWith(resolved + path.sep)) ||
      [...this.folders].some((entry) => entry.startsWith(resolved + path.sep));
    if (occupied) return false;
    this.folders.delete(resolved);
    return true;
  }

  async removeFolder(folder: string) {
    const resolved = path.resolve(folder);
    this.folders.delete(resolved);
    // Recursive, like the real `rm -r`: sub-folders go too.
    for (const folder of [...this.folders]) if (folder.startsWith(resolved + path.sep)) this.folders.delete(folder);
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

/** One source that knows `movies` (by ID) and answers anything else with `missing`. */
export function fakeOneSource(
  name: string,
  movies: Record<string, ScrapedMovie>,
  missing: () => Error = () => new ScrapeError("not_found", `${name} has no such video.`),
): MovieMetadataSource & { asked: string[] } {
  const asked: string[] = [];
  return {
    name,
    asked,
    async lookup(videoId) {
      asked.push(videoId);
      const movie = movies[videoId];
      if (!movie) throw missing();
      return { ...movie, source: name };
    },
  };
}

/**
 * The run's source chain with ONE source, "r18dev", that knows `movies`. `asked` lists
 * every ID it was asked about.
 */
export function fakeSource(
  movies: Record<string, ScrapedMovie>,
  missing?: () => Error,
): MovieSourceChain & { asked: string[] } {
  const only = fakeOneSource("r18dev", movies, missing);
  return Object.assign(new FallbackMovieSource([only]), { asked: only.asked });
}

/**
 * Pictures that always download (or, with `fail`, a cover that never does). Covers are
 * answered by URL from `coversByUrl` when given; a screenshot URL containing `bad` fails.
 * `asked` lists every URL, in order.
 */
export function fakeCovers(fail = false, coversByUrl?: Record<string, boolean>): CoverFetcher & { asked: string[] } {
  const asked: string[] = [];
  return {
    asked,
    async fetchCover(url) {
      asked.push(url);
      const ok = coversByUrl ? coversByUrl[url] === true : !fail;
      if (!ok) throw new Error("No usable cover (it is too small to be a cover).");
      return new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3]);
    },
    async fetchScreenshot(url) {
      asked.push(url);
      if (url.includes("bad")) throw new Error("Not a usable screenshot (it is too small to be a screenshot).");
      return new Uint8Array([0xff, 0xd8, 0xff, 9, 9, 9]);
    },
  };
}
