import { describe, expect, it } from "vitest";
import type { ModuleSetting, ModuleSettingsRepository } from "@/lib/module-settings";
import type { Module, ModuleRepository } from "@/lib/modules";
import {
  describeVideoFolderCheck,
  isIntakeFolderEraseAllowed,
  resolveVideoLibrarySettings,
  setVideoKeywordIgnored,
  setVideoLibraryFolder,
  setVideoLibrarySwitch,
  setVideoIntakeQueueLimit,
  setVideoAutopilotPause,
  setVideoFfmpegPath,
  setVideoResumePlayback,
  VIDEO_LIBRARY_SETTING_KEYS,
} from "./settings";
import { FakeVideoLibraryFileStore } from "./test-fakes";

function settingsFakes(seed: Record<string, string> = {}) {
  const MODULE_ID = 15;
  let stored: ModuleSetting[] = Object.entries(seed).map(([key, value], index) => ({
    id: index + 1,
    moduleId: MODULE_ID,
    key,
    value,
  }));
  const moduleRepo = {
    getModuleBySlug: (slug: string) => (slug === "video-library" ? ({ id: MODULE_ID, slug } as Module) : undefined),
  } as ModuleRepository;
  const settingsRepo: ModuleSettingsRepository = {
    listByModuleId: () => stored.map((row) => ({ ...row })),
    listAll: () => stored.map((row) => ({ ...row })),
    replaceForModule: (_moduleId, entries) => {
      stored = entries.map((entry, index) => ({ id: index + 1, moduleId: MODULE_ID, ...entry }));
    },
  };
  return { moduleRepo, settingsRepo, keys: () => stored.map((row) => row.key) };
}

describe("resolveVideoLibrarySettings", () => {
  it("reads and trims both folders, blank when unset", () => {
    expect(
      resolveVideoLibrarySettings([
        { key: "intake_folder", value: " //NAS/INTAKE " },
        { key: "video_library_folder", value: "//NAS/VIDEO" },
      ]),
    ).toEqual({
      intakeFolder: "//NAS/INTAKE",
      libraryFolder: "//NAS/VIDEO",
      ignoredKeywords: [],
      resumePlayback: true,
      showBookmarkNote: true,
      eraseSourceFolder: false,
      autoEraseSourceFolder: false,
      intakeQueueLimit: 50,
      autopilotPauseSeconds: 1,
      ffmpegPath: "",
      checkDuplicateVideoId: true,
      previewAutoplay: false,
    });
    expect(resolveVideoLibrarySettings([])).toEqual({
      intakeFolder: "",
      libraryFolder: "",
      ignoredKeywords: [],
      resumePlayback: true,
      showBookmarkNote: true,
      eraseSourceFolder: false,
      autoEraseSourceFolder: false,
      intakeQueueLimit: 50,
      autopilotPauseSeconds: 1,
      ffmpegPath: "",
      checkDuplicateVideoId: true,
      previewAutoplay: false,
    });
  });

  it("reads resume playback as on unless the row says off", () => {
    expect(resolveVideoLibrarySettings([]).resumePlayback).toBe(true);
    expect(resolveVideoLibrarySettings([{ key: "resume_playback", value: " OFF " }]).resumePlayback).toBe(false);
    expect(resolveVideoLibrarySettings([{ key: "resume_playback", value: "on" }]).resumePlayback).toBe(true);
  });

  it("reads the ignored keywords, normalising a hand-edited row", () => {
    expect(
      resolveVideoLibrarySettings([{ key: "ignored_keywords", value: " Beach ,beach,,studio" }]).ignoredKeywords,
    ).toEqual(["beach", "studio"]);
  });
});

describe("setVideoResumePlayback", () => {
  it("turns resume off and back on, keeping the other settings", () => {
    const { moduleRepo, settingsRepo } = settingsFakes({ intake_folder: "//NAS/INTAKE" });

    const off = setVideoResumePlayback(moduleRepo, settingsRepo, false);
    expect(off.resumePlayback).toBe(false);
    expect(off.intakeFolder).toBe("//NAS/INTAKE");

    expect(setVideoResumePlayback(moduleRepo, settingsRepo, true).resumePlayback).toBe(true);
  });

  it("refuses when the module is not registered, or the value isn't on/off", () => {
    const { settingsRepo } = settingsFakes();
    const noModule = { getModuleBySlug: () => undefined } as unknown as ModuleRepository;
    expect(() => setVideoResumePlayback(noModule, settingsRepo, false)).toThrow("not registered");

    const { moduleRepo } = settingsFakes();
    expect(() => setVideoResumePlayback(moduleRepo, settingsRepo, "off" as unknown as boolean)).toThrow();
  });
});

