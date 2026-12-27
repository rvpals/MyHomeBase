// The interfaces the Video Library's use-cases depend on. The real implementations are
// wired in `src/lib/wiring.ts`; the tests wire in the fakes from `test-fakes.ts`.

import type { DecodedImage } from "@/lib/shared/image-upload";
import type { TaxonomyComboRepository } from "@/lib/taxonomy-combo-store/ports";
import type { VideoPrefillTemplate, VideoPrefillTemplateWriteData } from "./prefill";
import type { IntakeTagRule, IntakeTagRuleWriteData } from "./intake-tag-rules";
import type { SavedVideoFilter, SavedVideoFilterWriteData } from "./saved-filters";
import type { VideoFilterInput, VideoLanguage } from "./schema";
import type {
  IntakeFile,
  RecycledVideo,
  Video,
  VideoActor,
  VideoAlbum,
  VideoAlbumSummary,
  VideoFile,
  VideoScreenshot,
  VideoBookmark,
  VideoTaxonomyItem,
  WatchPosition,
} from "./types";

/** What the repository is handed to write a video. Taxonomy arrives already trimmed. */
export interface VideoWriteData {
  videoCode: string;
  title: string;
  description: string;
  durationSeconds: number;
  isVr: boolean;
  language: VideoLanguage;
  hasCaptions: boolean;
  categories: string[];
  tags: string[];
  /** In order, already trimmed and de-duplicated (migration 0205). */
  actors: string[];
}

/** One part as the repository writes it: what only the move and the header know. */
export interface VideoFileWriteData {
  relativePath: string;
  originalFileName: string;
  fileSizeBytes: number;
  durationSeconds: number;
}

/**
 * New paths for a video's files after they moved to another category folder (2026-12-14).
 * Written in the same transaction as the edit, so the row and its paths change together.
 */
export interface VideoPathUpdates {
  files: { id: number; relativePath: string }[];
  screenshots: { id: number; relativePath: string }[];
  /** The thumbnail file's new path; omitted = unchanged. */
  thumbnailPath?: string;
}

/** Filing adds the parts, in play order — at least one. */
export interface VideoCreateData extends VideoWriteData {
  files: VideoFileWriteData[];
  createdBy: number | null;
  /** Set while filing (migration 0202); omitted = not rated, no note. */
  personalRating?: number;
  personalNote?: string;
}

export interface ScreenshotWriteData {
  videoId: number;
  relativePath: string;
  width: number;
  height: number;
  byteSize: number;
  sortOrder: number;
}

export interface VideoLibraryRepository extends TaxonomyComboRepository {
  /** The list, most recently touched first. An empty filter is everything. */
  listVideos(filter: VideoFilterInput): Video[];
  /**
   * How many live videos there are, how many of them carry `shortCategory` (any case,
   * as `isShortVideo` matches it), and the newest one's `created_at` stamp (UTC,
   * `datetime('now')` shape; absent when there are none). One aggregate row: the hero's
   * at-a-glance line reads it on every tab (`getVideoLibraryGlance`).
   */
  getVideoTally(shortCategory: string): { count: number; shortCount: number; newestCreatedAt?: string };
  getVideoById(id: number): Video | undefined;
  /** A live video with this code, matched case-insensitively. Never called with `""`. */
  findVideoByCode(videoCode: string): Video | undefined;
  /** Whether a part of a live video OR of a binned one already holds this path. */
  isRelativePathTaken(relativePath: string): boolean;
  createVideo(input: VideoCreateData): Video;
  /**
   * A full replace of the video's own fields and its taxonomy — and, when its files were
   * moved, their new paths, in the same transaction. Never touches a file on disk.
   */
  updateVideo(id: number, input: VideoWriteData, paths?: VideoPathUpdates): Video;
  /** Deletes the video, its pairings, its part rows and its screenshot rows in one transaction. */
  deleteVideo(id: number): void;

  /** One part, for a remove. */
  getFileById(id: number): VideoFile | undefined;
  /** Appends parts after the video's last one, numbered on. Returns the video's parts. */
  addFiles(videoId: number, files: VideoFileWriteData[]): VideoFile[];
  /** Deletes one part's row and renumbers the rest 1..n, in one transaction. */
  deleteFile(id: number): void;
  /** Renumbers a video's parts to follow `fileIds` (every part id, once each). */
  setPartOrder(videoId: number, fileIds: number[]): void;

  /** The OLD thumbnail BLOB (before migration 0208), for a video not yet written out. */
  getThumbnail(videoId: number): DecodedImage | undefined;
  /** Sets or clears the old thumbnail BLOB. */
  setThumbnail(videoId: number, image: DecodedImage | null): void;
  /** The thumbnail file's path (migration 0208), or `undefined` when it has none. */
  getThumbnailPath(videoId: number): string | undefined;
  /** Sets or clears the thumbnail file's path — and always clears the old BLOB with it. */
  setThumbnailPath(videoId: number, relativePath: string | null): void;
  /** Live videos whose thumbnail is still the old BLOB — what a relocation walks. */
  listVideoIdsWithLegacyThumbnail(): number[];
  /** A binned video's thumbnail file path, for a purge that deletes files. */
  getRecycledThumbnailPath(recycledId: number): string | undefined;

