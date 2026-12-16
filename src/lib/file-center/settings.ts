// Type-only import: the admin's client-side control imports this file, and a value
// import of a barrel would drag server code into the browser bundle. The lookup that
// needs the repositories lives in `root.ts`.
import type { ModuleSetting } from "../module-settings";

// File Center's one stored setting: the folder it may work inside. Stored on the Tools
// module as a key/value row in sys_module_settings, the same mechanism as
// `tools_camera_roll_root`, so no table and no migration. Edited at Administration →
// Configuration → Application.

/** The module this setting belongs to — and the one whose access the actions check. */
export const FILE_CENTER_MODULE_SLUG = "tools";

export const FILE_CENTER_SETTING_KEYS = {
  root: "tools_file_center_root",
} as const;

/**
 * The configured root, trimmed, or `""` when there isn't one.
 *
 * `""` means File Center is OFF. It copies, moves and deletes files, so with no root
 * there is nothing safe to confine it to, and guessing one (the filesystem root) would
 * hand every Tools user the whole server.
 */
export function resolveFileCenterRoot(settings: readonly ModuleSetting[]): string {
  const row = settings.find((setting) => setting.key === FILE_CENTER_SETTING_KEYS.root);
  return row?.value.trim() ?? "";
}
