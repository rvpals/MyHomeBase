import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  checkWritableRoot,
  errorCode,
  listChildFolders,
  probeWritableFolder,
  resolveInsideRoot,
} from "./file-root";

// Characterises the helpers the Documents, HSA receipt, Video Library and Backup
// stores share. Runs against a real temp folder: these are the filesystem edges.

let root: string;

beforeAll(async () => {
  root = await mkdtemp(path.join(tmpdir(), "file-root-test-"));
  await mkdir(path.join(root, "beta"));
  await mkdir(path.join(root, "Alpha"));
  await mkdir(path.join(root, "@eaDir"));
  await mkdir(path.join(root, ".hidden"));
  await writeFile(path.join(root, "note.txt"), "x");
});

afterAll(async () => {
  await rm(root, { recursive: true, force: true });
});

describe("errorCode", () => {
  it("reads a Node error's code, and is undefined for anything else", () => {
    expect(errorCode(Object.assign(new Error("x"), { code: "ENOENT" }))).toBe("ENOENT");
    expect(errorCode(new Error("x"))).toBeUndefined();
    expect(errorCode(undefined)).toBeUndefined();
  });
});

describe("resolveInsideRoot", () => {
  const messages = { notSet: "Not set.", outside: "Outside." };

  it("resolves a path inside the root, and the root itself", () => {
    expect(resolveInsideRoot(root, "a/b.pdf", messages)).toBe(path.join(root, "a", "b.pdf"));
    expect(resolveInsideRoot(root, "", messages)).toBe(path.resolve(root));
  });

  it("refuses traversal, an absolute path and a prefix-sharing sibling", () => {
    expect(() => resolveInsideRoot(root, "../x", messages)).toThrow("Outside.");
    expect(() => resolveInsideRoot(root, path.resolve("/elsewhere/x"), messages)).toThrow("Outside.");
    expect(() => resolveInsideRoot(root, `../${path.basename(root)}-old/x`, messages)).toThrow("Outside.");
  });

  it("throws the not-set message for a blank root when one is given", () => {
    expect(() => resolveInsideRoot("  ", "a.pdf", messages)).toThrow("Not set.");
  });

  it("skips the blank check when no not-set message is given", () => {
    expect(() => resolveInsideRoot("", "a.pdf", { outside: "Outside." })).not.toThrow();
  });
});

describe("probeWritableFolder / checkWritableRoot", () => {
  it("reports ok for a writable folder and leaves no probe behind", async () => {
    expect(await probeWritableFolder(root, ".probe-")).toEqual({ kind: "ok", path: root });
    expect((await readdir(root)).some((name) => name.startsWith(".probe-"))).toBe(false);
  });

  it("reports missing and not-a-directory", async () => {
    const absent = path.join(root, "absent");
    expect(await probeWritableFolder(absent, ".probe-")).toEqual({ kind: "missing", path: absent });
    const file = path.join(root, "note.txt");
    expect(await probeWritableFolder(file, ".probe-")).toEqual({ kind: "not-a-directory", path: file });
  });

  it("checkWritableRoot trims, and reports a blank root as not-configured", async () => {
    expect(await checkWritableRoot("   ", ".probe-")).toEqual({ kind: "not-configured" });
    expect(await checkWritableRoot(`  ${root}  `, ".probe-")).toEqual({ kind: "ok", path: root });
  });
});

describe("listChildFolders", () => {
  it("lists sub-folders case-insensitively sorted, without dot or skipped folders", async () => {
    const listing = await listChildFolders(root, new Set(["@eadir"]));
    expect(listing.path).toBe(path.resolve(root));
    expect(listing.parent).toBe(path.dirname(path.resolve(root)));
    expect(listing.folders).toEqual(["Alpha", "beta"]);
  });

  it("gives a null parent at a filesystem root", async () => {
    const top = path.parse(root).root;
    expect((await listChildFolders(top, new Set())).parent).toBeNull();
  });

  it("explains a missing folder and a file in a sentence", async () => {
    const absent = path.join(root, "absent");
    await expect(listChildFolders(absent, new Set())).rejects.toThrow(`There is no folder at ${absent}.`);
    const file = path.join(root, "note.txt");
    await expect(listChildFolders(file, new Set())).rejects.toThrow(`${file} is a file, not a folder.`);
  });
});
