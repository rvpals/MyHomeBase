// Type-only import: the admin's client-side control imports this file, and a value
// import of a barrel would drag server code into the browser bundle. The lookup that
// needs the repositories lives in `root.ts`.
import type { ModuleSetting } from "../module-settings";

// The Camera Roll Sorter's one stored setting: the folder every source and target must
// sit inside. Stored on the Tools module as a key/value row in sys_module_settings, the
// same mechanism as `tools_max_upload_bytes`, so no table and no migration. Edited at
// Administration → Configuration → Application.

/** The module this setting belongs to — and the one whose access the actions check. */
export const CAMERA_ROLL_MODULE_SLUG = "tools";

export const CAMERA_ROLL_SETTING_KEYS = {
  root: "tools_camera_roll_root",
} as const;

/**
 * The configured root, trimmed, or `""` when there isn't one.
 *
 * `""` means the tool is OFF: with no root there is nothing safe to confine a run to,
 * and guessing one (the filesystem root) would hand every Tools user the whole server.
 */
export function resolveCameraRollRoot(settings: readonly ModuleSetting[]): string {
  const row = settings.find((setting) => setting.key === CAMERA_ROLL_SETTING_KEYS.root);
  return row?.value.trim() ?? "";
}
