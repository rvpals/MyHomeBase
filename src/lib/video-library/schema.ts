// The zod schemas for everything crossing into the Video Library — from a server action,
// a route handler, or the CLI. All of them parse with these, which is what makes a video
// filed from the terminal identical to one filed in the browser.
//
// Pure, with no Node imports, so a client component may import this leaf directly
// (the barrel re-exports the repository and must not reach the browser).

import { z } from "zod";
import { imageUploadSchema } from "@/lib/shared/image-upload";
import { isVideoFileName, VIDEO_EXTENSIONS_TEXT } from "@/lib/video/formats";

/** The languages a video can be in. Fixed in code; Japanese is the default. */
export const VIDEO_LANGUAGES = ["japanese", "chinese", "english"] as const;
export type VideoLanguage = (typeof VIDEO_LANGUAGES)[number];
export const DEFAULT_VIDEO_LANGUAGE: VideoLanguage = "japanese";

/** What a language reads as on screen. */
export const VIDEO_LANGUAGE_LABELS: Record<VideoLanguage, string> = {
  japanese: "Japanese",
  chinese: "Chinese",
  english: "English",
};

/**
 * A video title's longest length: 400 (Min, 2026-12-22; was 200). `title` is plain TEXT
 * in `vid_videos` with no length check, so this is the only limit — no migration.
 */
export const VIDEO_TITLE_MAX_LENGTH = 400;

/**
 * A parsed title cut to fit the limit (Min, 2026-12-22): trimmed, then simply cut at
 * `VIDEO_TITLE_MAX_LENGTH` — no `…`, no error — so a long `.nfo` or folder-name title
 * never stops a filing. Never cuts a character in half: a lone high surrogate left at
 * the cut is dropped too.
 */
export function fitVideoTitle(text: string): string {
  const trimmed = text.trim();
  if (trimmed.length <= VIDEO_TITLE_MAX_LENGTH) return trimmed;
  let cut = trimmed.slice(0, VIDEO_TITLE_MAX_LENGTH);
  if (/[\ud800-\udbff]$/.test(cut)) cut = cut.slice(0, -1);
  return cut.trimEnd();
}
export const VIDEO_DESCRIPTION_MAX_LENGTH = 5_000;
export const VIDEO_CODE_MAX_LENGTH = 40;

/** At most three screenshots per video, besides the one thumbnail. */
export const VIDEO_MAX_SCREENSHOTS = 3;

/** Longest edge, in pixels, after shrinking. Smaller pictures are never enlarged. */
export const VIDEO_THUMBNAIL_MAX_EDGE = 640;
export const VIDEO_SCREENSHOT_MAX_EDGE = 1280;

/**
 * The ceiling on one picture BEFORE it is shrunk, on the decoded bytes.
 *
 * 10 MB rather than more because the picture arrives as base64 inside a server action,
 * whose body is capped at 16 MB (`next.config` → `serverActions.bodySizeLimit`), and
 * base64 is a third larger than the bytes it carries. A phone photo is 3–6 MB.
 */
export const VIDEO_IMAGE_MAX_UPLOAD_BYTES = 10 * 1024 * 1024;

/** A category or tag name. Same rule as the Document Library's. */
const taxonomyNameSchema = z
  .string()
  .trim()
  .min(1, "Give it a name.")
  .max(60, "Keep the name under 60 characters.");

/** A video's own category/tag list: blanks dropped, not refused (they come from a chip picker). */
export const taxonomyListSchema = z
  .array(z.string())
  .default([])
  .transform((names) => names.map((name) => name.trim()).filter((name) => name !== ""))
  .pipe(z.array(taxonomyNameSchema).max(50, "That is too many for one video."));

export const VIDEO_ACTOR_NAME_MAX = 100;
export const VIDEO_ACTORS_MAX = 50;

/** One video's actors (migration 0205), in the order given. */
export function normalizeActorNames(names: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of names) {
    const name = raw.trim().replace(/\s+/g, " ");
    const key = name.toLowerCase();
    if (name === "" || seen.has(key)) continue;
    seen.add(key);
    result.push(name);
  }
  return result;
}

/**
 * A video's actors (migration 0205): a free list, in the order given (the lead first).
 * Blanks and repeats (ignoring case) are dropped rather than refused, as a chip picker's
 * are; a name too long, or too many names, is refused.
 */
