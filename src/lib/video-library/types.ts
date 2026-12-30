// Domain types for the Video Library: a catalogued video on the NAS — one or more .mp4
// files ("parts") — its taxonomy, its thumbnail and up to three screenshots.
//
// No zod here and no SQL — `schema.ts` validates boundary input, `repository.ts` talks
// to the database, and these are the shapes everything else passes around.

import type { VideoLanguage } from "./schema";

/** A filed part whose file is not in the library folder any more (`findMissingVideoParts`). */
export interface MissingVideoPart {
  fileId: number;
  partNumber: number;
  relativePath: string;
}

/**
 * One file of a video (migration 0195). Most VR releases are split into 3–4 files;
 * a flat video is usually one. Parts play in `partNumber` order.
 */
export interface VideoFile {
  id: number;
  videoId: number;
  /** 1, 2, 3… — kept contiguous by the library. */
  partNumber: number;
  /**
   * Where the file sits **relative to the library folder**, forward slashes always:
   * `3DVR/3DVR-344.mp4`, `3DVR/3DVR-344-part2.mp4`, `MISC/holiday.mp4`. Fixed when the
   * part is filed — editing the code later does not move it. See `library-layout.ts`.
   */
  relativePath: string;
  /** The name the file had in the intake folder, verbatim. */
  originalFileName: string;
  fileSizeBytes: number;
  /** This part's length from its mp4 header; 0 = unknown. */
  durationSeconds: number;
  createdAt: string;
}

/**
 * One catalogued video.
 *
 * Videos are **shared**, like documents: everyone granted the module sees every one.
 * `createdBy` is attribution, never a permission check.
 *
 * The thumbnail's bytes are deliberately absent — `hasThumbnail` is derived in SQL from
 * its file path (migration 0208: `<ID>.jpg` beside the video) or the old BLOB, and the
 * picture is served by its own route. A list of
 * 500 videos must not carry 500 JPEGs in its JSON.
 */
export interface Video {
  id: number;
  /** The commercial id, e.g. `3DVR-344`, upper-cased. `""` for a home video. */
  videoCode: string;
  title: string;
  /** Blank, never null. */
  description: string;
  /**
   * The length a reader sees: prefilled with the parts' total when filed, editable.
   * 0 = unknown. Stored rather than summed on read — see migration 0195.
   */
  durationSeconds: number;
  isVr: boolean;
  /**
   * The parts, in play order. Empty after the last part is removed (Min, 2026-12-29:
   * replacing a file is remove-then-add) until one is added again.
   */
  files: VideoFile[];
  /** The parts' total size — summed in the query, not stored. */
  fileSizeBytes: number;
  language: VideoLanguage;
  hasCaptions: boolean;
  hasThumbnail: boolean;
  /** On the household's favourites list (migration 0196) — derived in SQL, not a column. */
  isFavorite: boolean;
  /** The household's rating, 1–5 stars; 0 = not rated (migration 0202). */
  personalRating: number;
  /** The household's note on the video; `""` = none (migration 0202). */
  personalNote: string;
  categories: string[];
  tags: string[];
  /** The actors (migration 0205), in the order typed — the lead first. A free list. */
  actors: string[];
  createdBy: number | null;
  createdAt: string;
  updatedAt: string;
}

/**
 * A named, ordered set of videos (migration 0196) — Picture Gallery's albums, for
 * videos. Shared by the household. An album holds video ENTRIES, not files: a video in
 * three parts is in an album once and plays all three.
 */
export interface VideoAlbum {
  id: number;
  /** Unique (ignoring case), trimmed, never blank. */
  name: string;
  /** `""` when nothing was written. */
  description: string;
  createdAt: string;
  updatedAt: string;
}

/** An album for the list screen: its count, and the video its tile shows. */
export interface VideoAlbumSummary extends VideoAlbum {
  /** Live videos only — a binned video drops out until it is restored. */
  videoCount: number;
  /**
   * The first video (album order) that has a thumbnail, for the tile — so an album's
   * cover looks the same on every visit and the reader chooses it by reordering.
   * `undefined` when none has one.
   */
  coverVideoId?: number;
  /** Its `updatedAt`, for the thumbnail URL's cache-buster. */
  coverUpdatedAt?: string;
}

