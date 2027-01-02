import { describe, expect, it } from "vitest";
import type { ModuleSetting, ModuleSettingsRepository } from "@/lib/module-settings";
import type { Module, ModuleRepository } from "@/lib/modules";
import {
  DEFAULT_WALKTHROUGH_QUALITY,
  WALKTHROUGH_QUALITY_KEYS,
  getWalkthroughQuality,
  resolveWalkthroughQuality,
  saveWalkthroughQuality,
  walkthroughFeatures,
  type WalkthroughModuleSlug,
} from "./index";

/** Picture Gallery (id 7) with some rows, and Video Library (id 9) with none. */
function fakes(seed: Record<string, string> = {}) {
  let stored: ModuleSetting[] = Object.entries(seed).map(([key, value], index) => ({ id: index + 1, moduleId: 7, key, value }));
  const ids: Record<string, number> = { "picture-gallery": 7, "video-library": 9 };
  const moduleRepo = {
    getModuleBySlug: (slug: string) => (ids[slug] === undefined ? undefined : ({ id: ids[slug], slug } as Module)),
  } as ModuleRepository;
  const settingsRepo: ModuleSettingsRepository = {
    listByModuleId: (moduleId) => stored.filter((row) => row.moduleId === moduleId).map((row) => ({ ...row })),
    listAll: () => stored.map((row) => ({ ...row })),
    replaceForModule: (moduleId, entries) => {
      stored = [
        ...stored.filter((row) => row.moduleId !== moduleId),
        ...entries.map((entry, index) => ({ id: 100 + index, moduleId, ...entry })),
      ];
    },
  };
  return { moduleRepo, settingsRepo, rows: () => stored };
}

describe("resolveWalkthroughQuality", () => {
  it("draws the defaults when nothing is saved", () => {
    expect(resolveWalkthroughQuality([])).toEqual(DEFAULT_WALKTHROUGH_QUALITY);
  });

  it("reads each saved choice, forgiving case and spaces", () => {
    expect(
      resolveWalkthroughQuality([
        { key: WALKTHROUGH_QUALITY_KEYS.screen, value: " Standard " },
        { key: WALKTHROUGH_QUALITY_KEYS.headset, value: "low" },
        { key: WALKTHROUGH_QUALITY_KEYS.headsetTurn, value: "smooth" },
      ]),
    ).toEqual({ screen: "standard", headset: "low", headsetTurn: "smooth" });
  });

  it("falls back per key when a row holds something that isn't a choice", () => {
    expect(
      resolveWalkthroughQuality([
        { key: WALKTHROUGH_QUALITY_KEYS.screen, value: "ultra" },
        { key: WALKTHROUGH_QUALITY_KEYS.headset, value: "low" },
      ]),
    ).toEqual({ ...DEFAULT_WALKTHROUGH_QUALITY, headset: "low" });
  });
});

describe("getWalkthroughQuality / saveWalkthroughQuality", () => {
  it("saves one module's setting without touching its other settings", () => {
    const { moduleRepo, settingsRepo, rows } = fakes({ photo_root: "//NAS/photos" });
    const saved = saveWalkthroughQuality(moduleRepo, settingsRepo, "picture-gallery", {
      screen: "standard",
      headset: "low",
      headsetTurn: "smooth",
    });
    expect(saved).toEqual({ screen: "standard", headset: "low", headsetTurn: "smooth" });
    expect(rows().find((row) => row.key === "photo_root")?.value).toBe("//NAS/photos");
    // The other walk-through keeps its own (the defaults).
    expect(getWalkthroughQuality(moduleRepo, settingsRepo, "video-library")).toEqual(DEFAULT_WALKTHROUGH_QUALITY);
  });

  it("refuses a level that isn't a choice, and saves nothing", () => {
    const { moduleRepo, settingsRepo, rows } = fakes();
    expect(() =>
      saveWalkthroughQuality(moduleRepo, settingsRepo, "video-library", {
        screen: "ultra" as never,
        headset: "standard",
        headsetTurn: "snap",
      }),
    ).toThrow(/Low, Standard or High/);
    expect(rows()).toEqual([]);
  });

  it("refuses a module with no walk-through", () => {
    const { moduleRepo, settingsRepo } = fakes();
    expect(() =>
      saveWalkthroughQuality(moduleRepo, settingsRepo, "documents" as WalkthroughModuleSlug, DEFAULT_WALKTHROUGH_QUALITY),
    ).toThrow(/no walk-through/);
  });

  it("reads the defaults for a module that isn't registered", () => {
    const moduleRepo = { getModuleBySlug: () => undefined } as unknown as ModuleRepository;
    const { settingsRepo } = fakes();
    expect(getWalkthroughQuality(moduleRepo, settingsRepo, "picture-gallery")).toEqual(DEFAULT_WALKTHROUGH_QUALITY);
  });
});

describe("walkthroughFeatures", () => {
  it("spends more at each level, and never costs a shadow map", () => {
    const low = walkthroughFeatures("low");
    const standard = walkthroughFeatures("standard");
    const high = walkthroughFeatures("high");
    expect(low).toMatchObject({ reflections: false, panelLights: false, pictureLights: false, surfaceDetail: false });
    expect(standard).toMatchObject({ reflections: true, panelLights: true, pictureLights: false, surfaceDetail: true });
    expect(high.pictureLights).toBe(true);
    expect(low.maxPixelRatio).toBeLessThan(standard.maxPixelRatio);
    expect(standard.maxPixelRatio).toBeLessThan(high.maxPixelRatio);
    expect(low.headsetResolution).toBeLessThan(standard.headsetResolution);
  });
});