export const actorListSchema = z
  .array(z.string())
  .default([])
  .transform(normalizeActorNames)
  .pipe(
    z
      .array(z.string().max(VIDEO_ACTOR_NAME_MAX, `Keep an actor's name under ${VIDEO_ACTOR_NAME_MAX} characters.`))
      .max(VIDEO_ACTORS_MAX, `A video can list at most ${VIDEO_ACTORS_MAX} actors.`),
  );

/** One actor's name at the boundary: trimmed, inner spaces collapsed, never blank. */
export const actorNameSchema = z
  .string()
  .transform((value) => value.trim().replace(/\s+/g, " "))
  .pipe(
    z
      .string()
      .min(1, "Give the actor a name.")
      .max(VIDEO_ACTOR_NAME_MAX, `Keep an actor's name under ${VIDEO_ACTOR_NAME_MAX} characters.`),
  );

export const VIDEO_ACTOR_DESCRIPTION_MAX = 1_000;

/** Adding an actor, or saving their description (migration 0206). */
export const saveVideoActorSchema = z.object({
  name: actorNameSchema,
  description: z
    .string()
    .trim()
    .max(VIDEO_ACTOR_DESCRIPTION_MAX, "Keep the description under 1,000 characters.")
    .default(""),
});
export type SaveVideoActorInput = z.input<typeof saveVideoActorSchema>;

/** Renaming an actor everywhere; onto an existing name, the two merge. */
export const renameVideoActorSchema = z.object({ from: actorNameSchema, to: actorNameSchema });
export type RenameVideoActorInput = z.input<typeof renameVideoActorSchema>;

/** The heart on a performer (migration 0209). */
export const setVideoActorFavoriteSchema = z.object({ name: actorNameSchema, isFavorite: z.boolean() });
export type SetVideoActorFavoriteInput = z.input<typeof setVideoActorFavoriteSchema>;

/** Longest edge of a stored headshot, in pixels. */
export const VIDEO_ACTOR_HEADSHOT_MAX_EDGE = 400;

/** Creating or renaming a category/tag on the Categories & Tags screen. */
export const videoTaxonomySchema = z.object({
  name: taxonomyNameSchema,
  description: z.string().trim().max(500, "Keep the description under 500 characters.").default(""),
});
export type VideoTaxonomyInput = z.infer<typeof videoTaxonomySchema>;

/** Merging tags on the Meta Data screen: two or more old names into one, new or existing. */
export const mergeVideoTagsSchema = z.object({
  from: z
    .array(taxonomyNameSchema)
    .transform((names) => names.filter((name, index) => names.findIndex((n) => n.toLowerCase() === name.toLowerCase()) === index))
    .refine((names) => names.length >= 2, "Pick at least two tags to merge."),
  to: taxonomyNameSchema,
});
export type MergeVideoTagsInput = z.input<typeof mergeVideoTagsSchema>;

/**
 * Renaming one category or tag everywhere (Min, 2026-12-23) — for fixing a typo. Onto a
 * name already in use the two merge; changing only the case re-spells.
 */
export const renameVideoTaxonomySchema = z.object({ from: taxonomyNameSchema, to: taxonomyNameSchema });
export type RenameVideoTaxonomyInput = z.input<typeof renameVideoTaxonomySchema>;

/**
 * The commercial id, e.g. `3DVR-344`. Optional — a home video has none.
 *
 * Upper-cased on the way in, because codes are written upper-case on the box and the
 * file is named after it: `sivr-123` and `SIVR-123` are one video, and storing both
 * spellings would defeat the duplicate check.
 *
 * Restricted to letters, digits, `-`, `_` and `.` because it becomes a file name on the
 * NAS. A space or a slash in a code would be the first thing to break a path.
 */
export const videoCodeSchema = z
  .string()
  .trim()
  .max(VIDEO_CODE_MAX_LENGTH, `Keep the video ID under ${VIDEO_CODE_MAX_LENGTH} characters.`)
  .regex(/^[A-Za-z0-9._-]*$/, "A video ID may use only letters, digits, - _ and .")
  .refine((value) => !/^\.+$/.test(value), "That is not a usable video ID.")
  .transform((value) => value.toUpperCase());

