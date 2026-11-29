// The public surface of the journal-photos module. Import from here, never from a
// file inside it.
//
// Finds the photographs a journal entry's date can be illustrated with, in an archive
// organised as: photo root -> year folder -> either a `YYYY-MM` month folder of loose
// photos or a `YYYY-MM-DD <event>` day folder. Read-only throughout.
export type {
  PhotoFile,
  PhotoFolder,
  PhotoFolderContents,
  PhotoFolderKind,
  FolderPhotos,
  PhotoFolderLookup,
  PhotoMatchSource,
  PhotoDateSource,
  PhotoDetails,
  PhotoRootCheck,
  PhotoArchiveDiagnosis,
} from "./types";
export type { PhotoFileStore } from "./ports";
export {
  photoDateSchema,
  photoRelativePathSchema,
  photoThumbnailSizeSchema,
  photoFolderLookupSchema,
  photoFolderContentsSchema,
  photoFolderAllSchema,
  photoDetailsSchema,
  photoBrowseSchema,
  type PhotoBrowseInput,
  photoRangeSchema,
  photoRangeContentsSchema,
  type PhotoFolderLookupInput,
  type PhotoFolderContentsInput,
  type PhotoFolderAllInput,
  type PhotoDetailsInput,
  type PhotoRangeInput,
  type PhotoRangeContentsInput,
} from "./schema";
export { listPhotoFoldersForDate, listPhotosInFolder, monthFolderLabel } from "./photos";
export { listAllPhotosInFolder } from "./folder";
export {
  listArchiveFolder,
  joinArchivePath,
  ancestorFolders,
  type ArchiveFolderListing,
} from "./browse";
export { readPhotoDetails } from "./photo-details";
export {
  DEFAULT_SLIDESHOW_OPTIONS,
  SLIDESHOW_EFFECT_CHOICES,
  SLIDESHOW_INTERVAL_CHOICES,
  normaliseSlideshowOptions,
  slideshowIntervalMs,
  type SlideshowEffect,
  type SlideshowOptions,
} from "./slideshow";
export { listPhotoFoldersForRange } from "./range";
export { pickRandomPhoto, type RandomPhotoPick } from "./random";
export { diagnosePhotoArchive } from "./diagnose";
// The JPEG frame header, read from the same partial buffer as the EXIF block above --
// so a caller that already fetched a header for its date gets the dimensions free.
export { readJpegSize, type JpegSize } from "./jpeg-size";
export {
  EXIF_HEADER_BYTES,
  readExifDate,
  parseExifDate,
  readExifDateTime,
  parseExifDateTime,
  type ExifDateTime,
} from "./exif";
// Every tag rather than just the date, for the viewer's EXIF panel. Same walk, same
// partial buffer -- see the note at the top of `exif-all.ts`.
export { readAllExifTags, type ExifGpsFix, type ExifReadout } from "./exif-all";
export {
  describeExifTag,
  formatExifValue,
  type ExifTag,
  type ExifTagGroup,
  type ExifTagSource,
} from "./exif-tags";
export {
  dateFromFileName,
  dayFolderDateOf,
  isDayFolderFor,
  isDayFolderInRange,
  isMonthFolderInRange,
  monthFolderMonthOf,
  yearFoldersInRange,
  isMonthFolderFor,
  isMonthPrecisionDayFolder,
  isPhotoFileName,
  isSafeRelativePath,
  monthFolderNameOf,
  normaliseRelativePath,
  resolvePhotoPath,
  yearFolderOf,
} from "./paths";
export { photoJournalDate, type PhotoJournalDateInput } from "./viewer-date";
export { NodePhotoFileStore } from "./file-store";
// The viewer strip's thumbnails: the EXIF preview when there is one, else the original
// shrunk. Built in memory per request; nothing is written.
export {
  THUMBNAIL_SIZE,
  PHOTO_THUMBNAIL_SIZES,
  readPhotoThumbnail,
  type PhotoThumbnailSize,
  type PhotoThumbnail,
  type PhotoThumbnailDeps,
  type PhotoThumbnailSource,
} from "./thumbnail";
export type { PhotoThumbnailRenderer } from "./ports";
// The switch for the shrink half of that, in `sys_app_settings` (migrations/0185).
// Pure resolution: the route reads the rows, this turns them into a boolean.
export {
  DEFAULT_RESIZE_ORIGINALS,
  PHOTO_THUMBNAIL_SETTING_KEYS,
  photoThumbnailResizeValue,
  resolvePhotoThumbnailSettings,
  type PhotoThumbnailSettings,
} from "./thumbnail-settings";
export { SharpPhotoThumbnailRenderer } from "./thumbnail-renderer";
export { readEmbeddedThumbnail, orientationTransform } from "./embedded-thumbnail";