  listScreenshots(videoId: number): VideoScreenshot[];
  getScreenshotById(id: number): VideoScreenshot | undefined;
  addScreenshot(input: ScreenshotWriteData): VideoScreenshot;
  deleteScreenshot(id: number): void;
  /** Every live video's screenshots, by video then slot — what a relocation walks. */
  listAllScreenshots(): VideoScreenshot[];
  /** Points one screenshot row at a new file. Does not touch the video's `updated_at`. */
  setScreenshotPath(id: number, relativePath: string): void;

  listCategories(): VideoTaxonomyItem[];
  listTags(): VideoTaxonomyItem[];
  /** Every distinct actor name on a live video, A–Z, with how many videos list it (0205). */
  listActorNames(): { name: string; videoCount: number }[];
  /** Every name on a live video merged with every profile, A–Z (migrations 0205, 0206). */
  listActors(): VideoActor[];
  /** One actor by name (ignoring case), or undefined when neither a video nor a profile has them. */
  getActor(name: string): VideoActor | undefined;
  /** Creates the profile, or sets its description. Keeps a stored spelling. */
  saveActorProfile(name: string, description: string): void;
  /** Removes the profile only; videos keep the name. */
  deleteActorProfile(name: string): void;
  /**
   * Renames on every video and the profile, in one transaction. Onto an existing name
   * the two merge: a video naming both keeps one pairing, and the target's profile keeps
   * its own description and headshot, taking the old one's only where its own is blank.
   */
  renameActor(from: string, to: string): void;
  getActorHeadshot(name: string): DecodedImage | undefined;
  /** Creates the profile when there is none. `null` clears the picture. */
  setActorHeadshot(name: string, image: DecodedImage | null): void;
  /** Hearts or un-hearts a performer (migration 0209). Never creates a profile. */
  setActorFavorite(name: string, isFavorite: boolean): void;
  /** Creates it, or returns the existing row. An empty description never wipes one. */
  upsertCategory(name: string, description: string): VideoTaxonomyItem;
  upsertTag(name: string, description: string): VideoTaxonomyItem;
  deleteCategory(name: string): void;
  deleteTag(name: string): void;
  /**
   * Merges tags, in one transaction: creates `to` when it is new, swaps every name in
   * `from` for it on every live and recycled video (a video carrying several keeps one),
   * swaps them in every combo, then deletes the `from` tags. A `from` name matching
   * `to` (ignoring case) is kept. Returns how many live videos were retagged.
   */
  mergeTags(from: string[], to: string): number;
  /**
   * Renames one category or tag (`from` is its stored spelling), in one transaction, on
   * every live and recycled video and every combo — and, for a tag, every intake
   * tag-rule target. A new name keeps the row's description and icon. Onto another
   * existing name the two merge: the target keeps its own description and icon and
   * takes `from`'s only where blank, and `from` is deleted. A case-only change
   * re-spells. Video files are not moved (Min, 2026-12-23). Returns how many live videos
   * carried `from`.
   */
  renameTaxonomy(kind: "category" | "tag", from: string, to: string): number;
  getCategoryIcon(name: string): DecodedImage | undefined;
  getTagIcon(name: string): DecodedImage | undefined;
  setCategoryIcon(name: string, image: DecodedImage | null): void;
  setTagIcon(name: string, image: DecodedImage | null): void;

  /**
   * Moves one video into the bin — row, taxonomy, part rows, screenshot rows and
   * thumbnail — in one transaction. The files are not touched: they stay where they are
   * so a restore finds them. Returns the bin row's id.
   */
  recycleVideo(id: number): number;
  listRecycledVideos(): RecycledVideo[];
  getRecycledVideo(recycledId: number): RecycledVideo | undefined;
  /** The screenshot paths a bin row holds, for a purge that deletes files. */
  listRecycledScreenshotPaths(recycledId: number): string[];
  /** Whether a live video holds this id. AUTOINCREMENT never reuses one, but a restore checks. */
  isVideoIdTaken(id: number): boolean;
  /** Puts one bin row back at its original id, in one transaction. */
  restoreRecycledVideo(recycledId: number): Video;
  /** Removes one bin row for good. */
  deleteRecycledVideo(recycledId: number): void;

