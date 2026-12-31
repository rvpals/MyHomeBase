// File Center (Tools → File Center): browse, filter, copy, move, delete, zip, upload and
// download files inside one admin-configured folder on the NAS. Import from here.
//
// Client components must NOT import this barrel — it re-exports the file store and the
// operations, which pull in `node:fs` and `node:zlib`. The screen imports the pure
// leaves (`types.ts`, `filter.ts`, `kinds.ts`, `names.ts`, `settings.ts`) directly.

export type {
  ConflictPolicy,
  EntryKind,
  FileCenterEntry,
  FileCenterFavorite,
  FileCenterJobInput,
  FolderListing,
  JobFailure,
  JobKind,
  JobReporter,
  JobSnapshot,
  JobStatus,
  SearchResult,
  ZipCompression,
} from "./types";
export { ENTRY_KINDS } from "./types";
export type { CopyOptions, FileCenterFavoriteRepository, FileCenterFileStore, FileFacts, FolderItem } from "./ports";
export { FILE_CENTER_MODULE_SLUG, FILE_CENTER_SETTING_KEYS, resolveFileCenterRoot } from "./settings";
export { getFileCenterRoot } from "./root";
export { FileCenterError, describeFileError } from "./errors";
export { extensionOf, inlineContentType, isAlreadyCompressed, isHiddenName, kindOf } from "./kinds";
export { numberedName, uniqueName, validateEntryName, withZipExtension } from "./names";
export {
  isEmptyQuery,
  matchesQuery,
  parseFileQuery,
  sortEntries,
  type FileQuery,
  type SortKey,
  type SortOrder,
} from "./filter";
export { confine, confineFolder, normalizeRelativePath, parentOf } from "./paths";
export { browseFolders, listFolder } from "./list";
export { MAX_SEARCH_DEPTH, MAX_SEARCH_RESULTS, searchFolder } from "./search";
export {
  RECYCLE_FOLDER,
  UploadTooLargeError,
  checkFileCenterJob,
  createFolder,
  describeJob,
  runFileCenterJob,
  saveUpload,
  type CheckedJob,
  type JobOutcome,
  type UploadInput,
} from "./operations";
export { contentDisposition, planDownload, writeDownloadZip, type DownloadPlan } from "./download";
export { FileCenterJobRegistry, fileCenterJobs } from "./job-registry";
export { startFileCenterJob, type StartJobResult } from "./jobs";
export {
  FAVORITE_DESCRIPTION_MAX,
  addFavoritesSchema,
  createFolderSchema,
  fileCenterJobSchema,
  removeFavoriteSchema,
  searchSchema,
  type AddFavoritesSchemaInput,
  type FileCenterJobSchemaInput,
} from "./schema";
export { listFavorites, removeFavorite, saveFavorites, type FavoriteRequest, type SaveFavoritesOutcome } from "./favorites";
export { FAVORITE_TABLES, SqliteFileCenterFavoriteRepository, type FavoriteTable } from "./favorites-repository";
export { NodeFileCenterFileStore } from "./file-store";