/** One album with its videos, in the album's order. */
export interface VideoAlbumWithVideos extends VideoAlbum {
  videos: Video[];
}

/** One video on the household's favourites list (migration 0196). */
export interface FavoriteVideo {
  video: Video;
  /** Why it was kept. `""` when unwritten. */
  note: string;
  /** When it was favourited — the list is newest first. */
  favoritedAt: string;
}

/**
 * One screenshot, as the database indexes it. The bytes are a shrunk JPEG under the
 * library folder, beside the video (see `screenshotRelativePath`), not in the database.
 */
export interface VideoScreenshot {
  id: number;
  videoId: number;
  /**
   * Relative to the library folder: `Drama/ABP/ABP-073-02.jpg` (2026-12-12). Older rows may
   * still say `images/vid_17/screenshot-2.jpg` until `relocate-screenshots` moves them.
   */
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

/**
 * One actor on Meta Data's Actors card (migrations 0205, 0206): a name on some video,
 * a saved profile, or both. The headshot's bytes are absent — served by their own route.
 */
export interface VideoActor {
  name: string;
  /** `""` when there is no profile or nothing was written. */
  description: string;
  hasHeadshot: boolean;
  /** Whether a `vid_actors` row exists — Delete removes it; the name may stay on videos. */
  hasProfile: boolean;
  /** Live videos naming them. 0 for a profile no video names. */
  videoCount: number;
  /** The profile's `updated_at`, for the headshot URL's cache-buster; `""` without one. */
  updatedAt: string;
  /** The household's favourite (migration 0209). Independent of the profile. */
  isFavorite: boolean;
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

/** What the server could read about one intake file. */
export interface IntakePartPrefill {
  fileName: string;
  byteSize: number;
  /** 0 when the header could not be read. */
  durationSeconds: number;
  /** Plain-words reasons the header could not be read, for the form to show. */
  problems: string[];
}

/**
 * What the New Video form starts with for one or more intake files — every field the
 * server can work out without asking. All of it is a suggestion the reader can overwrite.
 */
export interface IntakePrefill {
  /** The parts, in the order they were picked. */
  parts: IntakePartPrefill[];
  /** The parts' total length. */
  durationSeconds: number;
  /** Guessed from the first part's name. */
  videoCode: string;
  title: string;
  /** The first part's first `( … )`, or `""`. From a metadata folder: the `.nfo` lines. */
  description: string;
  isVr: boolean;
  /** From a metadata folder's `.nfo` `<actor><name>`s, in order; `[]` otherwise. */
  actors: string[];
  /** From a metadata folder's `.nfo` `<genre>`s, as tags (2026-12-09); `[]` otherwise. */
  tags: string[];
  /**
   * The `.nfo`'s `<personal_note>` (Min, 2026-12-22), fitted to the note's limit: the
   * form's starting Personal note. Absent or `""` = start blank.
   */
  personalNote?: string;
  /** A metadata folder's full path — absent when filing from the intake folder. */
  sourceFolder?: string;
  /** That folder's `.mp4` files: the form's "other files" to add as parts. */
  sourceFiles?: IntakeFile[];
  /** `<ID>.jpg` (else `fanart.jpg`), shrunk to the thumbnail size, ready to save once the video is filed. */
  thumbnail?: { mimeType: string; base64Data: string };
  /**
   * The folder's `<ID>_SS_##.jpg` files (Min, 2026-12-27), at most three, shrunk to the
   * screenshot size: the form's screenshots, saved once the video is filed. When there
   * are any, Autopilot grabs no frames. Absent or `[]` = none.
   */
  screenshots?: { mimeType: string; base64Data: string }[];
  /** What was missing or unreadable in the folder, for the form to say. */
  notes?: string[];
  /**
   * Picked files on the NAS (2026-12-10): the folder, relative to the intake folder
   * (`""` = the intake folder itself). Present only for that kind of intake — what
   * tells the form to file through `fileVideoFromPickedFiles`.
   */
  pickFolder?: string;
  /**
   * The related files found by the video's ID: the `.nfo` moves beside it, the `.jpg` is
   * deleted. `sameNameFileNames`: each part's same-name files (`A123.srt` beside
   * `A123.mp4`, 2026-12-15), which move beside their part, renamed like it.
   */
  relatedFiles?: { nfoFileName?: string; thumbnailFileName?: string; sameNameFileNames?: string[] };
}

/** One video file in the pick browser, with the related files its ID finds. */
export interface IntakeBrowseFile extends IntakeFile {
  /** From the file name; `""` when it carries none (then nothing related is found). */
  videoCode: string;
  nfoFileName?: string;
  thumbnailFileName?: string;
  /** Its same-name files (`A123.srt` for `A123.mp4`), less the two above. */
  sameNameFileNames: string[];
}

/** One level of the pick browser, inside the intake folder. */
export interface IntakeBrowseListing {
  /** Relative to the intake folder; `""` is the intake folder itself. */
  path: string;
  /** The level above, or `null` at the intake folder. */
  parent: string | null;
  /** Sub-folder names, A–Z. */
  folders: string[];
  /** The video files at this level, by name. */
  files: IntakeBrowseFile[];
}

/** What a metadata folder holds, as the Intake screen shows it before filing. */
export interface IntakeFolderSummary {
  /** The full path, as picked. */
  folder: string;
  folderName: string;
  /** From the folder name, else guessed from the first `.mp4`. */
  videoCode: string;
  /** The folder name's text after ` - `. */
  title: string;
  /** The top-level `.mp4` files, by name — the parts, in that order. */
  mp4Files: IntakeFile[];
  nfoFileName?: string;
  /** The picture the thumbnail is made from: `<ID>.jpg`, else `fanart.jpg`. */
  thumbnailFileName?: string;
  /** `<ID>_SS_##.jpg`, in number order, at most three (2026-12-27). */
  screenshotFileNames: string[];
}

/**
 * Where one reader stopped in one video (migration 0201), as stored. The part is held
 * by its file id, not its place, so reordering parts in Edit cannot point it at the
 * wrong one.
 */
export interface WatchPosition {
  userId: number;
  videoId: number;
  fileId: number;
  positionSeconds: number;
  /** The part's length as the player measured it; 0 when it never said. */
  durationSeconds: number;
  updatedAt: string;
}

/** A saved position resolved against the video's current parts: what the screens show. */
export interface ResumePoint {
  /** 0-based place of the part in play order. */
  partIndex: number;
  partCount: number;
  positionSeconds: number;
  /** The part's length: the player's measurement, else the catalogue's. 0 when unknown. */
  partDurationSeconds: number;
  /** 0..1 through the whole video, earlier parts included. 0 when the length is unknown. */
  progress: number;
}

/**
 * A moment in a video, with an optional note (migration 0203). Shared by the household.
 * The part is held by its file id; `partIndex` and the names are resolved on read.
 */
export interface VideoBookmark {
  id: number;
  videoId: number;
  fileId: number;
  positionSeconds: number;
  /** `""` = none. */
  note: string;
  createdBy: number | null;
  createdAt: string;
  updatedAt: string;
}

/** A bookmark with what its lists show: the video and the part it is in. */
export interface VideoBookmarkEntry {
  bookmark: VideoBookmark;
  video: Video;
  /** 0-based place of the part in play order. */
  partIndex: number;
  /** The part's name when it was filed (what the reader called the file). */
  fileName: string;
}

/** One group on the Bookmarks screen's by-category or by-tag view. */
export interface VideoBookmarkGroup {
  name: string;
  count: number;
}

/** One video in the recycle bin. Carries what the bin's list shows and a restore needs. */
export interface RecycledVideo {
  /** The bin row's own id — what restore and purge take. */
  id: number;
  /** The id the video had, and gets back on a restore. */
  videoId: number;
  videoCode: string;
  title: string;
  /** Every part's path, in play order — still on disk while the entry is binned. */
  relativePaths: string[];
  fileSizeBytes: number;
  isVr: boolean;
  screenshotCount: number;
  categories: string[];
  tags: string[];
  deletedAt: string;
}
