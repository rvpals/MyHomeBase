import { z } from "zod";

// Boundary shapes for Video Library Preparation. The web actions and the CLI both parse
// through these, so a run started from either is checked identically.

const folderPath = z.string().trim().min(1, "Choose a folder.").max(1000, "That path is too long.");

export const videoPrepRunSchema = z.object({
  inputPath: folderPath,
  outputPath: folderPath,
  cleanUpInput: z.boolean().default(false),
});

export type VideoPrepRunSchemaInput = z.input<typeof videoPrepRunSchema>;
