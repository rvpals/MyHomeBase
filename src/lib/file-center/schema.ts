import { z } from "zod";

// File Center's boundary shapes. The web actions and the CLI parse their raw input
// through these, so both refuse the same things with the same words.
//
// Paths are checked for shape only here; confining them to the root needs the disk and
// happens in the use-case.

const relativePathSchema = z.string().max(4096, "That path is too long.");

const sourcesSchema = z
  .array(relativePathSchema)
  .min(1, "Select at least one item.")
  .max(10_000, "Select at most 10,000 items at a time.");

export const conflictPolicySchema = z.enum(["rename", "skip", "overwrite"]);

export const fileCenterJobSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.enum(["copy", "move"]),
    sources: sourcesSchema,
    destination: relativePathSchema,
    conflict: conflictPolicySchema,
  }),
  z.object({ kind: z.literal("delete"), sources: sourcesSchema, permanent: z.boolean() }),
  z.object({
    kind: z.literal("zip"),
    sources: sourcesSchema,
    destination: relativePathSchema,
    archiveName: z.string().trim().min(1, "Type a name for the zip.").max(255, "That name is too long."),
    compression: z.enum(["auto", "store"]),
  }),
]);

export type FileCenterJobSchemaInput = z.input<typeof fileCenterJobSchema>;

export const createFolderSchema = z.object({
  parent: relativePathSchema,
  name: z.string().trim().min(1, "Type a folder name.").max(255, "That name is too long."),
});

export const searchSchema = z.object({
  path: relativePathSchema,
  query: z.string().trim().min(1, "Type something to search for.").max(500, "That search is too long."),
  includeHidden: z.boolean(),
});
