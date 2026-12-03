// The Camera Roll Sorter (Tools → Camera Roll Sorter). Import from here.
//
// Client components must NOT import this barrel — it re-exports the file store and the
// repository, which pull in `node:fs` and `better-sqlite3`. The screen imports the pure
// leaves (`name-format.ts`, `classify.ts`, `settings.ts`, `types.ts`) directly.

export type {
  CameraRollFavorite,
  CameraRollReporter,
  CameraRollRunInput,
  CameraRollRunSnapshot,
  CameraRollSummary,
  DateSource,
  LogLevel,
  LogLine,
  MediaKind,
  RunStatus,
  SourceFile,
  WallClock,
} from "./types";
export type { CameraRollFavoriteRepository, CameraRollFileStore, ThumbnailMaker } from "./ports";
export { KIND_FOLDERS, classifyFile, dateSourceOf, isIgnoredFile } from "./classify";
export {
  DEFAULT_NAME_FORMAT,
  exampleName,
  formatStem,
  parseNameFormat,
  wallClockOf,
  type NameToken,
} from "./name-format";
export { claimUniqueName, planRenames, type PlannedRename, type RenameRequest } from "./plan-names";
export { readMp4CreationTime } from "./mp4-date";
export { resolveWithinRoot } from "./paths";
export { CAMERA_ROLL_MODULE_SLUG, CAMERA_ROLL_SETTING_KEYS, resolveCameraRollRoot } from "./settings";
export { getCameraRollRoot } from "./root";
export {
  addFavoriteSchema,
  cameraRollRunSchema,
  removeFavoriteSchema,
  type CameraRollRunSchemaInput,
} from "./schema";
export {
  CAMERA_ROLL_CONCURRENCY,
  CameraRollError,
  checkCameraRollRun,
  sortCameraRoll,
  type CameraRollDeps,
} from "./sort";
export { startCameraRollRun, type StartRunResult } from "./run";
export { CameraRollRunRegistry, cameraRollRuns } from "./run-registry";
export { browseCameraRollFolders, type CameraRollFolderListing } from "./browse";
export { addFavorite, listFavorites, removeFavorite, type FavoriteResult } from "./favorites";
export { NodeCameraRollFileStore } from "./file-store";
export { SqliteCameraRollFavoriteRepository } from "./favorites-repository";
