import { z } from "zod";
import { photoRelativePathSchema } from "@/lib/journal-photos/schema";
import { DEPENDENCY_IDS } from "./dependency-checks";
import { CHECK_SOURCE_IDS, DEFAULT_R18_CHECK_VIDEO_ID } from "./r18-diagnosis";

/**
 * Input for `runR18Check` (Min, 2026-12-23): the video ID to look up on r18.dev. Blank
 * = the well-known default. Letters, digits, `-` and `_` only — it goes into a URL.
 */
export const r18CheckSchema = z.object({
  videoId: z
    .string()
    .trim()
    .max(40, "A video ID is at most 40 characters.")
    .regex(/^[A-Za-z0-9_-]*$/, "A video ID is letters, digits, - and _ only.")
    .default("")
    .transform((value) => (value === "" ? DEFAULT_R18_CHECK_VIDEO_ID : value.toUpperCase())),
  /** Which source to walk (2026-12-23). Default r18.dev. */
  source: z.enum(CHECK_SOURCE_IDS, { message: "Pick r18dev, libredmm, javbus or jav321." }).default("r18dev"),
});

export type R18CheckInput = z.output<typeof r18CheckSchema>;

/**
 * Input for `testServerResizeImage`: a path RELATIVE to the configured photo root.
 *
 * Reuses the archive's own path schema, so the traversal guard is the one the image
 * route uses. A full or arbitrary filesystem path is refused here.
 */
export const serverResizeTestSchema = z.object({
  relativePath: photoRelativePathSchema,
});

export type ServerResizeTestInput = z.infer<typeof serverResizeTestSchema>;

/**
 * Input for `runDependencyChecks`: which dependencies to test. Empty = all of them.
 * Only the known ids pass, so neither the card nor the CLI can name anything else.
 */
export const dependencyCheckSchema = z.object({
  ids: z.array(z.enum(DEPENDENCY_IDS)).max(DEPENDENCY_IDS.length).default([]),
});

export type DependencyCheckInput = z.infer<typeof dependencyCheckSchema>;

/**
 * A "/"-rooted path inside the VR video folder, from the VR Video card or its stream
 * route. Only the shape is checked here; `toVrRelativePath` refuses anything that
 * would leave the folder.
 */
export const vrVideoPathSchema = z.string().max(2048).refine((value) => !value.includes("\0"), "Not a valid path.");
