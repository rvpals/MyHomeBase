import { z } from "zod";

/**
 * The stream route's `?file=`: a full server path. Only the shape is checked here;
 * `locateVideo` decides whether it is inside a root the caller may play from.
 */
export const videoFileSchema = z
  .string()
  .trim()
  .min(1)
  .max(2048)
  .refine((value) => !value.includes("\0"), "Not a valid path.");
