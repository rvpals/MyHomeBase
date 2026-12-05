// The interfaces the Video Library's use-cases depend on. The real implementations are
// wired in `src/lib/wiring.ts`; the tests wire in the fakes from `test-fakes.ts`.

import type { DecodedImage } from "@/lib/shared/image-upload";
import type { VideoPrefillTemplate, VideoPrefillTemplateWriteData } from "./prefill";
import type { VideoFilterInput, VideoLanguage } from "./schema";
import type {
  IntakeFile,
  RecycledVideo,
  Video,
  VideoScreenshot,
  VideoTaxonomyItem,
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
}

/** Filing adds what only the move knows: where the file went, and how big it is. */
export interface VideoCreateData extends VideoWriteData {
  originalFileName: string;
  relativePath: string;
  fileSizeBytes: number;
  createdBy: number | null;
}

export interface ScreenshotWriteData {
  videoId: number;
  relativePath: string;
  width: number;
  height: number;
  byteSize: number;
  sortOrder: number;
}

export interface VideoLibraryRepository {
  /** The list, most recently touched first. An empty filter is everything. */
  listVideos(filter: VideoFilterInput): Video[];
  getVideoById(id: number): Video | undefined;
  /** A live video with this code, matched case-insensitively. Never called with `""`. */
  findVideoByCode(videoCode: string): Video | undefined;
  /** Whether a live video OR a binned one already holds this path. */
  isRelativePathTaken(relativePath: string): boolean;
  createVideo(input: VideoCreateData): Video;
  /** A full replace of the video's own fields and its taxonomy. The file is untouched. */
  updateVideo(id: number, input: VideoWriteData): Video;
  /** Deletes the video, its pairings and its screenshot rows in one transaction. */
  deleteVideo(id: number): void;

  getThumbnail(videoId: number): DecodedImage | undefined;
  setThumbnail(videoId: number, image: DecodedImage | null): void;

  listScreenshots(videoId: number): VideoScreenshot[];
  getScreenshotById(id: number): VideoScreenshot | undefined;
  addScreenshot(input: ScreenshotWriteData): VideoScreenshot;
  deleteScreenshot(id: number): void;

  listCategories(): VideoTaxonomyItem[];
  listTags(): VideoTaxonomyItem[];
  /** Creates it, or returns the existing row. An empty description never wipes one. */
  upsertCategory(name: string, description: string): VideoTaxonomyItem;
  upsertTag(name: string, description: string): VideoTaxonomyItem;
  deleteCategory(name: string): void;
  deleteTag(name: string): void;
  getCategoryIcon(name: string): DecodedImage | undefined;
  getTagIcon(name: string): DecodedImage | undefined;
  setCategoryIcon(name: string, image: DecodedImage | null): void;
  setTagIcon(name: string, image: DecodedImage | null): void;

  /**
   * Moves one video into the bin — row, taxonomy, screenshot rows and thumbnail — in
   * one transaction. The files are not touched: they stay where they are so a restore
   * finds them. Returns the bin row's id.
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

  listPrefillTemplates(): VideoPrefillTemplate[];
  getPrefillTemplateById(id: number): VideoPrefillTemplate | undefined;
  /** NOCASE, matching the unique index — what the name-clash check reads. */
  getPrefillTemplateByName(name: string): VideoPrefillTemplate | undefined;
  /** Inserts (no id) or replaces (id) one template. */
  savePrefillTemplate(input: VideoPrefillTemplateWriteData): VideoPrefillTemplate;
  deletePrefillTemplate(id: number): void;
  setPrefillTemplateEnabled(id: number, isEnabled: boolean): VideoPrefillTemplate;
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
  /** The `.mp4` files at the TOP level of the intake folder. Sub-folders are not entered. */
  listIntake(intakeRoot: string): Promise<IntakeFile[]>;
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
  /** Deletes one file. Not there is not an error. */
  deleteFile(root: string, relativePath: string): Promise<void>;
  writeFile(root: string, relativePath: string, data: Buffer): Promise<void>;
  readFile(root: string, relativePath: string): Promise<Buffer | undefined>;
  /** Removes an EMPTY folder. Not there, or not empty, is not an error. */
  removeEmptyFolder(root: string, relativePath: string): Promise<void>;
  /** Whether a folder exists and accepts a write (a probe file, not `access()`). */
  checkFolder(path: string): Promise<VideoFolderCheck>;
  /** The folder browser. An empty path starts at the server's filesystem root. */
  listFolders(absolutePath: string): Promise<FolderListing>;
}

/** Shrinks a picture to fit a box and re-encodes it as JPEG. */
export interface VideoImageProcessor {
  shrinkToJpeg(image: DecodedImage, maxEdge: number): Promise<{ data: Buffer; width: number; height: number }>;
}

/** The store plus both folders, as every file-touching use-case takes them. */
export interface VideoLibraryFiles {
  store: VideoLibraryFileStore;
  /** `""` when unset — every use-case that needs it refuses with a readable message. */
  libraryRoot: string;
  intakeRoot: string;
}
