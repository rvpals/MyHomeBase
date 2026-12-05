// The Video Library's two folders. Both are `sys_module_settings` rows, so neither needs
// a migration; a missing row is "not set".
//
// - **Intake folder** (`IN_TAKE_FOLDER`): where source .mp4s are dropped. Its top level
//   is what the Intake screen lists.
// - **Library folder** (`VIDEO_LIBRARY_FOLDER`): where a filed video is moved to, laid
//   out by `library-layout.ts`, with screenshots under its `images/`.
//
// Set on the module's own Configuration screen, admin-only, like the Document Library's
// folder: both are paths on the server, and a wrong one moves real files somewhere.

import {
  listModuleSettingsFor,
  removeModuleSetting,
  saveModuleSettingsPartial,
  type ModuleSettingsRepository,
} from "@/lib/module-settings";
import { getModuleBySlug, type ModuleRepository } from "@/lib/modules";
import { normalizeWord, parseWordList, serializeWordList } from "@/lib/shared/word-tokens";
import type { VideoFolderCheck, VideoLibraryFileStore } from "./ports";
import { videoFolderSchema } from "./schema";

export const VIDEO_LIBRARY_MODULE_SLUG = "video-library";

export const VIDEO_LIBRARY_SETTING_KEYS = {
  intakeFolder: "intake_folder",
  libraryFolder: "video_library_folder",
  /**
   * Words the Keywords section stops ranking, comma-joined in one row — the Document
   * Library's `ignored_keywords`, for the same reasons (read and written whole; a
   * property of the library, not of whoever is looking).
   */
  ignoredKeywords: "ignored_keywords",
} as const;

/** The two folder settings — what `setVideoLibraryFolder` may write. */
export type VideoFolderKind = "intakeFolder" | "libraryFolder";

export interface VideoLibrarySettings {
  /** `""` = not set: the Intake screen says so and filing is refused. */
  intakeFolder: string;
  /** `""` = not set: filing, screenshots and playback are refused. */
  libraryFolder: string;
  /** Layered on top of the shared stopwords; never affects the search box. */
  ignoredKeywords: string[];
}

const FOLDER_DESCRIPTIONS: Record<VideoFolderKind, string> = {
  intakeFolder: "Folder the Video Library lists new .mp4 files from (IN_TAKE_FOLDER).",
  libraryFolder: "Folder the Video Library files videos into (VIDEO_LIBRARY_FOLDER).",
};

const FOLDER_NAMES: Record<VideoFolderKind, string> = {
  intakeFolder: "intake folder",
  libraryFolder: "library folder",
};

/** Reads the settings out of the module's rows, defaulting anything absent. Never throws. */
export function resolveVideoLibrarySettings(rows: { key: string; value: string }[]): VideoLibrarySettings {
  const byKey = new Map(rows.map((row) => [row.key, row.value]));
  return {
    intakeFolder: (byKey.get(VIDEO_LIBRARY_SETTING_KEYS.intakeFolder) ?? "").trim(),
    libraryFolder: (byKey.get(VIDEO_LIBRARY_SETTING_KEYS.libraryFolder) ?? "").trim(),
    ignoredKeywords: parseWordList(byKey.get(VIDEO_LIBRARY_SETTING_KEYS.ignoredKeywords) ?? ""),
  };
}

/**
 * Adds a word to the ignored list, or takes it off — the Keywords screen's ✕ and
 * "restore" buttons. The read-modify-write is here, not in the action, so two tabs
 * each sending one word cannot drop each other's. An empty list removes the row
 * (module-setting values are never blank). Returns the list as stored.
 */
