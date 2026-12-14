import { describe, expect, it } from "vitest";
import type { ModuleSettingsRepository } from "@/lib/module-settings";
import type { ModuleSetting } from "@/lib/module-settings";
import {
  TAXONOMY_CHIP_SETTING_KEYS,
  getTaxonomyChipStyles,
  resolveTaxonomyChipStyles,
  saveTaxonomyChipStyles,
  type TaxonomyChipStyle,
} from "./styles";

// Hand-written fake, same shape as module-settings.test.ts.
function fakeRepo(seed: ModuleSetting[]): ModuleSettingsRepository {
  let state = [...seed];
  let nextId = state.reduce((max, setting) => Math.max(max, setting.id), 0) + 1;
  return {
    listByModuleId: (moduleId) => state.filter((setting) => setting.moduleId === moduleId),
    listAll: () => [...state],
    replaceForModule(moduleId, entries) {
      state = state.filter((setting) => setting.moduleId !== moduleId);
      for (const entry of entries) state.push({ id: nextId++, moduleId, ...entry });
    },
  };
}

describe("resolveTaxonomyChipStyles", () => {
  it("defaults both to classic when no rows exist", () => {
    expect(resolveTaxonomyChipStyles([])).toEqual({ category: "classic", tag: "classic" });
  });

  it("reads each key independently", () => {
    expect(
      resolveTaxonomyChipStyles([
        { key: TAXONOMY_CHIP_SETTING_KEYS.category, value: "icon" },
        { key: TAXONOMY_CHIP_SETTING_KEYS.tag, value: "tinted" },
      ]),
    ).toEqual({ category: "icon", tag: "tinted" });
  });

  it("falls back to classic for an unknown stored value", () => {
    expect(
      resolveTaxonomyChipStyles([{ key: TAXONOMY_CHIP_SETTING_KEYS.tag, value: "neon" }]),
    ).toEqual({ category: "classic", tag: "classic" });
  });
});

describe("saveTaxonomyChipStyles", () => {
  const other: ModuleSetting = { id: 1, moduleId: 7, key: "api_key", value: "abc" };

  it("saves both styles and keeps the module's other settings", () => {
    const repo = fakeRepo([other]);
    const result = saveTaxonomyChipStyles(repo, 7, { category: "stamp", tag: "quiet" });
    expect(result).toEqual({ category: "stamp", tag: "quiet" });
    expect(repo.listByModuleId(7).find((setting) => setting.key === "api_key")?.value).toBe("abc");
  });

  it("overwrites an earlier choice", () => {
    const repo = fakeRepo([]);
    saveTaxonomyChipStyles(repo, 7, { category: "stamp", tag: "quiet" });
    saveTaxonomyChipStyles(repo, 7, { category: "classic", tag: "icon" });
    expect(getTaxonomyChipStyles(repo, 7)).toEqual({ category: "classic", tag: "icon" });
    expect(repo.listByModuleId(7)).toHaveLength(2);
  });

  it("rejects an unknown style and writes nothing", () => {
    const repo = fakeRepo([other]);
    expect(() =>
      saveTaxonomyChipStyles(repo, 7, { category: "neon" as TaxonomyChipStyle, tag: "classic" }),
    ).toThrow();
    expect(repo.listByModuleId(7)).toEqual([other]);
  });
});
