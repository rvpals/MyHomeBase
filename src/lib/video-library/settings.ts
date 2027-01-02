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
import {
  FFMPEG_PATH_MAX,
  DEFAULT_AUTOPILOT_PAUSE_SECONDS,
  DEFAULT_INTAKE_QUEUE_LIMIT,
  MAX_AUTOPILOT_PAUSE_SECONDS,
  MAX_INTAKE_QUEUE_LIMIT,
  MIN_AUTOPILOT_PAUSE_SECONDS,
  MIN_INTAKE_QUEUE_LIMIT,
  autopilotPauseSchema,
  intakeQueueLimitSchema,
} from "./intake-queue";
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
  /**
   * "Resume video when playing again" (migration 0201's feature): `on` / `off`. No row
   * means on. Household-wide and admin-only, like the folders (Min, 2026-12-07).
   */
  resumePlayback: "resume_playback",
  /**
   * "Show note on bookmark when playing bookmarked video" (migration 0203's feature):
   * `on` / `off`, no row means on. Household-wide and admin-only, like resume.
   */
  showBookmarkNote: "show_bookmark_note",
  /**
   * "Erase source folder after intake" (Min, 2026-12-15): `on` / `off`. No row means
   * OFF — unlike the others, it leads to deleting files, so nobody meets it unasked.
   */
  eraseSourceFolder: "erase_source_folder",
  /**
   * "Automatic Delete source folder after intake is completed." (Min, 2026-12-21):
   * `on` / `off`, no row means OFF. On, a filed metadata folder is erased with no prompt
   * at all — single intake and queue alike. Works on its own: it does not need
   * `eraseSourceFolder` on as well.
   */
  autoEraseSourceFolder: "auto_erase_source_folder",
  /**
   * The intake queue's limit (Min, 2026-12-17): how many videos it holds at once. A whole
   * number; no row, or one out of range, means `DEFAULT_INTAKE_QUEUE_LIMIT`.
   */
  intakeQueueLimit: "intake_queue_limit",
  /**
   * Intake Autopilot's pause before each video is filed, in seconds (Min, 2026-12-22).
   * No row, or one out of range, means `DEFAULT_AUTOPILOT_PAUSE_SECONDS`.
   */
  autopilotPauseSeconds: "intake_autopilot_pause_seconds",
  /**
   * The ffmpeg program "Autopilot on server" grabs frames with (Min, 2026-12-22), by full
   * path. No row means find it (`ffmpeg-frame-grabber.ts` → FFMPEG_CANDIDATES).
   */
  ffmpegPath: "ffmpeg_path",
  /**
   * "Check for duplicate video ID before saving" (Min, 2026-12-27): `on` / `off`, no row
   * means ON. On, the New Video form warns as soon as intake has parsed an ID another
   * video already holds — and again when the ID is typed over — instead of only at Save.
   */
  checkDuplicateVideoId: "check_duplicate_video_id",
  /**
   * "Autoplay when preview video file" (Min, 2027-01-01): `on` / `off`, no row means OFF.
   * On, the ▶ preview on Intake → Short videos starts playing as soon as it opens.
   */
  previewAutoplay: "preview_autoplay",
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
  /**
   * Whether the player remembers where each reader stopped and Play offers to resume.
   * Off: no prompt, no resume marks, nothing new saved — saved spots are kept, hidden,
   * and come back when it is turned on again.
   */
  resumePlayback: boolean;
  /** Whether opening a bookmark shows its note over the picture for a few seconds. */
  showBookmarkNote: boolean;
  /**
   * Whether filing from a metadata folder ends by offering to erase that folder, with
   * whatever is left in it. Off: no prompt, nothing is erased.
   */
  eraseSourceFolder: boolean;
  /**
   * Whether a filed metadata folder is erased automatically, with no prompt — single
   * intake and queue alike. Overrides `eraseSourceFolder`'s question when on.
   */
  autoEraseSourceFolder: boolean;
  /** How many videos the intake queue holds at once. */
  intakeQueueLimit: number;
  /** Intake Autopilot's pause before each video is filed, in seconds. */
  autopilotPauseSeconds: number;
  /** The ffmpeg program for "Autopilot on server"; `""` = find it. */
  ffmpegPath: string;
  /** Whether the New Video form warns early about a video ID already in the library. */
  checkDuplicateVideoId: boolean;
  /** Whether an intake file's ▶ preview starts playing as soon as it opens. */
  previewAutoplay: boolean;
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
    // On unless the row says off: a hand-edited "OFF " still counts.
    resumePlayback: isSwitchOn(byKey.get(VIDEO_LIBRARY_SETTING_KEYS.resumePlayback)),
    showBookmarkNote: isSwitchOn(byKey.get(VIDEO_LIBRARY_SETTING_KEYS.showBookmarkNote)),
    // Off unless the row says on: it leads to erasing files.
    eraseSourceFolder: isSwitchOn(byKey.get(VIDEO_LIBRARY_SETTING_KEYS.eraseSourceFolder), "off"),
    autoEraseSourceFolder: isSwitchOn(byKey.get(VIDEO_LIBRARY_SETTING_KEYS.autoEraseSourceFolder), "off"),
    intakeQueueLimit: resolveIntakeQueueLimit(byKey.get(VIDEO_LIBRARY_SETTING_KEYS.intakeQueueLimit)),
    autopilotPauseSeconds: resolveAutopilotPause(byKey.get(VIDEO_LIBRARY_SETTING_KEYS.autopilotPauseSeconds)),
    ffmpegPath: (byKey.get(VIDEO_LIBRARY_SETTING_KEYS.ffmpegPath) ?? "").trim(),
    checkDuplicateVideoId: isSwitchOn(byKey.get(VIDEO_LIBRARY_SETTING_KEYS.checkDuplicateVideoId)),
    // Off unless the row says on (Min's default).
    previewAutoplay: isSwitchOn(byKey.get(VIDEO_LIBRARY_SETTING_KEYS.previewAutoplay), "off"),
  };
}