  // --- Albums (migration 0196). Every read joins live videos, so a binned video is
  // hidden from its albums until it is restored at the same id.
  listAlbums(): VideoAlbumSummary[];
  getAlbumById(id: number): VideoAlbum | undefined;
  /** NOCASE, matching the unique index — what the name-clash check reads. */
  getAlbumByName(name: string): VideoAlbum | undefined;
  /** Inserts (no id) or renames (id) one album. */
  saveAlbum(input: { id?: number; name: string; description: string }): VideoAlbum;
  /** Deletes the album and its memberships. Never a video. */
  deleteAlbum(id: number): void;
  /** The album's live video ids, in album order. */
  listAlbumVideoIds(albumId: number): number[];
  /** Appends videos not already in the album, in the order given. */
  addVideosToAlbum(albumId: number, videoIds: number[]): void;
  removeVideosFromAlbum(albumId: number, videoIds: number[]): void;
  /** Renumbers the album to follow `videoIds`. */
  setAlbumOrder(albumId: number, videoIds: number[]): void;
  /** The albums a video is in. */
  albumIdsContaining(videoId: number): number[];

  // --- Favourites (migration 0196).
  /** Live favourites, newest first. */
  listFavorites(): { videoId: number; note: string; favoritedAt: string }[];
  /** Stars (keeping any existing note) or un-stars videos. */
  setFavorite(videoIds: number[], isFavorite: boolean): void;
  /** Sets a favourite's note. No-op for a video that is not a favourite. */
  setFavoriteNote(videoId: number, note: string): void;

  // --- Personal rating and note (migration 0202). Household-wide, one value per video.
  /** Writes both, leaving `updated_at` alone (the thumbnail URL keys on it). No-op for an unknown id. */
  setVideoPersonal(id: number, personal: { personalRating: number; personalNote: string }): void;

  // --- Bookmarks (migration 0203). Shared. Reads return only live videos' bookmarks.
  /** One video's bookmarks, or every live video's when `videoId` is omitted. */
  listBookmarks(videoId?: number): VideoBookmark[];
  getBookmarkById(id: number): VideoBookmark | undefined;
  createBookmark(data: Pick<VideoBookmark, "videoId" | "fileId" | "positionSeconds" | "note" | "createdBy">): VideoBookmark;
  updateBookmark(id: number, data: Pick<VideoBookmark, "positionSeconds" | "note">): void;
  deleteBookmark(id: number): void;
  /** Every bookmark in one part — for removing that part. */
  deleteBookmarksOfFile(fileId: number): void;

  // --- Watch positions (migration 0201). Always scoped to one reader.
  /** Every saved position of one reader, newest first. A few dozen rows at most. */
  listWatchPositions(userId: number): WatchPosition[];
  /** Saves (or replaces) the reader's one position in a video. */
  saveWatchPosition(position: Omit<WatchPosition, "updatedAt">): void;
  /** Forgets the reader's position in a video. No-op when there is none. */
  clearWatchPosition(userId: number, videoId: number): void;

  /**
   * Forgets a video in every album, on the favourites list, in every reader's watch
   * positions and in its bookmarks — for a PERMANENT delete only. Recycling keeps them
   * all, so a restore brings them back.
   */
  forgetVideoInCollections(videoId: number): void;

  listPrefillTemplates(): VideoPrefillTemplate[];
  getPrefillTemplateById(id: number): VideoPrefillTemplate | undefined;
  /** NOCASE, matching the unique index — what the name-clash check reads. */
  getPrefillTemplateByName(name: string): VideoPrefillTemplate | undefined;
  /** Inserts (no id) or replaces (id) one template. */
  savePrefillTemplate(input: VideoPrefillTemplateWriteData): VideoPrefillTemplate;
  deletePrefillTemplate(id: number): void;
  setPrefillTemplateEnabled(id: number, isEnabled: boolean): VideoPrefillTemplate;

  // --- Library Entries' saved filters (migration 0207).
  /** By category, then name, case-insensitively. */
  listSavedFilters(): SavedVideoFilter[];
  getSavedFilterById(id: number): SavedVideoFilter | undefined;
  /** NOCASE, matching the unique index: what the name-clash check reads. */
  getSavedFilterByName(name: string): SavedVideoFilter | undefined;
  /** Inserts (no id) or replaces (id) one filter. */
  saveSavedFilter(input: SavedVideoFilterWriteData): SavedVideoFilter;
  deleteSavedFilter(id: number): void;

  // --- Meta Data → Intake Tag parsing (migration 0215).
  /** By input tag, case-insensitively; each with its targets in order. */
  listIntakeTagRules(): IntakeTagRule[];
  getIntakeTagRuleById(id: number): IntakeTagRule | undefined;
  /** NOCASE, matching the unique index: what the clash check reads. */
  getIntakeTagRuleByInput(inputTag: string): IntakeTagRule | undefined;
  /** Inserts (no id) or replaces (id) one rule and its targets, in one transaction. */
  saveIntakeTagRule(input: IntakeTagRuleWriteData): IntakeTagRule;
  /** The rule and its targets. */
  deleteIntakeTagRule(id: number): void;

