// The public surface of the Video Library. Everything outside this folder imports from
// here — except:
//
// - `wiring.ts`, which constructs the Node file store (`./file-store`) and the sharp
//   processor (`./image-processor`) from their own files. Neither is re-exported: both
//   import Node-only code, and a client component touching this barrel would then fail
//   the production build (the trap `src/lib/documents/index.ts` records).
// - client components, which import the pure leaves they need (`./schema`,
//   `./library-layout`, `./types`) directly, because this barrel re-exports the
//   repository and the use-cases.

export {
  DEFAULT_VIDEO_LANGUAGE,
  VIDEO_CODE_MAX_LENGTH,
  VIDEO_DESCRIPTION_MAX_LENGTH,
  VIDEO_IMAGE_MAX_UPLOAD_BYTES,
  VIDEO_INTAKE_MAX_UPLOAD_BYTES,
  VIDEO_KIND_FILTERS,
  VIDEO_LANGUAGES,
  VIDEO_LANGUAGE_LABELS,
  VIDEO_MAX_PARTS,
  VIDEO_MAX_SCREENSHOTS,
  VIDEO_SCREENSHOT_MAX_EDGE,
  VIDEO_THUMBNAIL_MAX_EDGE,
  VIDEO_TITLE_MAX_LENGTH,
  addVideoPartsSchema,
  albumVideosSchema,
  deleteVideoSchema,
  favoriteNoteSchema,
  reorderAlbumSchema,
  saveVideoAlbumSchema,
  setFavoriteSchema,
  watchPositionInputSchema,
  videoPersonalSchema,
  createBookmarkSchema,
  updateBookmarkSchema,
  VIDEO_BOOKMARK_NOTE_MAX,
  VIDEO_PERSONAL_NOTE_MAX,
  fileVideoSchema,
  formatDuration,
  intakeFileNameSchema,
  intakeFileNamesSchema,
  intakeSourceFolderSchema,
  intakeUploadFileNameSchema,
  isVideoUploadTooLargeError,
  VideoUploadTooLargeError,
  reorderVideoPartsSchema,
  parseDuration,
  purgeRecycledVideosSchema,
  updateVideoSchema,
  videoCodeSchema,
  videoFilterSchema,
  videoFolderSchema,
  videoImageUploadSchema,
  videoTaxonomySchema,
  type AddVideoPartsInput,
  type AlbumVideosInput,
  type DeleteVideoInput,
  type FavoriteNoteInput,
  type ReorderAlbumInput,
  type SaveVideoAlbumInput,
  type SetFavoriteInput,
  type WatchPositionInput,
  type VideoPersonalInput,
  type CreateBookmarkInput,
  type UpdateBookmarkInput,
  type FileVideoInput,
  type ReorderVideoPartsInput,
  type PurgeRecycledVideosInput,
  type UpdateVideoInput,
  type VideoFilterInput,
  type VideoImageUploadInput,
  type VideoKindFilter,
  type VideoLanguage,
  type VideoTaxonomyInput,
} from "./schema";

export {
  DEFAULT_VIDEO_CATEGORY,
  IMAGES_FOLDER,
  MISC_FOLDER,
  categoryFolderFor,
  categoryFolderName,
  folderOfPath,
  videoFolderFor,
  withDefaultCategory,
  guessDescriptionFromFileName,
  guessTitleFromFileName,
  guessVideoCodeFromFileName,
  fileNameLooksVr,
  libraryFileNameFor,
  libraryFolderFor,
  libraryPartPathFor,
  libraryPathFor,
  siblingPartNames,
  screenshotRelativePath,
  videoCodePrefix,
} from "./library-layout";

// Intake from a folder that contains meta data (2026-12-07): the pure rules.
export {
  describeVideoNfo,
  findThumbnailFileName,
  findNfoFileName,
  folderBaseName,
  isPathInside,
  parseIntakeFolderName,
  parseVideoNfo,
  type IntakeFolderName,
  type VideoNfo,
} from "./folder-intake";

export {
  DEFAULT_VIDEO_KEYWORD_LIMIT,
  rankVideoKeywords,
  videosForKeyword,
  type VideoKeyword,
  type VideoKeywordRanking,
} from "./keywords";

export { groupPossibleDuplicates, reviewVideoLibrary, type ReviewedFile, type VideoReview } from "./review";

export {
  addVideosToAlbum,
  albumIdsContainingVideo,
  deleteVideoAlbum,
  getVideoAlbum,
  listVideoAlbums,
  removeVideosFromAlbum,
  reorderAlbumVideos,
  saveVideoAlbum,
  sharedPlayMode,
} from "./albums";

export { listFavoriteVideos, setFavoriteVideoNote, setVideosFavorite } from "./favorites";

export {
  RESUME_END_MARGIN_SECONDS,
  RESUME_FINISHED_FRACTION,
  RESUME_MIN_SECONDS,
  clearWatchPosition,
  getResumePoints,
  isWatchFinished,
  listWatchPositions,
  recordWatchPosition,
  resumePointOf,
  type WatchPositionOutcome,
} from "./watch-positions";

