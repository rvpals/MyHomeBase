// Tools → Video Library Preparation (Min, 2026-12-22). Import from here.
//
// Client components must NOT import this barrel — it re-exports the file store, which
// pulls in `node:fs`, and the metadata library's HTTP client. The screen imports the
// pure leaves (`types.ts`, `settings.ts`) directly.

export type {
  LogLevel,
  LogLine,
  RunStatus,
  VideoPrepItem,
  VideoPrepReporter,
  VideoPrepRunInput,
  VideoPrepRunSnapshot,
  VideoPrepSummary,
} from "./types";
export type { CoverFetcher, VideoPrepFileStore } from "./ports";
export { VIDEO_PREP_MODULE_SLUG, VIDEO_PREP_SETTING_KEYS, resolveVideoPrepRoot } from "./settings";
export { getVideoPrepRoot } from "./root";
export { videoPrepRunSchema, type VideoPrepRunSchemaInput } from "./schema";
export {
  INPUT_EXTENSION,
  isInputFileName,
  naturalCompare,
  parsePrepFileName,
  parsePrepFolderName,
  planPrepItems,
  planVrItems,
  type InputFolder,
} from "./file-name";
export {
  FANART_FILE_NAME,
  VideoPrepError,
  checkVideoPrepRun,
  formatBytes,
  formatElapsed,
  formatRate,
  prepareOne,
  prepareVideos,
  type ItemOutcome as VideoPrepItemOutcome,
  type VideoPrepDeps,
} from "./prepare";
export { startVideoPrepRun, type StartRunResult } from "./run";
export { MAX_LOG_LINES, VideoPrepRunRegistry, videoPrepRuns } from "./run-registry";
export { browseVideoPrepFolders, type VideoPrepFolderListing } from "./browse";
export { NodeVideoPrepFileStore } from "./file-store";
export {
  PREP_SCREENSHOT_COUNT,
  PREP_SCREENSHOT_TRIES,
  createImageFetcher,
  screenshotFileName,
  type JpegConverter,
} from "./images";
