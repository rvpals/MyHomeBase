// What a module shell does with a resolved texture: draw its own layer, stand the
// app-wide one down, or leave the app-wide one showing through.
//
// Was hand-written in every one of the fourteen module shells — two lines each, but
// two lines of precedence logic sitting in presentation, and the place a fifteenth
// shell would most easily get subtly wrong. `ModuleShell` now calls this once.

import type { ModuleTexture } from "@/lib/module-texture";
import type { ResolvedAppTexture } from "./types";

export interface ModuleTextureLayer {
  /**
   * The custom properties for the module's own layer, or `undefined` when the module
   * draws nothing of its own. Set on the wrapper `<div data-app-texture>`.
   */
  vars?: Record<string, string>;
  /**
   * Whether the wrapper carries `data-app-texture-override`, which stops the app-wide
   * layer the protected layout drew from showing through (see
   * `[data-app-texture]:has([data-app-texture-override])` in globals.css).
   *
   * True for the module's own picture, and **also for `none`**: that mode means
   * "plain paper here", so it has to cancel the inherited layer while emitting none
   * of its own. False for `inherit`, and for a library pointer whose picture is gone
   * — both of which let the app-wide layer show.
   */
  suppressesAppTexture: boolean;
}

/**
 * The module shell's half of the texture decision, given what `resolveAppTexture`
 * chose and the module's own row.
 *
 * Only a `"module"` result is the module's to draw. An `"app"` result is drawn by
 * the layout already, so the shell adds nothing; a `"none"` result suppresses the
 * app layer only when the module asked for `none` — a module that merely inherits
 * an app-wide nothing has nothing to suppress.
 */
export function moduleTextureLayer(
  resolved: ResolvedAppTexture,
  moduleTexture: ModuleTexture,
): ModuleTextureLayer {
  const ownLayer = resolved.source === "module";
  return {
    vars: ownLayer ? resolved.vars : undefined,
    suppressesAppTexture: ownLayer || moduleTexture.source === "none",
  };
}