describe("intake queue limit", () => {
  it("defaults to 50, and falls back to it for a hand-edited row out of range", () => {
    expect(resolveVideoLibrarySettings([]).intakeQueueLimit).toBe(50);
    expect(resolveVideoLibrarySettings([{ key: "intake_queue_limit", value: " 12 " }]).intakeQueueLimit).toBe(12);
    expect(resolveVideoLibrarySettings([{ key: "intake_queue_limit", value: "0" }]).intakeQueueLimit).toBe(50);
    expect(resolveVideoLibrarySettings([{ key: "intake_queue_limit", value: "lots" }]).intakeQueueLimit).toBe(50);
  });

  it("saves a whole number in range, keeping the other settings", () => {
    const { moduleRepo, settingsRepo } = settingsFakes({ intake_folder: "//NAS/INTAKE" });
    const saved = setVideoIntakeQueueLimit(moduleRepo, settingsRepo, "20");
    expect(saved.intakeQueueLimit).toBe(20);
    expect(saved.intakeFolder).toBe("//NAS/INTAKE");
  });

  it("refuses zero, a fraction, too many and words", () => {
    const { moduleRepo, settingsRepo } = settingsFakes();
    expect(() => setVideoIntakeQueueLimit(moduleRepo, settingsRepo, 0)).toThrow("at least 1");
    expect(() => setVideoIntakeQueueLimit(moduleRepo, settingsRepo, 2.5)).toThrow("whole number");
    expect(() => setVideoIntakeQueueLimit(moduleRepo, settingsRepo, 501)).toThrow("at most 500");
    expect(() => setVideoIntakeQueueLimit(moduleRepo, settingsRepo, "lots")).toThrow();
  });
});

describe("autopilot pause", () => {
  it("defaults to 1 second, and falls back to it for a hand-edited row out of range", () => {
    expect(resolveVideoLibrarySettings([]).autopilotPauseSeconds).toBe(1);
    expect(resolveVideoLibrarySettings([{ key: "intake_autopilot_pause_seconds", value: " 2.5 " }]).autopilotPauseSeconds).toBe(2.5);
    expect(resolveVideoLibrarySettings([{ key: "intake_autopilot_pause_seconds", value: "0" }]).autopilotPauseSeconds).toBe(0);
    expect(resolveVideoLibrarySettings([{ key: "intake_autopilot_pause_seconds", value: "99" }]).autopilotPauseSeconds).toBe(1);
    expect(resolveVideoLibrarySettings([{ key: "intake_autopilot_pause_seconds", value: "soon" }]).autopilotPauseSeconds).toBe(1);
  });

  it("saves seconds in range, keeping the other settings", () => {
    const { moduleRepo, settingsRepo } = settingsFakes({ intake_folder: "//NAS/INTAKE" });
    const saved = setVideoAutopilotPause(moduleRepo, settingsRepo, "3");
    expect(saved.autopilotPauseSeconds).toBe(3);
    expect(saved.intakeFolder).toBe("//NAS/INTAKE");
  });

  it("refuses blank, negative, too long and words", () => {
    const { moduleRepo, settingsRepo } = settingsFakes();
    expect(() => setVideoAutopilotPause(moduleRepo, settingsRepo, " ")).toThrow("in seconds");
    expect(() => setVideoAutopilotPause(moduleRepo, settingsRepo, -1)).toThrow("at least 0");
    expect(() => setVideoAutopilotPause(moduleRepo, settingsRepo, 61)).toThrow("at most 60");
    expect(() => setVideoAutopilotPause(moduleRepo, settingsRepo, "soon")).toThrow();
  });
});

