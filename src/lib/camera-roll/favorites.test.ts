import path from "node:path";
import { describe, expect, it } from "vitest";
import { browseCameraRollFolders } from "./browse";
import { FakeCameraRollFavoriteRepository, FakeCameraRollFileStore } from "./fakes";
import { addFavorite, listFavorites, removeFavorite } from "./favorites";
import { resolveWithinRoot } from "./paths";
import { cameraRollRunSchema } from "./schema";
import { resolveCameraRollRoot } from "./settings";

const ROOT = path.resolve("/nas/photo");

describe("favorites", () => {
  it("saves a folder inside the root once, and removes it", () => {
    const repo = new FakeCameraRollFavoriteRepository();
    const first = addFavorite(repo, ROOT, path.join(ROOT, "inbox"), 1);
    const again = addFavorite(repo, ROOT, path.join(ROOT, "inbox"), 2);
    expect(first.ok && again.ok && first.favorite.id === again.favorite.id).toBe(true);
    expect(listFavorites(repo)).toHaveLength(1);
    expect(removeFavorite(repo, listFavorites(repo)[0].id)).toBe(true);
    expect(removeFavorite(repo, 99)).toBe(false);
  });

  it("refuses a folder outside the root, or when there is no root", () => {
    const repo = new FakeCameraRollFavoriteRepository();
    expect(addFavorite(repo, ROOT, path.resolve("/etc"))).toEqual({ ok: false, error: expect.stringContaining("inside") });
    expect(addFavorite(repo, "", ROOT)).toEqual({ ok: false, error: expect.stringContaining("No root") });
    expect(listFavorites(repo)).toEqual([]);
  });
});

describe("resolveWithinRoot", () => {
  it("accepts the root and folders under it", () => {
    expect(resolveWithinRoot(ROOT, ROOT)).toBe(ROOT);
    expect(resolveWithinRoot(ROOT, path.join(ROOT, "a", "b"))).toBe(path.join(ROOT, "a", "b"));
  });

  it("rejects .. escapes, siblings that share a prefix, and a blank root", () => {
    expect(resolveWithinRoot(ROOT, path.join(ROOT, "..", "secret"))).toBeUndefined();
    expect(resolveWithinRoot(ROOT, `${ROOT}-other`)).toBeUndefined();
    expect(resolveWithinRoot("", ROOT)).toBeUndefined();
  });
});

describe("browseCameraRollFolders", () => {
  it("lists one level and stops Up at the root", async () => {
    const files = new FakeCameraRollFileStore();
    files.addFolder(path.join(ROOT, "2026", "Oct"));
    const atRoot = await browseCameraRollFolders(ROOT, "", files);
    expect(atRoot).toEqual({ path: ROOT, parent: null, folders: ["2026"] });
    const inside = await browseCameraRollFolders(ROOT, path.join(ROOT, "2026"), files);
    expect(inside.parent).toBe(ROOT);
  });

  it("opens the root for a path outside it, and refuses with no root", async () => {
    const files = new FakeCameraRollFileStore();
    files.addFolder(ROOT);
    expect((await browseCameraRollFolders(ROOT, path.resolve("/"), files)).path).toBe(ROOT);
    await expect(browseCameraRollFolders("", ROOT, files)).rejects.toThrow("No root");
  });
});

describe("cameraRollRunSchema", () => {
  it("defaults keepOriginals and the format", () => {
    expect(cameraRollRunSchema.parse({ sourcePath: "/a", targetPath: "/b" })).toEqual({
      sourcePath: "/a",
      targetPath: "/b",
      keepOriginals: true,
      nameFormat: "YYYYMMDD_HHMMSS",
      dryRun: false,
      verifyAfter: false,
    });
  });

  it("refuses verifying without keeping the originals", () => {
    const base = { sourcePath: "/a", targetPath: "/b", verifyAfter: true };
    expect(cameraRollRunSchema.safeParse({ ...base, keepOriginals: true }).success).toBe(true);
    const refused = cameraRollRunSchema.safeParse({ ...base, keepOriginals: false });
    expect(refused.success).toBe(false);
    expect(refused.error?.issues[0]?.message).toContain("needs the original files kept");
  });

  it("rejects blank folders and a bad format", () => {
    expect(cameraRollRunSchema.safeParse({ sourcePath: " ", targetPath: "/b" }).success).toBe(false);
    expect(cameraRollRunSchema.safeParse({ sourcePath: "/a", targetPath: "/b", nameFormat: "a/b" }).success).toBe(false);
  });
});

describe("resolveCameraRollRoot", () => {
  it("trims the row, and is blank without one", () => {
    expect(resolveCameraRollRoot([{ id: 1, moduleId: 1, key: "tools_camera_roll_root", value: " /nas " }])).toBe("/nas");
    expect(resolveCameraRollRoot([])).toBe("");
  });
});