/** The fields a reader types, shared by filing and editing. */
const videoFieldsSchema = z.object({
  videoCode: videoCodeSchema.default(""),
  title: z
    .string()
    .trim()
    .min(1, "Give the video a title.")
    .max(VIDEO_TITLE_MAX_LENGTH, `Keep the title under ${VIDEO_TITLE_MAX_LENGTH} characters.`),
  description: z
    .string()
    .trim()
    .max(VIDEO_DESCRIPTION_MAX_LENGTH, "Keep the description under 5,000 characters.")
    .default(""),
  durationSeconds: z.number().int().min(0).max(7 * 24 * 3600).default(0),
  isVr: z.boolean().default(false),
  language: z.enum(VIDEO_LANGUAGES).default(DEFAULT_VIDEO_LANGUAGE),
  hasCaptions: z.boolean().default(false),
  categories: taxonomyListSchema,
  tags: taxonomyListSchema,
  actors: actorListSchema,
});

/**
 * A file name in the intake folder: one top-level video (any of `VIDEO_CONTAINERS`:
 * .mp4, .m4v, .mov, .mkv, .webm — V19 — and .avi, catalogue only), no path.
 *
 * The separators are refused here as well as by the file store's own guard — this is
 * the boundary, and a name with a slash in it cannot be a top-level file anyway.
 */
export const intakeFileNameSchema = z
  .string()
  .trim()
  .min(1, "Pick a file from the intake folder.")
  .max(255)
  .refine((value) => !/[\\/\0]/.test(value), "That is not a file in the intake folder.")
  .refine((value) => !/^\.\.?$/.test(value), "That is not a file in the intake folder.")
  .refine((value) => isVideoFileName(value), `Only ${VIDEO_EXTENSIONS_TEXT} files can be filed.`);

/**
 * The largest file the Intake screen's "Upload a file" accepts (Min, 2026-12-06). Bigger
 * files go into the NAS intake folder directly. Enforced in the browser before sending,
 * and again by the server as the bytes arrive — the server check is the one that counts.
 */
export const VIDEO_INTAKE_MAX_UPLOAD_BYTES = 500 * 1024 * 1024;

/** An uploaded file is larger than the cap. Its own class so the route can answer 413. */
export class VideoUploadTooLargeError extends Error {
  constructor(readonly maxBytes: number) {
    super(`That file is larger than the ${Math.round(maxBytes / (1024 * 1024))} MB upload limit.`);
    this.name = "VideoUploadTooLargeError";
  }
}

export function isVideoUploadTooLargeError(error: unknown): error is VideoUploadTooLargeError {
  return error instanceof VideoUploadTooLargeError;
}

/**
 * The name an uploaded file lands under in the intake folder: an intake file name that
 * also does not start with a dot — the intake listing skips dotfiles (and the upload's
 * own in-progress file is one), so a dotfile upload would arrive and never be listed.
 */
export const intakeUploadFileNameSchema = intakeFileNameSchema.refine(
  (value) => !value.startsWith("."),
  "A file name cannot start with a dot.",
);

/** The most parts one video may have. A VR release is 3–4; this is far past any real one. */
export const VIDEO_MAX_PARTS = 20;

/** Several intake files, in play order, none named twice. */
export const intakeFileNamesSchema = z
  .array(intakeFileNameSchema)
  .min(1, "Pick at least one file from the intake folder.")
  .max(VIDEO_MAX_PARTS, `A video can have at most ${VIDEO_MAX_PARTS} parts.`)
  .refine(
    (names) => new Set(names.map((name) => name.toLowerCase())).size === names.length,
    "The same file is picked twice.",
  );

/** Filing one or more intake files as a new video — several files are its parts, in order. */
/**
 * A metadata folder picked anywhere on the NAS (Min, 2026-12-07): a full server path —
 * `/volume1/...`, `C:\...` or `\\server\share\...`. Only its top-level files are ever
 * read or moved, each through the file store's `resolveInside`.
 */
export const intakeSourceFolderSchema = z
  .string()
  .trim()
  .min(1, "Pick a folder.")
  .max(1000, "That path is too long.")
  .refine((value) => !value.includes("\0"), "That is not a folder path.")
  .refine((value) => /^(\/|[A-Za-z]:[\\/]|\\\\)/.test(value), "Pick a folder by its full path.");

/** The longest personal note (migration 0202): a paragraph or two, not a document. */
export const VIDEO_PERSONAL_NOTE_MAX = 2000;

/** A personal rating: 1–5 stars, 0 = not rated. */
const personalRatingSchema = z.number().int().min(0, "A rating is 0 to 5 stars.").max(5, "A rating is 0 to 5 stars.");

const personalNoteSchema = z
  .string()
  .trim()
  .max(VIDEO_PERSONAL_NOTE_MAX, `A personal note is at most ${VIDEO_PERSONAL_NOTE_MAX} characters.`);