describe("ffmpeg path", () => {
  it("is blank (find it) until set, then trimmed; blank removes the row", () => {
    const { moduleRepo, settingsRepo, keys } = settingsFakes({ intake_folder: "//NAS/INTAKE" });
    expect(resolveVideoLibrarySettings([]).ffmpegPath).toBe("");
    const saved = setVideoFfmpegPath(moduleRepo, settingsRepo, "  /var/packages/ffmpeg7/target/bin/ffmpeg ");
    expect(saved.ffmpegPath).toBe("/var/packages/ffmpeg7/target/bin/ffmpeg");
    expect(saved.intakeFolder).toBe("//NAS/INTAKE");
    expect(setVideoFfmpegPath(moduleRepo, settingsRepo, " ").ffmpegPath).toBe("");
    expect(keys()).not.toContain("ffmpeg_path");
  });

  it("refuses a non-string, two lines and an overlong path", () => {
    const { moduleRepo, settingsRepo } = settingsFakes();
    expect(() => setVideoFfmpegPath(moduleRepo, settingsRepo, 5)).toThrow("must be text");
    expect(() => setVideoFfmpegPath(moduleRepo, settingsRepo, "a\nb")).toThrow("one line");
    expect(() => setVideoFfmpegPath(moduleRepo, settingsRepo, "x".repeat(501))).toThrow("at most 500");
  });
});

describe("setVideoLibrarySwitch", () => {
  it("turns the bookmark-note switch off on its own, leaving resume alone", () => {
    const { moduleRepo, settingsRepo } = settingsFakes();
    const settings = setVideoLibrarySwitch(moduleRepo, settingsRepo, "showBookmarkNote", false);
    expect(settings.showBookmarkNote).toBe(false);
    expect(settings.resumePlayback).toBe(true);
  });

  it("reads Erase source folder as OFF unless the row says on, and turns it on and off", () => {
    expect(resolveVideoLibrarySettings([]).eraseSourceFolder).toBe(false);
    expect(resolveVideoLibrarySettings([{ key: "erase_source_folder", value: " ON " }]).eraseSourceFolder).toBe(true);
    const { moduleRepo, settingsRepo } = settingsFakes();
    expect(setVideoLibrarySwitch(moduleRepo, settingsRepo, "eraseSourceFolder", true).eraseSourceFolder).toBe(true);
    const off = setVideoLibrarySwitch(moduleRepo, settingsRepo, "eraseSourceFolder", false);
    expect(off.eraseSourceFolder).toBe(false);
    expect(off.resumePlayback).toBe(true);
  });

  it("reads Automatic delete as OFF unless the row says on, and turns it on and off on its own", () => {
    expect(resolveVideoLibrarySettings([]).autoEraseSourceFolder).toBe(false);
    expect(
      resolveVideoLibrarySettings([{ key: "auto_erase_source_folder", value: " On " }]).autoEraseSourceFolder,
    ).toBe(true);
    const { moduleRepo, settingsRepo } = settingsFakes();
    const on = setVideoLibrarySwitch(moduleRepo, settingsRepo, "autoEraseSourceFolder", true);
    expect(on.autoEraseSourceFolder).toBe(true);
    expect(on.eraseSourceFolder).toBe(false);
    expect(setVideoLibrarySwitch(moduleRepo, settingsRepo, "autoEraseSourceFolder", false).autoEraseSourceFolder).toBe(
      false,
    );
  });

  it("reads Check for duplicate video ID as ON unless the row says off, and turns it off and on", () => {
    expect(resolveVideoLibrarySettings([]).checkDuplicateVideoId).toBe(true);
    expect(
      resolveVideoLibrarySettings([{ key: "check_duplicate_video_id", value: " Off " }]).checkDuplicateVideoId,
    ).toBe(false);
    const { moduleRepo, settingsRepo } = settingsFakes();
    const off = setVideoLibrarySwitch(moduleRepo, settingsRepo, "checkDuplicateVideoId", false);
    expect(off.checkDuplicateVideoId).toBe(false);
    expect(off.resumePlayback).toBe(true);
    expect(setVideoLibrarySwitch(moduleRepo, settingsRepo, "checkDuplicateVideoId", true).checkDuplicateVideoId).toBe(true);
  });

  it("reads Autoplay when preview video file as OFF unless the row says on, and turns it on and off", () => {
    expect(resolveVideoLibrarySettings([]).previewAutoplay).toBe(false);
    expect(resolveVideoLibrarySettings([{ key: "preview_autoplay", value: " On " }]).previewAutoplay).toBe(true);
    const { moduleRepo, settingsRepo } = settingsFakes();
    const on = setVideoLibrarySwitch(moduleRepo, settingsRepo, "previewAutoplay", true);
    expect(on.previewAutoplay).toBe(true);
    expect(on.resumePlayback).toBe(true);
    expect(setVideoLibrarySwitch(moduleRepo, settingsRepo, "previewAutoplay", false).previewAutoplay).toBe(false);
  });

  it("allows an intake erase when either erase switch is on, and only then", () => {
    expect(isIntakeFolderEraseAllowed({ eraseSourceFolder: false, autoEraseSourceFolder: false })).toBe(false);
    expect(isIntakeFolderEraseAllowed({ eraseSourceFolder: true, autoEraseSourceFolder: false })).toBe(true);
    expect(isIntakeFolderEraseAllowed({ eraseSourceFolder: false, autoEraseSourceFolder: true })).toBe(true);
  });

  it("refuses a switch that doesn't exist", () => {
    const { moduleRepo, settingsRepo } = settingsFakes();
    expect(() =>
      setVideoLibrarySwitch(moduleRepo, settingsRepo, "nonsense" as unknown as "resumePlayback", true),
    ).toThrow("no setting");
  });
});

