import { z } from "zod";
import { DEFAULT_NAME_FORMAT, parseNameFormat } from "./name-format";

// Boundary shapes for the Camera Roll Sorter. The web actions and the CLI both parse
// through these, so a run started from either is checked identically.

const folderPath = z
  .string()
  .trim()
  .min(1, "Choose a folder.")
  .max(1000, "That path is too long.");

export const cameraRollRunSchema = z
  .object({
    sourcePath: folderPath,
    targetPath: folderPath,
    keepOriginals: z.boolean().default(true),
    nameFormat: z.string().default(DEFAULT_NAME_FORMAT),
    dryRun: z.boolean().default(false),
    verifyAfter: z.boolean().default(false),
  })
  .superRefine((input, context) => {
    if (input.verifyAfter && !input.keepOriginals) {
      context.addIssue({
        code: "custom",
        path: ["verifyAfter"],
        message: "Verifying needs the original files kept — turn on Keep the original files intact.",
      });
    }
    const format = parseNameFormat(input.nameFormat);
    if (!format.ok) {
      context.addIssue({ code: "custom", path: ["nameFormat"], message: format.error });
    }
  });

export type CameraRollRunSchemaInput = z.input<typeof cameraRollRunSchema>;

export const addFavoriteSchema = z.object({ path: folderPath });

export const removeFavoriteSchema = z.object({ id: z.number().int().positive() });