export const fileVideoSchema = videoFieldsSchema.extend({
  intakeFileNames: intakeFileNamesSchema,
  /**
   * Where the files are: omitted for the intake folder; a metadata folder's full path
   * otherwise. `intakeFileNames` are then that folder's top-level files.
   */
  sourceFolder: intakeSourceFolderSchema.optional(),
  /**
   * The personal rating and note (migration 0202), set while filing (Min, 2026-12-10).
   * Only here, never on `videoFieldsSchema`: Edit's Save uses that, and carrying them
   * there would overwrite what the Personal tab saved on its own.
   */
  personalRating: personalRatingSchema.default(0),
  personalNote: personalNoteSchema.default(""),
});
export type FileVideoInput = z.input<typeof fileVideoSchema>;

/**
 * A folder INSIDE the intake folder, for "Pick files on the NAS" (Min, 2026-12-10): a
 * path relative to it, `""` being the intake folder itself. Never absolute, never `..` —
 * the browser cannot leave the intake folder. Normalised to forward slashes.
 */
export const intakePickFolderSchema = z
  .string()
  .max(1000, "That path is too long.")
  .transform((value) => value.trim().replace(/\\/g, "/").split("/").filter((s) => s !== "" && s !== ".").join("/"))
  .refine((value) => !value.includes("\0"), "That is not a folder path.")
  .refine((value) => !/^[A-Za-z]:/.test(value) && !value.split("/").includes(".."), "Pick a folder inside the intake folder.");

/**
 * Filing picked files: the parts are top-level files of `pickFolder`. Their `.nfo` and
 * `<ID>.jpg` are found again on the server from the first part's name — never taken
 * from the browser — so a crafted request cannot move or delete any other file.
 */
export const filePickedVideoSchema = fileVideoSchema.omit({ sourceFolder: true }).extend({
  pickFolder: intakePickFolderSchema,
});
export type FilePickedVideoInput = z.input<typeof filePickedVideoSchema>;

/** The most files one short-video batch call files (Min, 2026-12-11). The screen sends bigger selections in chunks. */
export const SHORT_VIDEO_BATCH_MAX = 500;

/**
 * Filing short videos in a batch (Min, 2026-12-11): each file becomes its own one-part
 * video with no video ID, titled by its file name, all sharing the batch's categories and
 * tags. The files are top-level files of `pickFolder`, inside the intake folder. An empty
 * category list files under Short Video (`fileShortVideos`).
 */
export const fileShortVideosSchema = z.object({
  pickFolder: intakePickFolderSchema,
  intakeFileNames: z
    .array(intakeFileNameSchema)
    .min(1, "Tick at least one video file.")
    .max(SHORT_VIDEO_BATCH_MAX, `File at most ${SHORT_VIDEO_BATCH_MAX} videos at a time.`)
    .refine(
      (names) => new Set(names.map((name) => name.toLowerCase())).size === names.length,
      "The same file is ticked twice.",
    ),
  categories: taxonomyListSchema,
  tags: taxonomyListSchema,
});
export type FileShortVideosInput = z.input<typeof fileShortVideosSchema>;

/**
 * "Upload several files" (Min, 2026-12-29): the uploads to delete again — those that
 * failed to file, or that the reader removed before filing. Top-level video files of the
 * intake folder only, by bare name: no path, no folder, never the library.
 */
export const discardIntakeUploadsSchema = z.object({
  fileNames: z
    .array(intakeFileNameSchema)
    .min(1, "Name at least one file to delete.")
    .max(SHORT_VIDEO_BATCH_MAX, `Delete at most ${SHORT_VIDEO_BATCH_MAX} files at a time.`),
});

export type DiscardIntakeUploadsInput = z.input<typeof discardIntakeUploadsSchema>;

/** Adding intake files to a filed video, as its next parts. */
export const addVideoPartsSchema = z.object({
  videoId: z.number().int().positive(),
  intakeFileNames: intakeFileNamesSchema,
});
export type AddVideoPartsInput = z.input<typeof addVideoPartsSchema>;

/** A video's parts in their new order: every part id, once each. */
export const reorderVideoPartsSchema = z.object({
  videoId: z.number().int().positive(),
  fileIds: z.array(z.number().int().positive()).min(1).max(VIDEO_MAX_PARTS),
});
export type ReorderVideoPartsInput = z.input<typeof reorderVideoPartsSchema>;

