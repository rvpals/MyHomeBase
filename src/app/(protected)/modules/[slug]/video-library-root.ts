import { getVideoLibrarySettings, type VideoLibraryFiles, type VideoLibrarySettings } from "@/lib/video-library";
import { deps } from "@/lib/wiring";

// The Video Library's server-side helpers for its section and its actions: the two
// folders and the store, read per call so a changed setting applies at once.

/** Both folders, `""` when unset. */
export function videoLibrarySettings(): VideoLibrarySettings {
  return getVideoLibrarySettings(deps.moduleRepo, deps.moduleSettingsRepo);
}

/** The store plus both folders, as every file-touching use-case takes them. */
export function videoLibraryFiles(): VideoLibraryFiles {
  const settings = videoLibrarySettings();
  return {
    store: deps.videoLibraryFileStore,
    libraryRoot: settings.libraryFolder,
    intakeRoot: settings.intakeFolder,
  };
}