export function setVideoKeywordIgnored(
  moduleRepo: ModuleRepository,
  settingsRepo: ModuleSettingsRepository,
  rawWord: string,
  ignore: boolean,
): string[] {
  const word = normalizeWord(rawWord);
  if (word === "") throw new Error(`"${rawWord}" isn't a word that can be ignored.`);
  const appModule = getModuleBySlug(moduleRepo, VIDEO_LIBRARY_MODULE_SLUG);
  if (!appModule) throw new Error("The Video Library module is not registered.");

  const current = resolveVideoLibrarySettings(listModuleSettingsFor(settingsRepo, appModule.id)).ignoredKeywords;
  const next = ignore ? (current.includes(word) ? current : [...current, word]) : current.filter((entry) => entry !== word);
  const value = serializeWordList(next);
  if (value === "") {
    removeModuleSetting(settingsRepo, appModule.id, VIDEO_LIBRARY_SETTING_KEYS.ignoredKeywords);
  } else {
    saveModuleSettingsPartial(settingsRepo, appModule.id, [
      {
        key: VIDEO_LIBRARY_SETTING_KEYS.ignoredKeywords,
        value,
        description: "Words the Video Library's Keywords section does not rank.",
      },
    ]);
  }
  return parseWordList(value);
}

/** The settings, looked up by slug. Defaults when the module is not registered. */
export function getVideoLibrarySettings(
  moduleRepo: ModuleRepository,
  settingsRepo: ModuleSettingsRepository,
): VideoLibrarySettings {
  const appModule = getModuleBySlug(moduleRepo, VIDEO_LIBRARY_MODULE_SLUG);
  if (!appModule) return resolveVideoLibrarySettings([]);
  return resolveVideoLibrarySettings(listModuleSettingsFor(settingsRepo, appModule.id));
}

/** What a folder check means, in words the Configuration screen can show. */
export function describeVideoFolderCheck(check: VideoFolderCheck): string {
  switch (check.kind) {
    case "ok":
      return `The server can read and write ${check.path}.`;
    case "not-configured":
      return "No folder is set.";
    case "missing":
      return `There is no folder at ${check.path}.`;
    case "not-a-directory":
      return `${check.path} is a file, not a folder.`;
    case "not-writable":
      return `The server cannot write to ${check.path} (${check.reason}). On a Synology, check the shared folder's permissions for the account the app runs as.`;
  }
}

/** Forward slashes, no trailing slash, lower-case — for comparing two paths only. */
function comparablePath(path: string): string {
  return path.trim().replace(/\\/g, "/").replace(/\/+$/, "").toLowerCase();
}

/**
 * Sets (or, with `""`, clears) one of the two folders.
 *
 * A non-empty path is checked with a probe write before it is saved — intake needs
 * write access too, because filing moves the file OUT of it. The two folders may not
 * be the same folder: filing moves a file from one to the other, and a folder that is
 * both would list its own filed videos as new ones.
 *
 * Changing a folder moves no file. Videos are recorded relative to the library folder,
 * so pointing it at a copy keeps every video playable.
 */
export async function setVideoLibraryFolder(
  moduleRepo: ModuleRepository,
  settingsRepo: ModuleSettingsRepository,
  store: Pick<VideoLibraryFileStore, "checkFolder">,
  kind: VideoFolderKind,
  rawPath: string,
): Promise<VideoLibrarySettings> {
  const value = videoFolderSchema.parse(rawPath);
  const appModule = getModuleBySlug(moduleRepo, VIDEO_LIBRARY_MODULE_SLUG);
  if (!appModule) throw new Error("The Video Library module is not registered.");
  const key = VIDEO_LIBRARY_SETTING_KEYS[kind];

  if (value === "") {
    removeModuleSetting(settingsRepo, appModule.id, key);
    return getVideoLibrarySettings(moduleRepo, settingsRepo);
  }

  const current = resolveVideoLibrarySettings(listModuleSettingsFor(settingsRepo, appModule.id));
  const other = kind === "intakeFolder" ? current.libraryFolder : current.intakeFolder;
  if (other !== "" && comparablePath(other) === comparablePath(value)) {
    throw new Error(
      `The ${FOLDER_NAMES[kind]} cannot be the same folder as the ${
        FOLDER_NAMES[kind === "intakeFolder" ? "libraryFolder" : "intakeFolder"]
      }.`,
    );
  }

  const check = await store.checkFolder(value);
  if (check.kind !== "ok") throw new Error(describeVideoFolderCheck(check));
  saveModuleSettingsPartial(settingsRepo, appModule.id, [
    { key, value, description: FOLDER_DESCRIPTIONS[kind] },
  ]);
  return getVideoLibrarySettings(moduleRepo, settingsRepo);
}