/** Editing a video's own fields: a full replace, not a patch. The file never moves. */
export const updateVideoSchema = videoFieldsSchema.extend({
  id: z.number().int().positive(),
});
export type UpdateVideoInput = z.input<typeof updateVideoSchema>;

/**
 * Deleting a video.
 *
 * `deleteFile: false` (the default) sends the entry to the bin and leaves its files where
 * they are, so a restore just works. `true` is permanent: the entry, every part's .mp4
 * and its screenshots all go, and the bin is skipped — a bin row pointing at deleted
 * files would only promise a restore it cannot keep.
 */
export const deleteVideoSchema = z.object({
  id: z.number().int().positive(),
  deleteFile: z.boolean().default(false),
});
export type DeleteVideoInput = z.input<typeof deleteVideoSchema>;

/** Removing bin rows for good, with the same choice about the files. */
export const purgeRecycledVideosSchema = z.object({
  recycledIds: z.array(z.number().int().positive()).min(1).max(500),
  deleteFiles: z.boolean().default(false),
});
export type PurgeRecycledVideosInput = z.input<typeof purgeRecycledVideosSchema>;

/**
 * `relocateLegacyScreenshots` and `relocateLegacyThumbnails`: with `dryRun`, report what
 * would move and change nothing.
 */
export const relocateScreenshotsSchema = z.object({
  dryRun: z.boolean().default(false),
});
export type RelocateScreenshotsInput = z.input<typeof relocateScreenshotsSchema>;

/** `all`, only VR, or only flat. */
export const VIDEO_KIND_FILTERS = ["all", "vr", "flat"] as const;
export type VideoKindFilter = (typeof VIDEO_KIND_FILTERS)[number];

/** The list filter. An empty filter is everything. */
export const videoFilterSchema = z.object({
  /** Matched against code, title, description, actors (0205) and bookmark notes (0203), case-insensitively. */
  search: z.string().trim().max(200).default(""),
  categories: taxonomyListSchema,
  tags: taxonomyListSchema,
  /** Each one narrows: two actors mean "has both" (0205). */
  actors: actorListSchema,
  kind: z.enum(VIDEO_KIND_FILTERS).catch("all").default("all"),
});
export type VideoFilterInput = z.infer<typeof videoFilterSchema>;

/** A picture on its way in, for the thumbnail or a screenshot. */
export const videoImageUploadSchema = z.object({
  videoId: z.number().int().positive(),
  image: imageUploadSchema,
});
export type VideoImageUploadInput = z.infer<typeof videoImageUploadSchema>;

// --- Albums and favourites (migration 0196) -----------------------------------------

/** The most videos one album call may name — a bulk "Add to album" of a long list. */
export const VIDEO_ALBUM_BATCH_MAX = 500;

const videoIdListSchema = z
  .array(z.number().int().positive())
  .min(1, "Pick at least one video.")
  .max(VIDEO_ALBUM_BATCH_MAX, `At most ${VIDEO_ALBUM_BATCH_MAX} videos at a time.`);

/** Creating (no id) or renaming (id) an album. */
export const saveVideoAlbumSchema = z.object({
  id: z.number().int().positive().optional(),
  name: z.string().trim().min(1, "Give the album a name.").max(100, "Keep the album name under 100 characters."),
  description: z.string().trim().max(1_000, "Keep the description under 1,000 characters.").default(""),
});
export type SaveVideoAlbumInput = z.input<typeof saveVideoAlbumSchema>;

/** Videos to add to, or take out of, one album. */
export const albumVideosSchema = z.object({
  albumId: z.number().int().positive(),
  videoIds: videoIdListSchema,
});
export type AlbumVideosInput = z.input<typeof albumVideosSchema>;

/** An album's videos in their new order: every video in it, once each. */
export const reorderAlbumSchema = albumVideosSchema;
export type ReorderAlbumInput = z.input<typeof reorderAlbumSchema>;

/** Starring or un-starring videos — one, or a bulk selection. */
/** The longest bookmark note (migration 0203): a line or two, typed mid-video. */
export const VIDEO_BOOKMARK_NOTE_MAX = 500;

const bookmarkNoteSchema = z
  .string()
  .trim()
  .max(VIDEO_BOOKMARK_NOTE_MAX, `A bookmark note is at most ${VIDEO_BOOKMARK_NOTE_MAX} characters.`);
const bookmarkSecondsSchema = z.number().finite().min(0, "A bookmark can't be before the start.").max(7 * 24 * 3600);