export { setVideoPersonal } from "./personal";
export {
  clearActorHeadshot,
  deleteActorProfile,
  getActorHeadshot,
  getActorWithVideos,
  listActors,
  renameActor,
  saveActor,
  setActorHeadshot,
} from "./actors";

export {
  BOOKMARK_NOTE_SECONDS,
  bookmarksInGroup,
  createVideoBookmark,
  deleteVideoBookmark,
  groupBookmarks,
  listAllBookmarks,
  listVideoBookmarks,
  updateVideoBookmark,
  type BookmarkGrouping,
} from "./bookmarks";

export {
  VIDEO_PREFILL_FIELDS,
  VIDEO_PREFILL_FIELD_INFO,
  VIDEO_PREFILL_RATINGS,
  applyVideoPrefillTemplate,
  describeVideoPrefillFields,
  saveVideoPrefillTemplateSchema,
  splitPrefillList,
  type SaveVideoPrefillTemplateInput,
  type VideoPrefillField,
  type VideoPrefillFieldValue,
  type VideoPrefillFormState,
  type VideoPrefillTemplate,
} from "./prefill";

export {
  deleteVideoPrefillTemplate,
  listEnabledVideoPrefillTemplates,
  listVideoPrefillTemplates,
  saveVideoPrefillTemplate,
  setVideoPrefillTemplateEnabled,
} from "./templates";

// Taxonomy combos (migration 0198): the editor's "Prefill Category/Tags Combo".
export {
  MAX_VIDEO_COMBO_GROUP_ICON_BYTES,
  UNGROUPED_VIDEO_COMBO_LABEL,
  applyVideoCombo,
  describeVideoCombo,
  groupVideoCombos,
  parseStoredComboNames,
  saveVideoComboGroupSchema,
  saveVideoComboSchema,
  searchVideoCombos,
  videoComboPickerNeedsGroupStep,
  withoutComboName,
  type SaveVideoComboGroupInput,
  type SaveVideoComboInput,
  type VideoComboGroup,
  type VideoComboGroupRef,
  type VideoComboSection,
  type VideoTaxonomyCombo,
} from "./combos";

export {
  clearVideoComboGroupIcon,
  deleteVideoCombo,
  deleteVideoComboGroup,
  getVideoComboByName,
  getVideoComboGroupByName,
  getVideoComboGroupIcon,
  listVideoComboGroups,
  listVideoCombos,
  saveVideoCombo,
  saveVideoComboGroup,
  setVideoComboGroupIcon,
} from "./taxonomy-combos";

export {
  VIDEO_LIBRARY_MODULE_SLUG,
  VIDEO_LIBRARY_SETTING_KEYS,
  describeVideoFolderCheck,
  getVideoLibrarySettings,
  resolveVideoLibrarySettings,
  setVideoKeywordIgnored,
  setVideoLibraryFolder,
  setVideoResumePlayback,
  setVideoLibrarySwitch,
  type VideoLibrarySwitch,
  type VideoFolderKind,
  type VideoLibrarySettings,
} from "./settings";

export {
  MAX_VIDEO_TAXONOMY_ICON_BYTES,
  addVideoPartsFromIntake,
  addVideoScreenshot,
  removeVideoPart,
  reorderVideoParts,
  clearCategoryIcon,
  clearTagIcon,
  clearVideoThumbnail,
  deleteCategory,
  deleteTag,
  deleteVideo,
  fileVideoFromIntake,
  getCategoryIcon,
  getTagIcon,
  getVideo,
  getVideoThumbnail,
  listCategories,
  listIntakeFiles,
  listRecycledVideos,
  listTags,
  listVideoActors,
  listVideos,
  prefillFromIntake,
  inspectIntakeFolder,
  prefillFromIntakeFolder,
  purgeRecycledVideos,
  readVideoScreenshot,
  removeVideoScreenshot,
  restoreRecycledVideos,
  saveCategory,
  saveTag,
  setCategoryIcon,
  setTagIcon,
  setVideoThumbnail,
  updateVideo,
  uploadToIntake,
  type DeleteVideoResult,
} from "./video-library";

export type {
  FolderListing,
  ScreenshotWriteData,
  VideoCreateData,
  VideoFolderCheck,
  VideoImageProcessor,
  VideoLibraryFiles,
  VideoLibraryFileStore,
  VideoLibraryRepository,
  VideoFileWriteData,
  VideoWriteData,
} from "./ports";

export type {
  IntakeFile,
  IntakeFolderSummary,
  IntakePartPrefill,
  IntakePrefill,
  RecycledVideo,
  FavoriteVideo,
  Video,
  VideoAlbum,
  VideoAlbumSummary,
  VideoAlbumWithVideos,
  VideoFile,
  VideoScreenshot,
  VideoTaxonomyItem,
  VideoActor,
  VideoWithScreenshots,
  ResumePoint,
  WatchPosition,
  VideoBookmark,
  VideoBookmarkEntry,
  VideoBookmarkGroup,
} from "./types";

export { SqliteVideoLibraryRepository } from "./repository";