/**
 * Sets (or, with `""`, clears — back to finding it) the ffmpeg program's full path.
 * Whether it runs is Configuration's Test button, not a condition of saving.
 */
export function setVideoFfmpegPath(
  moduleRepo: ModuleRepository,
  settingsRepo: ModuleSettingsRepository,
  rawPath: unknown,
): VideoLibrarySettings {
  if (typeof rawPath !== "string") throw new Error("The ffmpeg path must be text.");
  const value = rawPath.trim();
  if (value.length > FFMPEG_PATH_MAX) throw new Error(`The ffmpeg path can be at most ${FFMPEG_PATH_MAX} characters.`);
  if (/[\r\n\0]/.test(value)) throw new Error("The ffmpeg path must be one line.");
  const appModule = getModuleBySlug(moduleRepo, VIDEO_LIBRARY_MODULE_SLUG);
  if (!appModule) throw new Error("The Video Library module is not registered.");
  if (value === "") {
    removeModuleSetting(settingsRepo, appModule.id, VIDEO_LIBRARY_SETTING_KEYS.ffmpegPath);
  } else {
    saveModuleSettingsPartial(settingsRepo, appModule.id, [
      {
        key: VIDEO_LIBRARY_SETTING_KEYS.ffmpegPath,
        value,
        description: "Full path of the ffmpeg program the Video Library's Autopilot on server grabs frames with (found automatically when unset).",
      },
    ]);
  }
  return getVideoLibrarySettings(moduleRepo, settingsRepo);
}

/** The stored pause, or the default when it is missing or out of range (a hand-edited row). */
function resolveAutopilotPause(value: string | undefined): number {
  if (value === undefined || value.trim() === "") return DEFAULT_AUTOPILOT_PAUSE_SECONDS;
  const parsed = autopilotPauseSchema.safeParse(value.trim());
  return parsed.success ? parsed.data : DEFAULT_AUTOPILOT_PAUSE_SECONDS;
}

/** Sets Intake Autopilot's pause, in seconds. Returns the settings as stored. */
export function setVideoAutopilotPause(
  moduleRepo: ModuleRepository,
  settingsRepo: ModuleSettingsRepository,
  rawSeconds: unknown,
): VideoLibrarySettings {
  if (typeof rawSeconds === "string" && rawSeconds.trim() === "") throw new Error("Type the autopilot pause in seconds.");
  const seconds = autopilotPauseSchema.parse(rawSeconds);
  const appModule = getModuleBySlug(moduleRepo, VIDEO_LIBRARY_MODULE_SLUG);
  if (!appModule) throw new Error("The Video Library module is not registered.");
  saveModuleSettingsPartial(settingsRepo, appModule.id, [
    {
      key: VIDEO_LIBRARY_SETTING_KEYS.autopilotPauseSeconds,
      value: String(seconds),
      description: `Seconds the Video Library intake Autopilot pauses before filing each video (${MIN_AUTOPILOT_PAUSE_SECONDS}-${MAX_AUTOPILOT_PAUSE_SECONDS}; ${DEFAULT_AUTOPILOT_PAUSE_SECONDS} when unset).`,
    },
  ]);
  return getVideoLibrarySettings(moduleRepo, settingsRepo);
}