/** A new bookmark: the part by its place in play order, as the player knows it. */
export const createBookmarkSchema = z.object({
  videoId: z.number().int().positive(),
  partIndex: z.number().int().min(0).max(VIDEO_MAX_PARTS - 1).default(0),
  positionSeconds: bookmarkSecondsSchema,
  note: bookmarkNoteSchema.default(""),
});
export type CreateBookmarkInput = z.input<typeof createBookmarkSchema>;

/** An edit: the time, the note, or both; whichever is left out keeps its value. */
export const updateBookmarkSchema = z
  .object({
    id: z.number().int().positive(),
    positionSeconds: bookmarkSecondsSchema.optional(),
    note: bookmarkNoteSchema.optional(),
  })
  .refine((input) => input.positionSeconds !== undefined || input.note !== undefined, "Nothing to change.");
export type UpdateBookmarkInput = z.input<typeof updateBookmarkSchema>;

/**
 * A change to a video's personal rating and/or note (migration 0202). Either may be left
 * out and keeps its stored value: the star saves on a click and the note on blur, each on
 * its own, so neither must carry (and clobber) the other.
 */
export const videoPersonalSchema = z
  .object({
    videoId: z.number().int().positive(),
    /** 1–5 stars; 0 clears the rating. */
    rating: personalRatingSchema.optional(),
    note: personalNoteSchema.optional(),
  })
  .refine((input) => input.rating !== undefined || input.note !== undefined, "Nothing to change.");
export type VideoPersonalInput = z.input<typeof videoPersonalSchema>;

/**
 * One position report from the player (migration 0201). Bounded at a week, like a
 * video's length: a player that reports nonsense is refused rather than stored.
 */
export const watchPositionInputSchema = z.object({
  videoId: z.number().int().positive(),
  partIndex: z.number().int().min(0).max(VIDEO_MAX_PARTS - 1),
  positionSeconds: z.number().finite().min(0).max(7 * 24 * 3600),
  durationSeconds: z.number().finite().min(0).max(7 * 24 * 3600),
});
export type WatchPositionInput = z.input<typeof watchPositionInputSchema>;

export const setFavoriteSchema = z.object({
  videoIds: videoIdListSchema,
  isFavorite: z.boolean(),
});
export type SetFavoriteInput = z.input<typeof setFavoriteSchema>;

/** The note on a favourite. Blank clears it. */
export const favoriteNoteSchema = z.object({
  videoId: z.number().int().positive(),
  note: z.string().trim().max(500, "Keep the note under 500 characters.").default(""),
});
export type FavoriteNoteInput = z.input<typeof favoriteNoteSchema>;

/** The folder settings' value. Blank clears it. */
export const videoFolderSchema = z.string().trim().max(500, "That path is too long.");

/** `5405` -> `1:30:05`; `125` -> `2:05`; `0` -> `—`. */
export function formatDuration(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return "—";
  const rounded = Math.round(totalSeconds);
  const hours = Math.floor(rounded / 3600);
  const minutes = Math.floor((rounded % 3600) / 60);
  const seconds = rounded % 60;
  const twoDigits = (value: number) => String(value).padStart(2, "0");
  return hours > 0 ? `${hours}:${twoDigits(minutes)}:${twoDigits(seconds)}` : `${minutes}:${twoDigits(seconds)}`;
}

/**
 * `1:30:05`, `90:05`, `5405` or `1h30m` back into seconds; `undefined` when unreadable.
 * What the editor's length box accepts, so a reader can type it the way they read it.
 */
export function parseDuration(text: string): number | undefined {
  const value = text.trim();
  if (value === "" || value === "—") return 0;
  if (/^\d+$/.test(value)) return Number(value);
  const clock = /^(?:(\d+):)?(\d{1,3}):(\d{1,2})$/.exec(value);
  if (clock) {
    const [, hours, minutes, seconds] = clock;
    if (Number(seconds) >= 60) return undefined;
    return Number(hours ?? 0) * 3600 + Number(minutes) * 60 + Number(seconds);
  }
  const words = /^(?:(\d+)h)?\s*(?:(\d+)m)?\s*(?:(\d+)s)?$/i.exec(value);
  if (words && (words[1] || words[2] || words[3])) {
    return Number(words[1] ?? 0) * 3600 + Number(words[2] ?? 0) * 60 + Number(words[3] ?? 0);
  }
  return undefined;
}
