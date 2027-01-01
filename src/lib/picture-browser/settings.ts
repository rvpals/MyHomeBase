// Picture Gallery → Picture Browser's starting folder: the one folder on the NAS the
// browser opens on and can never walk above.
//
// Stored on the PICTURE GALLERY module as a `sys_module_settings` key/value row -- the
// same storage the Journal's `photo_root` and the culling ceiling use -- so adding it
// needed no migration.
//
// It governs the Picture Browser ONLY, deliberately. Home screen, Favorite photos,
// Albums, Magic List and Exhibitions all store paths relative to the Journal archive
// (`photo_root`), and a second root under them would silently break every saved
// album, favourite and index row. The browser stores nothing but its own folder
// favourites, so it is the one section that can start somewhere else.
//
// Empty means "not set", and the browser then starts from the Journal archive exactly
// as it did before this setting existed -- so an install upgrades with no change.

import path from "node:path";
import { z } from "zod";
import { listFolder, type FileCenterFileStore } from "@/lib/file-center";
import {
  listModuleSettingsFor,
  removeModuleSetting,
  saveModuleSettingsPartial,
  type ModuleSettingsRepository,
} from "@/lib/module-settings";
import { getModuleBySlug, type ModuleRepository } from "@/lib/modules";

/** The module this setting belongs to. */
export const PICTURE_GALLERY_MODULE_SLUG = "picture-gallery";

export const PICTURE_BROWSER_SETTING_KEYS = {
  /** The folder the Picture Browser starts from; absent = the Journal archive. */
  browseRoot: "picture_browser_root",
} as const;

export interface PictureBrowserSettings {
  /** The stored starting folder, trimmed; `""` when none is set. */
  browseRoot: string;
}

/**
 * Whether a path is absolute on either platform.
 *
 * Both checks, because the same stored value is read on the Windows laptop
 * (`\\NAS_DS223\photo`, `C:\Photos`) and on the NAS (`/volume1/photo`, `//NAS_DS223/photo`).
 * A relative path would resolve against the server's working directory, which is never
 * what an admin meant.
 */
function isAbsoluteAnywhere(value: string): boolean {
  return path.posix.isAbsolute(value) || path.win32.isAbsolute(value);
}

/**
 * The starting folder as the Configuration screen submits it. `""` is allowed and
 * means "clear it", which falls back to the Journal archive.
 */
export const pictureBrowserRootSchema = z
  .string()
  .trim()
  .max(1000, "That path is too long.")
  .refine((value) => value === "" || isAbsoluteAnywhere(value), {
    message: "Give the full path of the folder, e.g. //NAS_DS223/photo or \\\\NAS_DS223\\photo.",
  });

/**
 * Reads the setting out of the module's rows.
 *
 * Takes rows rather than a repository so it is testable without a database. Forgiving:
 * a hand-edited row that is not absolute is treated as unset rather than thrown on, so
 * the browser falls back to the archive instead of erroring on every load.
 */
export function resolvePictureBrowserSettings(
  rows: { key: string; value: string }[],
): PictureBrowserSettings {
  const raw = rows.find((row) => row.key === PICTURE_BROWSER_SETTING_KEYS.browseRoot)?.value ?? "";
  const trimmed = raw.trim();
  return { browseRoot: trimmed !== "" && isAbsoluteAnywhere(trimmed) ? trimmed : "" };
}

/** The Picture Gallery's browser settings, looked up by slug. Unset if the module is missing. */
export function getPictureBrowserSettings(
  moduleRepo: ModuleRepository,
  settingsRepo: ModuleSettingsRepository,
): PictureBrowserSettings {
  const appModule = getModuleBySlug(moduleRepo, PICTURE_GALLERY_MODULE_SLUG);
  if (!appModule) return resolvePictureBrowserSettings([]);
  return resolvePictureBrowserSettings(listModuleSettingsFor(settingsRepo, appModule.id));
}

/**
 * Which folder the browser actually starts from: the stored one, else the archive.
 *
 * @param stored The setting, `""` when unset.
 * @param archiveRoot The Journal archive (`photo_root`, else the environment), `""` when unset.
 * @returns The folder to confine the browser to; `""` when neither is configured.
 */
export function effectivePictureBrowserRoot(stored: string, archiveRoot: string): string {
  return stored.trim() !== "" ? stored.trim() : archiveRoot.trim();
}

/**
 * Sets, or with `""` clears, the starting folder.
 *
 * Clearing removes the row rather than storing an empty value: module-setting values
 * must be non-empty, and an absent row already means "unset" to the resolver.
 *
 * Does not check the folder exists -- `checkPictureBrowserRoot` does that, on the
 * admin's request. Saving a path the server cannot reach right now (the NAS asleep)
 * is a legitimate thing to do.
 */
export function setPictureBrowserRoot(
  moduleRepo: ModuleRepository,
  settingsRepo: ModuleSettingsRepository,
  rawValue: string,
): PictureBrowserSettings {
  const value = pictureBrowserRootSchema.parse(rawValue);
  const appModule = getModuleBySlug(moduleRepo, PICTURE_GALLERY_MODULE_SLUG);
  if (!appModule) throw new Error("The Picture Gallery module is not registered.");

  if (value === "") {
    removeModuleSetting(settingsRepo, appModule.id, PICTURE_BROWSER_SETTING_KEYS.browseRoot);
  } else {
    saveModuleSettingsPartial(settingsRepo, appModule.id, [
      {
        key: PICTURE_BROWSER_SETTING_KEYS.browseRoot,
        value,
        description: "The folder Picture Browser starts from; empty = the Journal's photo archive.",
      },
    ]);
  }

  return getPictureBrowserSettings(moduleRepo, settingsRepo);
}

export interface PictureBrowserRootCheck {
  /** The folder that was read. */
  root: string;
  /** Sub-folders directly inside it (hidden NAS housekeeping not counted). */
  folderCount: number;
  /** Image files directly inside it. */
  imageCount: number;
  /** Every other visible file directly inside it. */
  otherFileCount: number;
}

/**
 * Reads the top of a candidate folder, to prove the server can open it.
 *
 * Uses the same `listFolder` the browser itself calls, so a pass here means the browser
 * will open there. Throws (a `FileCenterError` or the file system's own error) when it
 * cannot -- the caller turns that into words on the screen.
 */
export async function checkPictureBrowserRoot(
  root: string,
  store: FileCenterFileStore,
): Promise<PictureBrowserRootCheck> {
  const candidate = pictureBrowserRootSchema.parse(root);
  if (candidate === "") throw new Error("Enter a folder to check.");

  const listing = await listFolder(candidate, "", store);
  const visible = listing.entries.filter((entry) => !entry.hidden);
  return {
    root: candidate,
    folderCount: visible.filter((entry) => entry.isFolder).length,
    imageCount: visible.filter((entry) => entry.kind === "image").length,
    otherFileCount: visible.filter((entry) => !entry.isFolder && entry.kind !== "image").length,
  };
}
