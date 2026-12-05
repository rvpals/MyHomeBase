// The zod schemas for everything crossing into the Video Library — from a server action,
// a route handler, or the CLI. All of them parse with these, which is what makes a video
// filed from the terminal identical to one filed in the browser.
//
// Pure, with no Node imports, so a client component may import this leaf directly
// (the barrel re-exports the repository and must not reach the browser).

import { z } from "zod";
import { imageUploadSchema } from "@/lib/shared/image-upload";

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

export const VIDEO_TITLE_MAX_LENGTH = 200;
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

/** Creating or renaming a category/tag on the Categories & Tags screen. */
export const videoTaxonomySchema = z.object({
  name: taxonomyNameSchema,
  description: z.string().trim().max(500, "Keep the description under 500 characters.").default(""),
});
export type VideoTaxonomyInput = z.infer<typeof videoTaxonomySchema>;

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
});

/**
 * A file name in the intake folder: one top-level `.mp4`, no path.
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
  .refine((value) => /\.mp4$/i.test(value), "Only .mp4 files can be filed.");

/** Filing one intake file as a new video. */
export const fileVideoSchema = videoFieldsSchema.extend({
  intakeFileName: intakeFileNameSchema,
});
export type FileVideoInput = z.input<typeof fileVideoSchema>;

/** Editing a video's own fields: a full replace, not a patch. The file never moves. */
export const updateVideoSchema = videoFieldsSchema.extend({
  id: z.number().int().positive(),
});
export type UpdateVideoInput = z.input<typeof updateVideoSchema>;

/**
 * Deleting a video.
 *
 * `deleteFile: false` (the default) sends the entry to the bin and leaves the file where
 * it is, so a restore just works. `true` is permanent: the entry, the .mp4 and its
 * screenshots all go, and the bin is skipped — a bin row pointing at a deleted file
 * would only promise a restore it cannot keep.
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

/** `all`, only VR, or only flat. */
export const VIDEO_KIND_FILTERS = ["all", "vr", "flat"] as const;
export type VideoKindFilter = (typeof VIDEO_KIND_FILTERS)[number];

/** The list filter. An empty filter is everything. */
export const videoFilterSchema = z.object({
  /** Matched against code, title and description, case-insensitively. */
  search: z.string().trim().max(200).default(""),
  categories: taxonomyListSchema,
  tags: taxonomyListSchema,
  kind: z.enum(VIDEO_KIND_FILTERS).catch("all").default("all"),
});
export type VideoFilterInput = z.infer<typeof videoFilterSchema>;

/** A picture on its way in, for the thumbnail or a screenshot. */
export const videoImageUploadSchema = z.object({
  videoId: z.number().int().positive(),
  image: imageUploadSchema,
});
export type VideoImageUploadInput = z.infer<typeof videoImageUploadSchema>;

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
