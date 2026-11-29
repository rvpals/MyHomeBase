import { z } from "zod";
import { isSafeRelativePath } from "./paths";

// The boundary schemas for the photo lookup. Every adapter (server action, image
// route) parses its raw input through these before anything touches the filesystem.

/**
 * A journal entry's date, `YYYY-MM-DD`.
 *
 * Refined to a real calendar date rather than just the shape, because the whole
 * lookup is string prefix matching -- `2019-06-31` would quietly match nothing and
 * look like an empty archive rather than like bad input.
 */
export const photoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD.")
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  }, "Not a real calendar date.");

/**
 * A path relative to the photo root, as it arrives from a browser.
 *
 * The traversal guard runs HERE as well as in the file store, deliberately: the store
 * refuses an unsafe path, but a request that never gets that far produces a clean 400
 * instead of relying on a downstream `undefined` being handled correctly.
 */
export const photoRelativePathSchema = z
  .string()
  .min(1)
  .max(1024)
  .refine((value) => isSafeRelativePath(value), "Path is outside the photo folder.");

/**
 * The thumbnail route's optional `size` parameter: one of the named sizes in
 * `PHOTO_THUMBNAIL_SIZES`, never a number, so a request can't ask for an arbitrary render.
 */
export const photoThumbnailSizeSchema = z.enum(["strip", "card"]);

/** What the card sends to look up the folders for one entry's date. */
export const photoFolderLookupSchema = z.object({
  date: photoDateSchema,
});

/**
 * A span of dates, `from` on or before `to`.
 *
 * The refinement is what stops an inverted range reaching the archive: `to < from`
 * matches nothing, so without it a mis-ordered range would look like an empty photo
 * folder rather than like bad input -- the same reasoning as `photoDateSchema`'s
 * real-calendar-date check.
 *
 * A single day is the legal range `date..date`, which is how the day button is
 * expressed: one schema, one use-case, no second code path to keep in step.
 */
export const photoRangeSchema = z
  .object({
    from: photoDateSchema,
    to: photoDateSchema,
  })
  .refine((value) => value.from <= value.to, {
    message: "The range's start must be on or before its end.",
    path: ["to"],
  });

/** What the card sends to open one folder. */
export const photoFolderContentsSchema = z.object({
  date: photoDateSchema,
  relativePath: photoRelativePathSchema,
  /**
   * Show every photo in the folder instead of only the date's matches.
   *
   * The month-folder escape hatch: when an EXIF scan matches nothing, the card offers
   * "show all photos from June 2019" rather than leaving a dead end. Ignored for a day
   * folder, where every photo already matches.
   */
  includeAll: z.boolean().default(false),
});

/**
 * What the component sends to open one folder found by a RANGE lookup.
 *
 * The range version of `photoFolderContentsSchema`. Separate rather than a single
 * schema with optional fields, so an adapter cannot pass neither and have the scan
 * quietly match nothing: each boundary states which question it is asking.
 */
export const photoRangeContentsSchema = z.object({
  from: photoDateSchema,
  to: photoDateSchema,
  relativePath: photoRelativePathSchema,
  includeAll: z.boolean().default(false),
}).refine((value) => value.from <= value.to, {
  message: "The range's start must be on or before its end.",
  path: ["to"],
});

/**
 * What the viewer sends to read one folder in full.
 *
 * A path and nothing else -- no `date`, no `from`/`to`. That absence is the point: this
 * is the boundary for "show me this folder", and a schema with an optional date would
 * let a caller pass one and quietly get a filtered answer from an unfiltered use-case.
 */
export const photoFolderAllSchema = z.object({
  relativePath: photoRelativePathSchema,
});

/**
 * One photograph to inspect, for `readPhotoDetails`.
 *
 * A file path where `photoFolderAllSchema` takes a folder path, but the same
 * `photoRelativePathSchema` guards both -- the traversal rules are identical and the
 * distinction between a file and a folder is not something a string can carry. The
 * use-case re-checks the path itself before any read.
 */
export const photoDetailsSchema = z.object({
  relativePath: photoRelativePathSchema,
});

/**
 * One level of the archive to browse, for `listArchiveFolder`.
 *
 * The one boundary where a BLANK path is legal: `""` is the archive root, the top of the
 * viewer's Browse tree. Every non-blank path goes through the same traversal guard as
 * `photoRelativePathSchema`.
 */
export const photoBrowseSchema = z.object({
  relativePath: z
    .string()
    .max(1024)
    .refine(
      (value) => value === "" || isSafeRelativePath(value),
      "Path is outside the photo folder.",
    ),
});

export type PhotoBrowseInput = z.infer<typeof photoBrowseSchema>;
export type PhotoFolderLookupInput = z.infer<typeof photoFolderLookupSchema>;
export type PhotoFolderContentsInput = z.infer<typeof photoFolderContentsSchema>;
export type PhotoFolderAllInput = z.infer<typeof photoFolderAllSchema>;
export type PhotoDetailsInput = z.infer<typeof photoDetailsSchema>;
export type PhotoRangeInput = z.infer<typeof photoRangeSchema>;
export type PhotoRangeContentsInput = z.infer<typeof photoRangeContentsSchema>;
