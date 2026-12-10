import { describe, expect, it } from "vitest";
import { collapseAllModules, resolveInitialExpanded } from "./collapse";
import { arrangeModules, buildFolders, folderExpandKey, folderOfModule, MODULE_FOLDERS, type ModuleFolderDefinition } from "./folders";
import { buildNavigationTree } from "./tree";

const MEDIA: ModuleFolderDefinition = {
  id: "media",
  label: "Media",
  iconSlot: "nav_folder_media",
  moduleSlugs: ["music", "gallery", "video"],
};

const mod = (slug: string) => ({ slug });

describe("buildFolders", () => {
  it("keeps only the reachable members, in the module order", () => {
    const [folder] = buildFolders([MEDIA], ["journal", "video", "music"]);
    expect(folder.moduleSlugs).toEqual(["video", "music"]);
    expect(folder.label).toBe("Media");
  });

  it("drops a folder with no reachable member", () => {
    expect(buildFolders([MEDIA], ["journal", "tools"])).toEqual([]);
  });

  it("gives a module named by two folders to the first", () => {
    const other: ModuleFolderDefinition = { ...MEDIA, id: "other", moduleSlugs: ["music", "tools"] };
    const folders = buildFolders([MEDIA, other], ["music", "tools"]);
    expect(folders.map((folder) => [folder.id, folder.moduleSlugs])).toEqual([
      ["media", ["music"]],
      ["other", ["tools"]],
    ]);
  });
});

describe("arrangeModules", () => {
  const folders = buildFolders([MEDIA], ["journal", "music", "tools", "gallery", "video"]);

  it("puts the folder where its first member was, members in order inside it", () => {
    const entries = arrangeModules(["journal", "music", "tools", "gallery", "video"].map(mod), folders);
    expect(
      entries.map((entry) =>
        entry.kind === "module" ? entry.module.slug : `${entry.folder.id}[${entry.modules.map((m) => m.slug).join(",")}]`,
      ),
    ).toEqual(["journal", "media[music,gallery,video]", "tools"]);
  });

  it("leaves a list untouched with no folders", () => {
    const entries = arrangeModules(["journal", "music"].map(mod), undefined);
    expect(entries.every((entry) => entry.kind === "module")).toBe(true);
    expect(entries).toHaveLength(2);
  });

  it("skips a folder none of whose members is in the list", () => {
    expect(arrangeModules([mod("journal")], folders)).toEqual([{ kind: "module", module: { slug: "journal" } }]);
  });
});

describe("folderOfModule", () => {
  const folders = buildFolders([MEDIA], ["music"]);
  it("finds the folder holding a module", () => {
    expect(folderOfModule(folders, "music")?.id).toBe("media");
  });
  it("returns undefined for a module in no folder, or no module", () => {
    expect(folderOfModule(folders, "journal")).toBeUndefined();
    expect(folderOfModule(folders, undefined)).toBeUndefined();
  });
});

describe("expanded set with folders", () => {
  const folders = buildFolders([MEDIA], ["music", "journal"]);

  it("opens the active module's folder on first paint", () => {
    const expanded = resolveInitialExpanded(new Set(), "music", folders);
    expect([...expanded].sort()).toEqual([folderExpandKey("media"), "music"].sort());
  });

  it("opens no folder for a module outside one", () => {
    expect([...resolveInitialExpanded(new Set(), "journal", folders)]).toEqual(["journal"]);
  });

  it("collapse-all keeps the active module's folder open", () => {
    expect(collapseAllModules("music", folders).has(folderExpandKey("media"))).toBe(true);
    expect(collapseAllModules(undefined, folders).size).toBe(0);
  });
});

describe("buildNavigationTree with folders", () => {
  it("cuts each declared folder to the reader's modules", () => {
    const tree = buildNavigationTree(
      [{ slug: "video-library", shortName: "Video", icon: "film" }],
      { sectionsFor: () => [] },
      MODULE_FOLDERS,
    );
    expect(tree.folders?.map((folder) => [folder.id, folder.moduleSlugs])).toEqual([["media-center", ["video-library"]]]);
    expect(tree.modules.map((appModule) => appModule.slug)).toEqual(["video-library"]);
  });
});
