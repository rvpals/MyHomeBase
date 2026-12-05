import { describe, expect, it } from "vitest";
import type { ModuleSetting, ModuleSettingsRepository } from "@/lib/module-settings";
import type { Module, ModuleRepository } from "@/lib/modules";
import {
  describeVideoFolderCheck,
  resolveVideoLibrarySettings,
  setVideoKeywordIgnored,
  setVideoLibraryFolder,
  VIDEO_LIBRARY_SETTING_KEYS,
} from "./settings";
import { FakeVideoLibraryFileStore } from "./test-fakes";

function settingsFakes(seed: Record<string, string> = {}) {
  const MODULE_ID = 15;
  let stored: ModuleSetting[] = Object.entries(seed).map(([key, value], index) => ({
    id: index + 1,
    moduleId: MODULE_ID,
    key,
    value,
  }));
  const moduleRepo = {
    getModuleBySlug: (slug: string) => (slug === "video-library" ? ({ id: MODULE_ID, slug } as Module) : undefined),
  } as ModuleRepository;
  const settingsRepo: ModuleSettingsRepository = {
    listByModuleId: () => stored.map((row) => ({ ...row })),
    listAll: () => stored.map((row) => ({ ...row })),
    replaceForModule: (_moduleId, entries) => {
      stored = entries.map((entry, index) => ({ id: index + 1, moduleId: MODULE_ID, ...entry }));
    },
  };
  return { moduleRepo, settingsRepo, keys: () => stored.map((row) => row.key) };
}

describe("resolveVideoLibrarySettings", () => {
  it("reads and trims both folders, blank when unset", () => {
    expect(
      resolveVideoLibrarySettings([
        { key: "intake_folder", value: " //NAS/INTAKE " },
        { key: "video_library_folder", value: "//NAS/VIDEO" },
      ]),
    ).toEqual({ intakeFolder: "//NAS/INTAKE", libraryFolder: "//NAS/VIDEO", ignoredKeywords: [] });
    expect(resolveVideoLibrarySettings([])).toEqual({ intakeFolder: "", libraryFolder: "", ignoredKeywords: [] });
  });

  it("reads the ignored keywords, normalising a hand-edited row", () => {
    expect(
      resolveVideoLibrarySettings([{ key: "ignored_keywords", value: " Beach ,beach,,studio" }]).ignoredKeywords,
    ).toEqual(["beach", "studio"]);
  });
});

describe("setVideoKeywordIgnored", () => {
  it("adds a word once, removes it, and drops the row when the list empties", () => {
    const { moduleRepo, settingsRepo, keys } = settingsFakes();
    expect(setVideoKeywordIgnored(moduleRepo, settingsRepo, "Beach", true)).toEqual(["beach"]);
    expect(setVideoKeywordIgnored(moduleRepo, settingsRepo, "beach", true)).toEqual(["beach"]);
    expect(setVideoKeywordIgnored(moduleRepo, settingsRepo, "beach", false)).toEqual([]);
    expect(keys()).not.toContain("ignored_keywords");
  });

  it("refuses something that is not a word", () => {
    const { moduleRepo, settingsRepo } = settingsFakes();
    expect(() => setVideoKeywordIgnored(moduleRepo, settingsRepo, "  ", true)).toThrow("isn't a word");
  });
});

describe("setVideoLibraryFolder", () => {
  it("saves a folder that passes the check, and clears it with a blank", async () => {
    const { moduleRepo, settingsRepo, keys } = settingsFakes();
    const store = new FakeVideoLibraryFileStore();
    const saved = await setVideoLibraryFolder(moduleRepo, settingsRepo, store, "intakeFolder", "//NAS/INTAKE");
    expect(saved.intakeFolder).toBe("//NAS/INTAKE");
    expect(keys()).toContain(VIDEO_LIBRARY_SETTING_KEYS.intakeFolder);

    const cleared = await setVideoLibraryFolder(moduleRepo, settingsRepo, store, "intakeFolder", "");
    expect(cleared.intakeFolder).toBe("");
    expect(keys()).not.toContain(VIDEO_LIBRARY_SETTING_KEYS.intakeFolder);
  });

  it("refuses a folder that fails the check, and keeps the old value", async () => {
    const { moduleRepo, settingsRepo } = settingsFakes({ video_library_folder: "//NAS/VIDEO" });
    await expect(
      setVideoLibraryFolder(moduleRepo, settingsRepo, new FakeVideoLibraryFileStore(), "libraryFolder", "//NAS/missing"),
    ).rejects.toThrow("There is no folder at //NAS/missing.");
    expect(resolveVideoLibrarySettings(settingsRepo.listAll()).libraryFolder).toBe("//NAS/VIDEO");
  });

  it("refuses making the two folders the same folder, however it is spelled", async () => {
    const { moduleRepo, settingsRepo } = settingsFakes({ video_library_folder: "//NAS/VIDEO" });
    await expect(
      setVideoLibraryFolder(moduleRepo, settingsRepo, new FakeVideoLibraryFileStore(), "intakeFolder", "\\\\nas\\video\\"),
    ).rejects.toThrow("cannot be the same folder");
  });

  it("refuses when the module is not registered", async () => {
    const missing = { getModuleBySlug: () => undefined } as unknown as ModuleRepository;
    const { settingsRepo } = settingsFakes();
    await expect(
      setVideoLibraryFolder(missing, settingsRepo, new FakeVideoLibraryFileStore(), "intakeFolder", "//NAS/X"),
    ).rejects.toThrow("not registered");
  });
});

describe("describeVideoFolderCheck", () => {
  it("names the folder and the reason", () => {
    expect(describeVideoFolderCheck({ kind: "not-writable", path: "/x", reason: "EACCES" })).toContain("EACCES");
    expect(describeVideoFolderCheck({ kind: "not-configured" })).toBe("No folder is set.");
  });
});