/** The stored limit, or the default when it is missing or out of range (a hand-edited row). */
function resolveIntakeQueueLimit(value: string | undefined): number {
  if (value === undefined || value.trim() === "") return DEFAULT_INTAKE_QUEUE_LIMIT;
  const parsed = intakeQueueLimitSchema.safeParse(value.trim());
  return parsed.success ? parsed.data : DEFAULT_INTAKE_QUEUE_LIMIT;
}

/** Sets the intake queue's limit. Returns the settings as stored. */
export function setVideoIntakeQueueLimit(
  moduleRepo: ModuleRepository,
  settingsRepo: ModuleSettingsRepository,
  rawLimit: unknown,
): VideoLibrarySettings {
  const limit = intakeQueueLimitSchema.parse(rawLimit);
  const appModule = getModuleBySlug(moduleRepo, VIDEO_LIBRARY_MODULE_SLUG);
  if (!appModule) throw new Error("The Video Library module is not registered.");
  saveModuleSettingsPartial(settingsRepo, appModule.id, [
    {
      key: VIDEO_LIBRARY_SETTING_KEYS.intakeQueueLimit,
      value: String(limit),
      description: `How many videos the Video Library intake queue holds at once (${MIN_INTAKE_QUEUE_LIMIT}-${MAX_INTAKE_QUEUE_LIMIT}; ${DEFAULT_INTAKE_QUEUE_LIMIT} when unset).`,
    },
  ]);
  return getVideoLibrarySettings(moduleRepo, settingsRepo);
}

/** An on/off row: on unless it says off. A missing row is `whenMissing` (on by default). */
function isSwitchOn(value: string | undefined, whenMissing: "on" | "off" = "on"): boolean {
  return (value ?? whenMissing).trim().toLowerCase() !== "off";
}

/** The module's on/off switches, each a `sys_module_settings` row. */
export type VideoLibrarySwitch =
  | "resumePlayback"
  | "showBookmarkNote"
  | "eraseSourceFolder"
  | "autoEraseSourceFolder"
  | "checkDuplicateVideoId"
  | "previewAutoplay";

const SWITCH_DESCRIPTIONS: Record<VideoLibrarySwitch, string> = {
  resumePlayback: "Whether the Video Library offers to resume a video where each reader stopped (on/off).",
  showBookmarkNote: "Whether opening a Video Library bookmark shows its note over the picture for a few seconds (on/off).",
  eraseSourceFolder: "Whether filing from a metadata folder offers to erase that folder afterwards (on/off; off when unset).",
  autoEraseSourceFolder:
    "Whether filing from a metadata folder erases that folder automatically, with no prompt (on/off; off when unset).",
  checkDuplicateVideoId:
    "Whether the Video Library's New Video form warns, before saving, that its video ID is already in the library (on/off; on when unset).",
  previewAutoplay:
    "Whether a Video Library intake file's preview starts playing as soon as it opens (on/off; off when unset).",
};

/**
 * Whether a filed metadata folder may be erased at all: either erase switch is on. The
 * erase action and the CLI refuse otherwise.
 */
export function isIntakeFolderEraseAllowed(settings: Pick<VideoLibrarySettings, "eraseSourceFolder" | "autoEraseSourceFolder">): boolean {
  return settings.eraseSourceFolder || settings.autoEraseSourceFolder;
}

/** Turns one of the module's switches on or off. Returns the settings as stored. */
export function setVideoLibrarySwitch(
  moduleRepo: ModuleRepository,
  settingsRepo: ModuleSettingsRepository,
  name: VideoLibrarySwitch,
  enabled: boolean,
): VideoLibrarySettings {
  if (typeof enabled !== "boolean") throw new Error("A switch is either on or off.");
  if (!(name in SWITCH_DESCRIPTIONS)) throw new Error(`There is no setting called "${name}".`);
  const appModule = getModuleBySlug(moduleRepo, VIDEO_LIBRARY_MODULE_SLUG);
  if (!appModule) throw new Error("The Video Library module is not registered.");
  saveModuleSettingsPartial(settingsRepo, appModule.id, [
    { key: VIDEO_LIBRARY_SETTING_KEYS[name], value: enabled ? "on" : "off", description: SWITCH_DESCRIPTIONS[name] },
  ]);
  return getVideoLibrarySettings(moduleRepo, settingsRepo);
}

/** Turns "Resume video when playing again" on or off. Returns the settings as stored. */
export function setVideoResumePlayback(
  moduleRepo: ModuleRepository,
  settingsRepo: ModuleSettingsRepository,
  enabled: boolean,
): VideoLibrarySettings {
  return setVideoLibrarySwitch(moduleRepo, settingsRepo, "resumePlayback", enabled);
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
