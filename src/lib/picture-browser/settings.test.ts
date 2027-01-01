import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { NodeFileCenterFileStore } from "@/lib/file-center";
import type { ModuleSetting, ModuleSettingEntry, ModuleSettingsRepository } from "@/lib/module-settings";
import type { ModuleRepository } from "@/lib/modules";
import {
  PICTURE_BROWSER_SETTING_KEYS,
  checkPictureBrowserRoot,
  effectivePictureBrowserRoot,
  getPictureBrowserSettings,
  pictureBrowserRootSchema,
  resolvePictureBrowserSettings,
  setPictureBrowserRoot,
} from "./settings";

const GALLERY_ID = 9;

/** Only the one lookup these use-cases make. */
function fakeModuleRepo(registered = true): ModuleRepository {
  return {
    getModuleBySlug: (slug: string) =>
      registered && slug === "picture-gallery" ? { id: GALLERY_ID, slug } : undefined,
  } as unknown as ModuleRepository;
}

/** An in-memory `sys_module_settings`, same replace-wholesale rule as the SQLite one. */
function fakeSettingsRepo(initial: ModuleSetting[] = []): ModuleSettingsRepository {
  let rows = [...initial];
  let nextId = 100;
  return {
    listByModuleId: (moduleId) => rows.filter((row) => row.moduleId === moduleId),
    listAll: () => [...rows],
    replaceForModule: (moduleId, entries: ModuleSettingEntry[]) => {
      rows = [
        ...rows.filter((row) => row.moduleId !== moduleId),
        ...entries.map((entry) => ({ id: nextId++, moduleId, ...entry })),
      ];
    },
  };
}

describe("resolvePictureBrowserSettings", () => {
  it("is unset when the module has no row", () => {
    expect(resolvePictureBrowserSettings([])).toEqual({ browseRoot: "" });
  });

  it("reads and trims a stored absolute path", () => {
    const rows = [{ key: PICTURE_BROWSER_SETTING_KEYS.browseRoot, value: "  //NAS_DS223/photo/Family  " }];
    expect(resolvePictureBrowserSettings(rows).browseRoot).toBe("//NAS_DS223/photo/Family");
  });

  it("treats a hand-edited relative path as unset rather than throwing", () => {
    const rows = [{ key: PICTURE_BROWSER_SETTING_KEYS.browseRoot, value: "photo/Family" }];
    expect(resolvePictureBrowserSettings(rows).browseRoot).toBe("");
  });
});

describe("pictureBrowserRootSchema", () => {
  it("accepts UNC, POSIX and drive-letter paths, and empty", () => {
    for (const value of ["//NAS_DS223/photo", "\\\\NAS_DS223\\photo", "/volume1/photo", "C:\\Photos", ""]) {
      expect(pictureBrowserRootSchema.safeParse(value).success).toBe(true);
    }
  });

  it("refuses a relative path", () => {
    const result = pictureBrowserRootSchema.safeParse("photo/Family");
    expect(result.success).toBe(false);
  });
});

describe("effectivePictureBrowserRoot", () => {
  it("prefers the stored folder", () => {
    expect(effectivePictureBrowserRoot("//NAS/photo/Family", "//NAS/photo")).toBe("//NAS/photo/Family");
  });

  it("falls back to the Journal archive when unset", () => {
    expect(effectivePictureBrowserRoot("", "//NAS/photo")).toBe("//NAS/photo");
  });

  it("is empty when neither is configured", () => {
    expect(effectivePictureBrowserRoot("", "")).toBe("");
  });
});

describe("setPictureBrowserRoot", () => {
  it("saves the folder and leaves the module's other settings alone", () => {
    const settings = fakeSettingsRepo([
      { id: 1, moduleId: GALLERY_ID, key: "culling_max_images", value: "500" },
    ]);
    const result = setPictureBrowserRoot(fakeModuleRepo(), settings, " //NAS/photo/Family ");

    expect(result.browseRoot).toBe("//NAS/photo/Family");
    expect(settings.listByModuleId(GALLERY_ID).map((row) => row.key).sort()).toEqual([
      "culling_max_images",
      PICTURE_BROWSER_SETTING_KEYS.browseRoot,
    ]);
  });

  it("clears the row when given an empty string", () => {
    const settings = fakeSettingsRepo();
    setPictureBrowserRoot(fakeModuleRepo(), settings, "//NAS/photo/Family");
    const result = setPictureBrowserRoot(fakeModuleRepo(), settings, "   ");

    expect(result.browseRoot).toBe("");
    expect(settings.listByModuleId(GALLERY_ID)).toEqual([]);
  });

  it("refuses a relative path and writes nothing", () => {
    const settings = fakeSettingsRepo();
    expect(() => setPictureBrowserRoot(fakeModuleRepo(), settings, "photo")).toThrow();
    expect(settings.listAll()).toEqual([]);
  });

  it("refuses when the module is not registered", () => {
    expect(() => setPictureBrowserRoot(fakeModuleRepo(false), fakeSettingsRepo(), "//NAS/photo")).toThrow(
      /not registered/,
    );
  });

  it("reads back as unset when the module is missing", () => {
    expect(getPictureBrowserSettings(fakeModuleRepo(false), fakeSettingsRepo()).browseRoot).toBe("");
  });
});

describe("checkPictureBrowserRoot", () => {
  const store = new NodeFileCenterFileStore();
  let root: string;

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), "picture-browser-test-"));
    await mkdir(path.join(root, "2026"));
    await mkdir(path.join(root, "@eaDir"));
    await writeFile(path.join(root, "beach.jpg"), "jpeg-bytes");
    await writeFile(path.join(root, "notes.txt"), "hello");
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it("counts what is directly inside a readable folder, skipping NAS housekeeping", async () => {
    expect(await checkPictureBrowserRoot(root, store)).toEqual({
      root,
      folderCount: 1,
      imageCount: 1,
      otherFileCount: 1,
    });
  });

  it("throws for a folder that does not exist", async () => {
    await expect(checkPictureBrowserRoot(path.join(root, "missing"), store)).rejects.toThrow();
  });

  it("throws for an empty candidate", async () => {
    await expect(checkPictureBrowserRoot("", store)).rejects.toThrow(/Enter a folder/);
  });
});
