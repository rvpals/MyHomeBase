// Domain types for the Video Library: a catalogued .mp4 on the NAS, its taxonomy, its
// thumbnail and up to three screenshots.
//
// No zod here and no SQL — `schema.ts` validates boundary input, `repository.ts` talks
// to the database, and these are the shapes everything else passes around.

import type { VideoLanguage } from "./schema";

/**
 * One catalogued video.
 *
 * Videos are **shared**, like documents: everyone granted the module sees every one.
 * `createdBy` is attribution, never a permission check.
 *
 * The thumbnail's bytes are deliberately absent — `hasThumbnail` is derived in SQL as
 * `thumbnail_image IS NOT NULL`, and the picture is served by its own route. A list of
 * 500 videos must not carry 500 JPEGs in its JSON.
 */
export interface Video {
  id: number;
  /** The commercial id, e.g. `3DVR-344`, upper-cased. `""` for a home video. */
  videoCode: string;
  title: string;
  /** Blank, never null. */
  description: string;
  /** Read from the mp4 header when the video was filed; editable. 0 = unknown. */
  durationSeconds: number;
  isVr: boolean;
  /** The name the file had in the intake folder, verbatim. */
  originalFileName: string;
  /**
   * Where the file sits **relative to the library folder**, forward slashes always:
   * `3DVR/3DVR-344.mp4`, `MISC/holiday.mp4`. Fixed when the video is filed — editing
   * the code later does not move the file. See `library-layout.ts`.
   */
  relativePath: string;
  fileSizeBytes: number;
  language: VideoLanguage;
  hasCaptions: boolean;
  hasThumbnail: boolean;
  categories: string[];
  tags: string[];
  createdBy: number | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * One screenshot, as the database indexes it. The bytes are a shrunk JPEG under the
 * library folder's `images/` (see `screenshotRelativePath`), not in the database.
 */
export interface VideoScreenshot {
  id: number;
  videoId: number;
  /** Relative to the library folder: `images/vid_17/screenshot-2.jpg`. */
  relativePath: string;
  width: number;
  height: number;
  byteSize: number;
  /** 1, 2 or 3 — which slot it fills, and its order on screen. */
  sortOrder: number;
  createdAt: string;
}

/** A video with its screenshots — what the editor and a viewer need. */
export interface VideoWithScreenshots {
  video: Video;
  screenshots: VideoScreenshot[];
}

/** A category or a tag. Same shape and meaning as the Document Library's. */
export interface VideoTaxonomyItem {
  name: string;
  description: string;
  hasIcon: boolean;
  createdAt: string;
  updatedAt: string;
}

/** One .mp4 waiting in the intake folder, not yet filed. */
export interface IntakeFile {
  /** The file's name in the intake folder — also its identity, since only the top level is listed. */
  fileName: string;
  byteSize: number;
  /** ISO timestamp, so the newest drop can be sorted first. */
  modifiedAt: string;
}

/**
 * What the New Video form starts with for one intake file — every field the server can
 * work out without asking. All of it is a suggestion the reader can overwrite.
 */
export interface IntakePrefill {
  fileName: string;
  byteSize: number;
  /** 0 when the header could not be read. */
  durationSeconds: number;
  videoCode: string;
  title: string;
  isVr: boolean;
  /** Plain-words reasons the header could not be read, for the form to show. */
  problems: string[];
}

/** One video in the recycle bin. Carries what the bin's list shows and a restore needs. */
export interface RecycledVideo {
  /** The bin row's own id — what restore and purge take. */
  id: number;
  /** The id the video had, and gets back on a restore. */
  videoId: number;
  videoCode: string;
  title: string;
  relativePath: string;
  fileSizeBytes: number;
  isVr: boolean;
  screenshotCount: number;
  categories: string[];
  tags: string[];
  deletedAt: string;
}
