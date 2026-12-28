import { z } from "zod";

// Boundary shapes for Video Library Preparation. The web actions and the CLI both parse
// through these, so a run started from either is checked identically.

const folderPath = z.string().trim().min(1, "Choose a folder.").max(1000, "That path is too long.");

export const videoPrepRunSchema = z.object({
  inputPath: folderPath,
  outputPath: folderPath,
  cleanUpInput: z.boolean().default(false),
  /** VR mode (2026-12-27): each input sub-folder is one video of several parts. */
  vrMode: z.boolean().default(false),
  /** Two screenshots per video, `<ID>_SS_01.jpg` and `_02` (2026-12-27). On unless turned off. */
  downloadScreenshots: z.boolean().default(true),
});

export type VideoPrepRunSchemaInput = z.input<typeof videoPrepRunSchema>;
