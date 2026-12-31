import { describe, expect, it } from "vitest";
import type { DashboardTexture, DashboardTextureItem } from "@/lib/dashboard-texture";
import type { ModuleTexture } from "@/lib/module-texture";
import { resolveAppTexture } from "./app-texture";
import { moduleTextureLayer } from "./module-layer";

// Characterization tests: these pin exactly what the fourteen module shells
// computed inline before `ModuleShell` (`textureVars` and `suppressesAppTexture`),
// fed through the real `resolveAppTexture` so each case is a state a shell can meet.

function appTexture(overrides: Partial<DashboardTexture> = {}): DashboardTexture {
  return {
    selectedId: 7,
    appWide: true,
    hasImage: true,
    opacity: 0.1,
    mode: "cover",
    blur: 0,
    updatedAt: "2026-09-27 10:00:00",
    ...overrides,
  };
}

function moduleTexture(overrides: Partial<ModuleTexture> = {}): ModuleTexture {
  return {
    moduleSlug: "tools",
    source: "inherit",
    textureId: undefined,
    hasImage: false,
    opacity: 0.2,
    mode: "tile",
    blur: 0,
    updatedAt: "2026-09-27 11:00:00",
    ...overrides,
  };
}

function libraryTexture(overrides: Partial<DashboardTextureItem> = {}): DashboardTextureItem {
  return {
    id: 4,
    name: "Linen",
    kind: "background",
    hasImage: true,
    opacity: 0.3,
    mode: "tile",
    blur: 5,
    updatedAt: "2026-09-28 09:00:00",
    ...overrides,
  };
}

/** The pair the shell derives, from the same three inputs a shell reads. */
function layerFor(module: ModuleTexture, library?: DashboardTextureItem, app = appTexture()) {
  return moduleTextureLayer(resolveAppTexture(app, module, library), module);
}

describe("moduleTextureLayer", () => {
  it("draws the module's own upload and stands the app layer down", () => {
    const layer = layerFor(moduleTexture({ source: "own", hasImage: true }));

    expect(layer.vars?.["--app-texture-image"]).toContain("/api/modules/tools/texture");
    expect(layer.suppressesAppTexture).toBe(true);
  });

  it("draws the chosen library picture and stands the app layer down", () => {
    const layer = layerFor(moduleTexture({ source: "library", textureId: 4 }), libraryTexture());

    expect(layer.vars?.["--app-texture-image"]).toContain("/api/dashboard/texture?id=4");
    expect(layer.suppressesAppTexture).toBe(true);
  });

  it("on `none`, emits no layer but still suppresses the app one", () => {
    const layer = layerFor(moduleTexture({ source: "none" }));

    expect(layer.vars).toBeUndefined();
    expect(layer.suppressesAppTexture).toBe(true);
  });

  it("on `inherit`, adds nothing and lets the app layer show through", () => {
    const layer = layerFor(moduleTexture({ source: "inherit" }));

    expect(layer).toEqual({ vars: undefined, suppressesAppTexture: false });
  });

  it("on a library pointer whose picture is gone, falls back to inherit", () => {
    const layer = layerFor(moduleTexture({ source: "library", textureId: 99 }), undefined);

    expect(layer).toEqual({ vars: undefined, suppressesAppTexture: false });
  });

  it("on `own` with no picture uploaded yet, falls back to inherit", () => {
    const layer = layerFor(moduleTexture({ source: "own", hasImage: false }));

    expect(layer).toEqual({ vars: undefined, suppressesAppTexture: false });
  });

  it("on `inherit` with no app-wide picture, still suppresses nothing", () => {
    const layer = layerFor(moduleTexture({ source: "inherit" }), undefined, appTexture({ appWide: false }));

    expect(layer).toEqual({ vars: undefined, suppressesAppTexture: false });
  });
});
