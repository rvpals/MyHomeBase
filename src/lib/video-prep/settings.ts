// Type-only import: the admin's client-side control imports this file, and a value
// import of a barrel would drag server code into the browser bundle. The lookup that
// needs the repositories lives in `root.ts`.
import type { ModuleSetting } from "../module-settings";

// Video Library Preparation's one stored setting: the folder every input and output
// folder must sit inside (Min, 2026-12-22 — the same safety rule as the Camera Roll
// Sorter and File Center). Stored on the Tools module as a key/value row in
// sys_module_settings, so no table and no migration. Edited at Administration →
// Configuration → Application.

/** The module this setting belongs to — and the one whose access the actions check. */
export const VIDEO_PREP_MODULE_SLUG = "tools";

export const VIDEO_PREP_SETTING_KEYS = {
  root: "tools_video_prep_root",
} as const;

/**
 * The configured root, trimmed, or `""` when there isn't one.
 *
 * `""` means the tool is OFF: it copies and deletes video files, so with no root there is
 * nothing safe to confine a run to, and guessing one would hand every Tools user the
 * whole server.
 */
export function resolveVideoPrepRoot(settings: readonly ModuleSetting[]): string {
  const row = settings.find((setting) => setting.key === VIDEO_PREP_SETTING_KEYS.root);
  return row?.value.trim() ?? "";
}
