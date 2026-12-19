import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { FileCenterError } from "./errors";
import { FakeFileCenterFavoriteRepository } from "./fakes";
import { listFavorites, removeFavorite, saveFavorites } from "./favorites";
import { NodeFileCenterFileStore } from "./file-store";
import { addFavoritesSchema, FAVORITE_DESCRIPTION_MAX, removeFavoriteSchema } from "./schema";

// Against a real temporary folder, like operations.test.ts: confinement is the point,
// and only the real store resolves paths the way the NAS will.

const store = new NodeFileCenterFileStore();
let root: string;

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), "file-center-favorites-"));
  await mkdir(path.join(root, "Movies", "Old"), { recursive: true });
  await mkdir(path.join(root, "Docs"));
  await writeFile(path.join(root, "Docs", "notes.txt"), "hello");
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

describe("saveFavorites", () => {
  it("saves folders with their own descriptions, as canonical relative paths", async () => {
    const repo = new FakeFileCenterFavoriteRepository();
    const outcome = await saveFavorites(
      repo,
      root,
      [
        { path: "Movies/Old/", description: "  Classics  " },
        { path: "Docs", description: "" },
      ],
      store,
      7,
    );
    expect(outcome.failures).toEqual([]);
    expect(listFavorites(repo).map(({ path: saved, description, createdBy }) => ({ saved, description, createdBy }))).toEqual([
      { saved: "Docs", description: "", createdBy: 7 },
      { saved: "Movies/Old", description: "Classics", createdBy: 7 },
    ]);
  });

  it("keeps one row per folder: a new description replaces, a blank one keeps", async () => {
    const repo = new FakeFileCenterFavoriteRepository();
    await saveFavorites(repo, root, [{ path: "Movies", description: "Films" }], store);
    await saveFavorites(repo, root, [{ path: "Movies", description: "" }], store);
    expect(listFavorites(repo)).toEqual([expect.objectContaining({ path: "Movies", description: "Films" })]);
    await saveFavorites(repo, root, [{ path: "Movies", description: "Everything we watch" }], store);
    expect(listFavorites(repo)).toEqual([expect.objectContaining({ path: "Movies", description: "Everything we watch" })]);
  });

  it("refuses a file, a missing folder and a path that climbs out, and saves the rest", async () => {
    const repo = new FakeFileCenterFavoriteRepository();
    const outcome = await saveFavorites(
      repo,
      root,
      [
        { path: "Docs/notes.txt", description: "" },
        { path: "Gone", description: "" },
        { path: "../outside", description: "" },
        { path: "Docs", description: "" },
      ],
      store,
    );
    expect(outcome.saved.map((favorite) => favorite.path)).toEqual(["Docs"]);
    expect(outcome.failures).toEqual([
      { path: "Docs/notes.txt", message: expect.stringContaining("is not a folder") },
      { path: "Gone", message: expect.stringContaining("no longer exists") },
      { path: "../outside", message: expect.stringContaining("outside") },
    ]);
  });

  it("refuses everything when no root is set", async () => {
    const repo = new FakeFileCenterFavoriteRepository();
    await expect(saveFavorites(repo, "", [{ path: "Docs", description: "" }], store)).rejects.toThrow(FileCenterError);
    expect(listFavorites(repo)).toEqual([]);
  });
});

describe("removeFavorite", () => {
  it("removes one favorite and reports an id that isn't there", async () => {
    const repo = new FakeFileCenterFavoriteRepository();
    const { saved } = await saveFavorites(repo, root, [{ path: "Docs", description: "" }, { path: "Movies", description: "" }], store);
    expect(removeFavorite(repo, saved[0].id)).toBe(true);
    expect(removeFavorite(repo, saved[0].id)).toBe(false);
    expect(listFavorites(repo).map((favorite) => favorite.path)).toEqual(["Movies"]);
  });
});

describe("favorite schemas", () => {
  it("trims descriptions and needs at least one folder", () => {
    expect(addFavoritesSchema.parse({ folders: [{ path: "Docs", description: "  x " }] })).toEqual({ folders: [{ path: "Docs", description: "x" }] });
    expect(addFavoritesSchema.safeParse({ folders: [] }).error?.issues[0]?.message).toBe("Select at least one folder.");
  });

  it("refuses an overlong description and a bad id", () => {
    const long = "x".repeat(FAVORITE_DESCRIPTION_MAX + 1);
    expect(addFavoritesSchema.safeParse({ folders: [{ path: "Docs", description: long }] }).success).toBe(false);
    expect(removeFavoriteSchema.safeParse({ id: 0 }).success).toBe(false);
    expect(removeFavoriteSchema.safeParse({ id: 3 }).success).toBe(true);
  });
});
