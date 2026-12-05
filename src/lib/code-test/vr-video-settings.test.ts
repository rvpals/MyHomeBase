import { describe, expect, it } from "vitest";
import type { VrVideoFileStore } from "./vr-video";
import {
  VR_VIDEO_ROOT_SETTING_KEY,
  resolveVrVideoRoot,
  saveVrVideoRoot,
  vrVideoStoreFrom,
  type VrVideoRootDeps,
} from "./vr-video-settings";

function storeOver(root: string, available: boolean): VrVideoFileStore {
  return {
    isRootAvailable: async () => available,
    listFolder: async () => ({ folders: [], files: [{ name: "a.mp4", bytes: 1 }, { name: "b.MP4", bytes: 1 }, { name: "c.txt", bytes: 1 }] }),
    statFile: async () => (root === "" ? undefined : { bytes: 1 }),
    read: async () => new Uint8Array(),
    openRange: async () => new ReadableStream(),
  };
}

function depsWith(stored: Record<string, string>, availableRoots: string[] = []) {
  const roots: string[] = [];
  const deps: VrVideoRootDeps = {
    settingsRepo: {
      listSettings: () => Object.entries(stored).map(([key, value]) => ({ key, value, description: "" })),
      setValue: (key, value) => {
        stored[key] = value;
      },
    },
    storeFor: (root) => {
      roots.push(root);
      return storeOver(root, availableRoots.includes(root));
    },
  };
  return { deps, stored, roots };
}

describe("resolveVrVideoRoot", () => {
  it("is the trimmed value, or blank when the row is missing", () => {
    expect(resolveVrVideoRoot([{ key: VR_VIDEO_ROOT_SETTING_KEY, value: "  /volume1/MEDIA/VIDEO " }])).toBe("/volume1/MEDIA/VIDEO");
    expect(resolveVrVideoRoot([])).toBe("");
  });
});

describe("vrVideoStoreFrom", () => {
  it("builds the store over the folder configured right now", () => {
    const { deps, stored, roots } = depsWith({ [VR_VIDEO_ROOT_SETTING_KEY]: "/a" });
    vrVideoStoreFrom(deps);
    stored[VR_VIDEO_ROOT_SETTING_KEY] = "/b";
    vrVideoStoreFrom(deps);
    expect(roots).toEqual(["/a", "/b"]);
  });
});

describe("saveVrVideoRoot", () => {
  it("saves a readable folder and counts its .mp4 files", async () => {
    const { deps, stored } = depsWith({}, ["/volume1/MEDIA/VIDEO"]);

    expect(await saveVrVideoRoot(deps, " /volume1/MEDIA/VIDEO ")).toEqual({ ok: true, root: "/volume1/MEDIA/VIDEO", mp4Count: 2 });
    expect(stored[VR_VIDEO_ROOT_SETTING_KEY]).toBe("/volume1/MEDIA/VIDEO");
  });

  it("saves blank as off without touching the filesystem", async () => {
    const { deps, stored, roots } = depsWith({ [VR_VIDEO_ROOT_SETTING_KEY]: "/old" });

    expect(await saveVrVideoRoot(deps, "   ")).toEqual({ ok: true, root: "" });
    expect(stored[VR_VIDEO_ROOT_SETTING_KEY]).toBe("");
    expect(roots).toEqual([]);
  });

  it("refuses a folder the server cannot open, and keeps the old value", async () => {
    const { deps, stored } = depsWith({ [VR_VIDEO_ROOT_SETTING_KEY]: "/old" });

    const result = await saveVrVideoRoot(deps, "/nope");
    expect(result.ok).toBe(false);
    expect(!result.ok && result.error).toMatch(/can't open \/nope/);
    expect(stored[VR_VIDEO_ROOT_SETTING_KEY]).toBe("/old");
  });

  it("refuses input that is not a sane path", async () => {
    const { deps } = depsWith({});
    expect((await saveVrVideoRoot(deps, 42)).ok).toBe(false);
    expect((await saveVrVideoRoot(deps, "/a\0b")).ok).toBe(false);
    expect((await saveVrVideoRoot(deps, "x".repeat(2000))).ok).toBe(false);
  });
});
