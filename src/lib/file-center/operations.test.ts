import { mkdir, mkdtemp, readdir, readFile, rm, stat, symlink, utimes, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { PassThrough } from "node:stream";
import { inflateRawSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { planDownload, writeDownloadZip } from "./download";
import { FileCenterError } from "./errors";
import { NodeFileCenterFileStore } from "./file-store";
import { FileCenterJobRegistry } from "./job-registry";
import { startFileCenterJob } from "./jobs";
import { browseFolders, listFolder } from "./list";
import { checkFileCenterJob, createFolder, runFileCenterJob, saveUpload, UploadTooLargeError } from "./operations";
import { confine, normalizeRelativePath } from "./paths";
import { searchFolder } from "./search";
import type { FileCenterJobInput, JobFailure, JobReporter } from "./types";

// File Center's use-cases against a real temporary folder and the real Node store.
// A fake filesystem would test the fake: what matters here is how `rename`, `rm` and
// streams actually behave, `.part` files included.

const store = new NodeFileCenterFileStore();
let root: string;

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), "file-center-test-"));
  await mkdir(path.join(root, "Movies", "Old"), { recursive: true });
  await mkdir(path.join(root, "Docs"));
  await mkdir(path.join(root, "@eaDir"));
  await writeFile(path.join(root, "Movies", "heat.mkv"), "video-bytes");
  await writeFile(path.join(root, "Movies", "Old", "jaws.mp4"), "older-video");
  await writeFile(path.join(root, "Docs", "notes.txt"), "hello notes");
  await writeFile(path.join(root, ".hidden"), "x");
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

function recordingReporter(signal: AbortSignal = new AbortController().signal) {
  const failures: JobFailure[] = [];
  let doneItems = 0;
  let totalItems = 0;
  const reporter: JobReporter = {
    signal,
    started: (items) => {
      totalItems = items;
    },
    working: () => {},
    bytes: () => {},
    itemsDone: (count) => {
      doneItems += count;
    },
    failure: (failurePath, message) => failures.push({ path: failurePath, message }),
  };
  return { reporter, failures, progress: () => ({ doneItems, totalItems }) };
}

async function run(input: FileCenterJobInput, signal?: AbortSignal) {
  const recorder = recordingReporter(signal);
  const outcome = await runFileCenterJob(await checkFileCenterJob(input, root, store), root, store, recorder.reporter);
  return { ...recorder, outcome };
}

const read = (relative: string) => readFile(path.join(root, relative), "utf8");
const exists = (relative: string) => store.exists(path.join(root, relative));

/** Every name in the tree, so a stray `.part` file can't hide. */
async function allNames(folder = root): Promise<string[]> {
  const names: string[] = [];
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    names.push(entry.name);
    if (entry.isDirectory()) names.push(...(await allNames(path.join(folder, entry.name))));
  }
  return names;
}

/** The entry names in a zip and their contents, read from the central directory. */
function unzip(archive: Buffer): Map<string, string> {
  const eocd = archive.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  const count = archive.readUInt16LE(eocd + 10);
  let position = archive.readUInt32LE(eocd + 16);
  const entries = new Map<string, string>();
  for (let index = 0; index < count; index += 1) {
    const method = archive.readUInt16LE(position + 10);
    const compressedSize = archive.readUInt32LE(position + 20);
    const nameLength = archive.readUInt16LE(position + 28);
    const extraLength = archive.readUInt16LE(position + 30);
    const offset = archive.readUInt32LE(position + 42);
    const name = archive.toString("utf8", position + 46, position + 46 + nameLength);
    const dataStart = offset + 30 + archive.readUInt16LE(offset + 26) + archive.readUInt16LE(offset + 28);
    const raw = archive.subarray(dataStart, dataStart + compressedSize);
    entries.set(name, (method === 8 ? inflateRawSync(raw) : raw).toString("utf8"));
    position += 46 + nameLength + extraLength;
  }
  return entries;
}