describe("setVideoKeywordIgnored", () => {
  it("adds a word once, removes it, and drops the row when the list empties", () => {
    const { moduleRepo, settingsRepo, keys } = settingsFakes();
    expect(setVideoKeywordIgnored(moduleRepo, settingsRepo, "Beach", true)).toEqual(["beach"]);
    expect(setVideoKeywordIgnored(moduleRepo, settingsRepo, "beach", true)).toEqual(["beach"]);
    expect(setVideoKeywordIgnored(moduleRepo, settingsRepo, "beach", false)).toEqual([]);
    expect(keys()).not.toContain("ignored_keywords");
  });

  it("refuses something that is not a word", () => {
    const { moduleRepo, settingsRepo } = settingsFakes();
    expect(() => setVideoKeywordIgnored(moduleRepo, settingsRepo, "  ", true)).toThrow("isn't a word");
  });
});

describe("setVideoLibraryFolder", () => {
  it("saves a folder that passes the check, and clears it with a blank", async () => {
    const { moduleRepo, settingsRepo, keys } = settingsFakes();
    const store = new FakeVideoLibraryFileStore();
    const saved = await setVideoLibraryFolder(moduleRepo, settingsRepo, store, "intakeFolder", "//NAS/INTAKE");
    expect(saved.intakeFolder).toBe("//NAS/INTAKE");
    expect(keys()).toContain(VIDEO_LIBRARY_SETTING_KEYS.intakeFolder);

    const cleared = await setVideoLibraryFolder(moduleRepo, settingsRepo, store, "intakeFolder", "");
    expect(cleared.intakeFolder).toBe("");
    expect(keys()).not.toContain(VIDEO_LIBRARY_SETTING_KEYS.intakeFolder);
  });

  it("refuses a folder that fails the check, and keeps the old value", async () => {
    const { moduleRepo, settingsRepo } = settingsFakes({ video_library_folder: "//NAS/VIDEO" });
    await expect(
      setVideoLibraryFolder(moduleRepo, settingsRepo, new FakeVideoLibraryFileStore(), "libraryFolder", "//NAS/missing"),
    ).rejects.toThrow("There is no folder at //NAS/missing.");
    expect(resolveVideoLibrarySettings(settingsRepo.listAll()).libraryFolder).toBe("//NAS/VIDEO");
  });

  it("refuses making the two folders the same folder, however it is spelled", async () => {
    const { moduleRepo, settingsRepo } = settingsFakes({ video_library_folder: "//NAS/VIDEO" });
    await expect(
      setVideoLibraryFolder(moduleRepo, settingsRepo, new FakeVideoLibraryFileStore(), "intakeFolder", "\\\\nas\\video\\"),
    ).rejects.toThrow("cannot be the same folder");
  });

  it("refuses when the module is not registered", async () => {
    const missing = { getModuleBySlug: () => undefined } as unknown as ModuleRepository;
    const { settingsRepo } = settingsFakes();
    await expect(
      setVideoLibraryFolder(missing, settingsRepo, new FakeVideoLibraryFileStore(), "intakeFolder", "//NAS/X"),
    ).rejects.toThrow("not registered");
  });
});

describe("describeVideoFolderCheck", () => {
  it("names the folder and the reason", () => {
    expect(describeVideoFolderCheck({ kind: "not-writable", path: "/x", reason: "EACCES" })).toContain("EACCES");
    expect(describeVideoFolderCheck({ kind: "not-configured" })).toBe("No folder is set.");
  });
});