  // --- Taxonomy combos and their groups (migration 0198) come from
  // `TaxonomyComboRepository` above. `deleteCategory` and `deleteTag` also strip the
  // name from every combo, in the same transaction.
}

/** One level of the folder browser. Same shape as the Document Library's. */
export interface FolderListing {
  path: string;
  parent: string | null;
  folders: string[];
}

export type VideoFolderCheck =
  | { kind: "ok"; path: string }
  | { kind: "not-configured" }
  | { kind: "missing"; path: string }
  | { kind: "not-a-directory"; path: string }
  | { kind: "not-writable"; path: string; reason: string };

/**
 * The share. Every relative path is resolved inside the root it names, and refused if
 * it would land outside it.
 */
export interface VideoLibraryFileStore {
  /**
   * The `.mp4` files at the TOP level of a folder — the intake folder, or a metadata
   * folder (migration-free, 2026-12-07). Sub-folders are not entered.
   */
  listIntake(intakeRoot: string): Promise<IntakeFile[]>;
  /**
   * Every file's name at the top level of a folder (no folders, no dot-files). What a
   * metadata folder's `.nfo` and `fanart.jpg` are found by. Throws a readable error when
   * the folder is missing or cannot be opened.
   */
  listFileNames(root: string): Promise<string[]>;
  /** One file's size, or `undefined` when it is not there (or is a folder). */
  statFile(root: string, relativePath: string): Promise<{ bytes: number } | undefined>;
  /** Reads `length` bytes from `start` — what `inspectMp4` needs. Shorter at end of file. */
  readRange(root: string, relativePath: string, start: number, length: number): Promise<Uint8Array>;
  exists(root: string, relativePath: string): Promise<boolean>;
  /**
   * Moves a file from one root to another, creating the destination folder.
   * A rename when both are on one volume (instant, whatever the size); a copy and
   * delete when they are not.
   */
  moveFile(fromRoot: string, fromRelative: string, toRoot: string, toRelative: string): Promise<void>;
  /**
   * Streams an upload into the TOP level of the intake folder as `fileName`, counting
   * bytes as they arrive and throwing `VideoUploadTooLargeError` past `maxBytes`.
   * Never overwrites. A half-written file is never listed (it is written under a dot
   * name and renamed when complete) and is removed on any failure, including a sender
   * who hangs up.
   */
  saveIntakeUpload(
    intakeRoot: string,
    fileName: string,
    stream: ReadableStream<Uint8Array>,
    maxBytes: number,
  ): Promise<{ byteSize: number }>;
  /** Deletes one file. Not there is not an error. */
  deleteFile(root: string, relativePath: string): Promise<void>;
  writeFile(root: string, relativePath: string, data: Buffer): Promise<void>;
  readFile(root: string, relativePath: string): Promise<Buffer | undefined>;
  /** Removes an EMPTY folder. Not there, or not empty, is not an error. */
  removeEmptyFolder(root: string, relativePath: string): Promise<void>;
  /**
   * Erases a folder by its FULL path, with every file and sub-folder in it. Not there is
   * not an error; a file (not a folder) is refused. No guard of its own on WHICH folder:
   * `eraseIntakeSourceFolder` decides that before calling it — never call it elsewhere.
   */
  deleteFolder(absolutePath: string): Promise<void>;
  /** Whether a folder exists and accepts a write (a probe file, not `access()`). */
  checkFolder(path: string): Promise<VideoFolderCheck>;
  /** The folder browser. An empty path starts at the server's filesystem root. */
  listFolders(absolutePath: string): Promise<FolderListing>;
}

/** Shrinks a picture to fit a box and re-encodes it as JPEG. */
export interface VideoImageProcessor {
  shrinkToJpeg(image: DecodedImage, maxEdge: number): Promise<{ data: Buffer; width: number; height: number }>;
}

/**
 * Grabs a still frame out of a video file on the server (Min, 2026-12-22) — what the
 * browser's `<video>` and canvas do on the forms, for "Autopilot on server". The ffmpeg
 * adapter is `ffmpeg-frame-grabber.ts`.
 */
export interface VideoFrameGrabber {
  /** The frame `seconds` into the file at this FULL path, as JPEG, no edge over `maxEdge`. */
  grabFrame(absolutePath: string, seconds: number, maxEdge: number): Promise<Buffer>;
  /** The tool's version line — Configuration's Test button. Throws when it can't run. */
  version(): Promise<string>;
}

/** The store plus both folders, as every file-touching use-case takes them. */
export interface VideoLibraryFiles {
  store: VideoLibraryFileStore;
  /** `""` when unset — every use-case that needs it refuses with a readable message. */
  libraryRoot: string;
  intakeRoot: string;
}