describe("paths", () => {
  it("canonicalises a client path and refuses one that climbs", () => {
    expect(normalizeRelativePath("/Movies//Old/./")).toBe("Movies/Old");
    expect(normalizeRelativePath("\\Docs\\notes.txt")).toBe("Docs/notes.txt");
    expect(() => normalizeRelativePath("Movies/../../etc")).toThrow(FileCenterError);
  });

  it("refuses when no root is set, and names a root that can't be opened", async () => {
    await expect(confine("", "Movies", store)).rejects.toThrow(/No folder is set up/);
    await expect(confine(path.join(root, "missing"), "", store)).rejects.toThrow(/can't be opened/);
  });

  it("refuses a link that points outside the root", async (context) => {
    const outside = await mkdtemp(path.join(tmpdir(), "file-center-outside-"));
    try {
      await symlink(outside, path.join(root, "escape"), "junction");
    } catch {
      await rm(outside, { recursive: true, force: true });
      context.skip(); // Creating links needs a privilege this machine may not grant.
    }
    try {
      await expect(confine(root, "escape", store)).rejects.toThrow(/outside/);
    } finally {
      await rm(outside, { recursive: true, force: true });
    }
  });
});

describe("listFolder and browseFolders", () => {
  it("lists a folder with sizes, kinds and hidden flags", async () => {
    const listing = await listFolder(root, "", store);
    expect(listing.parent).toBeNull();
    const byName = new Map(listing.entries.map((entry) => [entry.name, entry]));
    expect(byName.get("Movies")).toMatchObject({ isFolder: true, kind: "folder", size: null, hidden: false, path: "Movies" });
    expect(byName.get("@eaDir")?.hidden).toBe(true);
    expect(byName.get(".hidden")?.hidden).toBe(true);

    const movies = await listFolder(root, "Movies", store);
    expect(movies.parent).toBe("");
    expect(movies.entries.find((entry) => entry.name === "heat.mkv")).toMatchObject({ kind: "video", size: 11, path: "Movies/heat.mkv" });
  });

  it("refuses to list a file", async () => {
    await expect(listFolder(root, "Docs/notes.txt", store)).rejects.toThrow(/not a folder/);
  });

  it("offers only visible folders to the destination picker, in its slash form", async () => {
    const top = await browseFolders(root, "/", store);
    expect(top).toEqual({ path: "/", parent: null, folders: ["Docs", "Movies"] });
    expect((await browseFolders(root, "/Movies", store)).parent).toBe("/");
  });
});

describe("searchFolder", () => {
  it("finds matches in subfolders, nearest first", async () => {
    const result = await searchFolder(root, "", "type:video", { includeHidden: false }, store);
    expect(result.entries.map((entry) => entry.path)).toEqual(["Movies/heat.mkv", "Movies/Old/jaws.mp4"]);
    expect(result.truncated).toBe(false);
  });

  it("applies size filters and skips hidden folders unless asked", async () => {
    await writeFile(path.join(root, "@eaDir", "thumb.jpg"), "t");
    expect((await searchFolder(root, "", "*.jpg", { includeHidden: false }, store)).entries).toHaveLength(0);
    expect((await searchFolder(root, "", "*.jpg", { includeHidden: true }, store)).entries).toHaveLength(1);
    // Every fixture file is 11 bytes; this one is the only bigger one.
    await writeFile(path.join(root, "Movies", "Old", "long.mkv"), "x".repeat(50));
    expect((await searchFolder(root, "", "size:>20b", { includeHidden: false }, store)).entries.map((entry) => entry.name)).toEqual(["long.mkv"]);
  });

  it("refuses an empty query", async () => {
    await expect(searchFolder(root, "", "  ", { includeHidden: false }, store)).rejects.toThrow(/Type something/);
  });
});

describe("createFolder", () => {
  it("creates a folder and refuses a taken or invalid name", async () => {
    expect(await createFolder(root, "Docs", "Tax 2026", store)).toBe("Docs/Tax 2026");
    expect((await stat(path.join(root, "Docs", "Tax 2026"))).isDirectory()).toBe(true);
    await expect(createFolder(root, "Docs", "Tax 2026", store)).rejects.toThrow(/already there/);
    await expect(createFolder(root, "Docs", "a/b", store)).rejects.toThrow(/can't contain/);
  });
});

describe("copy", () => {
  it("copies a file and keeps its modified time, leaving no .part file", async () => {
    const old = new Date("2020-01-02T03:04:05Z");
    await utimes(path.join(root, "Docs", "notes.txt"), old, old);
    const { failures, progress } = await run({ kind: "copy", sources: ["Docs/notes.txt"], destination: "Movies", conflict: "rename" });
    expect(failures).toEqual([]);
    expect(await read("Movies/notes.txt")).toBe("hello notes");
    expect((await stat(path.join(root, "Movies", "notes.txt"))).mtime.getTime()).toBe(old.getTime());
    expect(await read("Docs/notes.txt")).toBe("hello notes");
    expect(progress()).toEqual({ doneItems: 1, totalItems: 1 });
    expect((await allNames()).some((name) => name.endsWith(".part"))).toBe(false);
  });

  it("copies a folder tree", async () => {
    await run({ kind: "copy", sources: ["Movies"], destination: "Docs", conflict: "rename" });
    expect(await read("Docs/Movies/Old/jaws.mp4")).toBe("older-video");
  });

  it("names a clash (2) under 'rename', and does so for a copy into its own folder", async () => {
    await writeFile(path.join(root, "Movies", "notes.txt"), "existing");
    await run({ kind: "copy", sources: ["Docs/notes.txt"], destination: "Movies", conflict: "rename" });
    expect(await read("Movies/notes.txt")).toBe("existing");
    expect(await read("Movies/notes (2).txt")).toBe("hello notes");

    await run({ kind: "copy", sources: ["Docs/notes.txt"], destination: "Docs", conflict: "overwrite" });
    expect(await read("Docs/notes (2).txt")).toBe("hello notes");
  });

  it("leaves a clash alone under 'skip' and replaces it under 'overwrite'", async () => {
    await writeFile(path.join(root, "Movies", "notes.txt"), "existing");
    await run({ kind: "copy", sources: ["Docs/notes.txt"], destination: "Movies", conflict: "skip" });
    expect(await read("Movies/notes.txt")).toBe("existing");
    await run({ kind: "copy", sources: ["Docs/notes.txt"], destination: "Movies", conflict: "overwrite" });
    expect(await read("Movies/notes.txt")).toBe("hello notes");
  });

  it("reports a file-versus-folder clash instead of replacing either", async () => {
    await mkdir(path.join(root, "Movies", "notes.txt"));
    const { failures } = await run({ kind: "copy", sources: ["Docs/notes.txt"], destination: "Movies", conflict: "overwrite" });
    expect(failures[0].message).toMatch(/folder called "notes.txt" is already there/);
  });

  it("refuses to copy a folder into itself, and refuses the root", async () => {
    await expect(checkFileCenterJob({ kind: "copy", sources: ["Movies"], destination: "Movies/Old", conflict: "rename" }, root, store)).rejects.toThrow(/into itself/);
    await expect(checkFileCenterJob({ kind: "copy", sources: [""], destination: "Docs", conflict: "rename" }, root, store)).rejects.toThrow(/itself can't/);
  });

  it("drops a source that sits inside another selected folder", async () => {
    const job = await checkFileCenterJob({ kind: "copy", sources: ["Movies/Old/jaws.mp4", "Movies"], destination: "Docs", conflict: "rename" }, root, store);
    expect(job.sources.map((source) => source.relative)).toEqual(["Movies"]);
  });
});

describe("move", () => {
  it("moves within the volume by renaming", async () => {
    await run({ kind: "move", sources: ["Docs/notes.txt"], destination: "Movies", conflict: "rename" });
    expect(await read("Movies/notes.txt")).toBe("hello notes");
    expect(await exists("Docs/notes.txt")).toBe(false);
  });

  it("merges into a same-named folder under 'overwrite' and removes the emptied source", async () => {
    await mkdir(path.join(root, "Docs", "Old"));
    await writeFile(path.join(root, "Docs", "Old", "kept.txt"), "kept");
    await run({ kind: "move", sources: ["Movies/Old"], destination: "Docs", conflict: "overwrite" });
    expect(await read("Docs/Old/jaws.mp4")).toBe("older-video");
    expect(await read("Docs/Old/kept.txt")).toBe("kept");
    expect(await exists("Movies/Old")).toBe(false);
  });

  it("treats a move to where it already is as done", async () => {
    const { failures } = await run({ kind: "move", sources: ["Docs/notes.txt"], destination: "Docs", conflict: "rename" });
    expect(failures).toEqual([]);
    expect(await read("Docs/notes.txt")).toBe("hello notes");
  });
});

describe("delete", () => {
  it("moves to #recycle keeping the folder structure, numbering a clash", async () => {
    await run({ kind: "delete", sources: ["Movies/Old/jaws.mp4"], permanent: false });
    expect(await read("#recycle/Movies/Old/jaws.mp4")).toBe("older-video");
    await writeFile(path.join(root, "Movies", "Old", "jaws.mp4"), "again");
    await run({ kind: "delete", sources: ["Movies/Old/jaws.mp4"], permanent: false });
    expect(await read("#recycle/Movies/Old/jaws (2).mp4")).toBe("again");
  });

  it("deletes permanently on request, and always for something already in #recycle", async () => {
    await run({ kind: "delete", sources: ["Movies"], permanent: true });
    expect(await exists("Movies")).toBe(false);
    expect(await exists("#recycle")).toBe(false);

    await run({ kind: "delete", sources: ["Docs/notes.txt"], permanent: false });
    await run({ kind: "delete", sources: ["#recycle/Docs/notes.txt"], permanent: false });
    expect(await exists("#recycle/Docs/notes.txt")).toBe(false);
  });

  it("stops when cancelled", async () => {
    const controller = new AbortController();
    controller.abort();
    await expect(run({ kind: "delete", sources: ["Docs/notes.txt"], permanent: true }, controller.signal)).rejects.toThrow();
    expect(await exists("Docs/notes.txt")).toBe(true);
  });
});

describe("zip", () => {
  it("zips folders and files into the destination, with no .part file left", async () => {
    const { outcome } = await run({
      kind: "zip",
      sources: ["Movies", "Docs/notes.txt"],
      destination: "Docs",
      archiveName: "bundle",
      compression: "auto",
    });
    expect(outcome.resultPath).toBe("Docs/bundle.zip");
    const entries = unzip(await readFile(path.join(root, "Docs", "bundle.zip")));
    expect([...entries.keys()].sort()).toEqual(["Movies/", "Movies/Old/", "Movies/Old/jaws.mp4", "Movies/heat.mkv", "notes.txt"]);
    expect(entries.get("notes.txt")).toBe("hello notes");
    expect(entries.get("Movies/Old/jaws.mp4")).toBe("older-video");
    expect((await allNames()).some((name) => name.endsWith(".part"))).toBe(false);
  });

  it("numbers the archive instead of replacing one, and leaves its own .part out when zipping its folder", async () => {
    await writeFile(path.join(root, "Docs", "bundle.zip"), "old");
    const { outcome } = await run({ kind: "zip", sources: ["Docs"], destination: "Docs", archiveName: "bundle.zip", compression: "store" });
    expect(outcome.resultPath).toBe("Docs/bundle (2).zip");
    const entries = unzip(await readFile(path.join(root, "Docs", "bundle (2).zip")));
    expect([...entries.keys()].some((name) => name.includes(".part"))).toBe(false);
    expect(entries.get("Docs/bundle.zip")).toBe("old");
  });
});

describe("saveUpload", () => {
  async function* body(...parts: string[]) {
    for (const part of parts) yield Buffer.from(part);
  }

  it("streams an upload in, numbering a clash", async () => {
    expect(await saveUpload({ root, folder: "Docs", fileName: "new.txt", source: body("ab", "cd"), maxBytes: 100 }, store)).toEqual({ path: "Docs/new.txt", renamed: false });
    expect(await read("Docs/new.txt")).toBe("abcd");
    const second = await saveUpload({ root, folder: "Docs", fileName: "new.txt", source: body("x"), maxBytes: 100 }, store);
    expect(second).toEqual({ path: "Docs/new (2).txt", renamed: true });
  });

  it("refuses an upload past the cap and leaves nothing behind", async () => {
    await expect(saveUpload({ root, folder: "Docs", fileName: "big.bin", source: body("12345", "67890"), maxBytes: 8 }, store)).rejects.toThrow(UploadTooLargeError);
    expect(await readdir(path.join(root, "Docs"))).toEqual(["notes.txt"]);
  });

  it("refuses a name with a path in it", async () => {
    await expect(saveUpload({ root, folder: "Docs", fileName: "../x.txt", source: body("x"), maxBytes: 100 }, store)).rejects.toThrow(/can't contain/);
  });
});

describe("startFileCenterJob", () => {
  it("runs in the background and finishes in the registry", async () => {
    const registry = new FileCenterJobRegistry();
    const started = await startFileCenterJob({ kind: "copy", sources: ["Docs/notes.txt"], destination: "Movies", conflict: "rename" }, root, store, registry);
    expect(started.ok).toBe(true);
    for (let tries = 0; tries < 100 && registry.activeJobId() !== undefined; tries += 1) await new Promise((resolve) => setTimeout(resolve, 10));
    expect(registry.snapshots()[0]).toMatchObject({ status: "completed", label: 'Copy "notes.txt" to /Movies' });
  });

  it("answers a bad request at once, with no job opened", async () => {
    const registry = new FileCenterJobRegistry();
    const started = await startFileCenterJob({ kind: "delete", sources: ["nope.txt"], permanent: true }, root, store, registry);
    expect(started).toEqual({ ok: false, error: "/nope.txt no longer exists." });
    expect(registry.snapshots()).toEqual([]);
  });
});

describe("planDownload", () => {
  it("sends one file as it is, and a folder or several items as a zip", async () => {
    expect(await planDownload(root, ["Docs/notes.txt"], store)).toMatchObject({ kind: "file", fileName: "notes.txt", size: 11, inlineType: "text/plain; charset=utf-8" });
    expect(await planDownload(root, ["Movies"], store)).toMatchObject({ kind: "zip", archiveName: "Movies.zip" });
    const several = await planDownload(root, ["Movies/heat.mkv", "Movies/Old"], store, new Date(2026, 11, 15));
    expect(several).toMatchObject({ kind: "zip", archiveName: "Movies-2026-12-15.zip" });
  });

  it("streams a zip download", async () => {
    const plan = await planDownload(root, ["Docs"], store);
    if (plan.kind !== "zip") throw new Error("expected a zip");
    const output = new PassThrough();
    const chunks: Buffer[] = [];
    output.on("data", (chunk: Buffer) => chunks.push(chunk));
    await writeDownloadZip(plan, output, store);
    expect(unzip(Buffer.concat(chunks)).get("Docs/notes.txt")).toBe("hello notes");
  });
});
