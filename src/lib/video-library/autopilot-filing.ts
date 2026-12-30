// Intake Autopilot's shared rules (Min, 2026-12-22): what an untouched New Video form
// would file, when Autopilot must skip instead, and the log lines it writes — one copy
// for the browser's Autopilot (the form files itself) and "Autopilot on server"
// (`intake-autopilot.ts`), so both file the same thing and say it in the same words.
//
// A pure leaf: the New Video form imports it directly, never through the barrel.

import { DEFAULT_NEW_VIDEO_CATEGORY } from "./library-layout";
import { taxonomyListSchema, type VideoLanguage } from "./schema";
import type { IntakePrefill } from "./types";

/** A new video's language and captions before anyone changes them — the form's starting values. */
export const NEW_VIDEO_LANGUAGE: VideoLanguage = "japanese";
export const NEW_VIDEO_HAS_CAPTIONS = false;

/**
 * The categories an Autopilot run files under (Min, 2026-12-27): picked on the Queue card,
 * JAV unless changed. The first is the folder each video is filed into. Blanks and repeats
 * are dropped; an empty pick files as JAV, never as MISC.
 */
export function autopilotCategories(chosen: readonly string[] | undefined): string[] {
  const seen = new Set<string>();
  const names = (chosen ?? [])
    .map((name) => name.trim())
    .filter((name) => {
      const key = name.toLowerCase();
      if (name === "" || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  return names.length > 0 ? names : [DEFAULT_NEW_VIDEO_CATEGORY];
}

/** The Queue card's pick as stored and as sent to the server: checked like a video's own list. */
export const autopilotCategoriesSchema = taxonomyListSchema.transform((names) => autopilotCategories(names));

/**
 * `first` then whichever of `more` is not already there: trimmed, blanks dropped, a repeat
 * (case ignored) kept once, as first written.
 */
function mergeNames(first: readonly string[], more: readonly string[]): string[] {
  const seen = new Set<string>();
  const names: string[] = [];
  for (const raw of [...first, ...more]) {
    const name = raw.trim();
    const key = name.toLowerCase();
    if (name === "" || seen.has(key)) continue;
    seen.add(key);
    names.push(name);
  }
  return names;
}

/**
 * Intake with metadata's "Autopilot tags" (Min, 2026-12-29): tags added to every video of
 * the run, on top of the ones parsed from its `.nfo`. Unlike the categories, an empty pick
 * stays empty — nothing extra is added.
 */
export const autopilotTagsSchema = taxonomyListSchema.transform((names) => mergeNames(names, []));

/** The fields an untouched New Video form saves, from what the intake parse worked out. */
export interface AutopilotFilingFields {
  videoCode: string;
  title: string;
  description: string;
  durationSeconds: number;
  isVr: boolean;
  language: VideoLanguage;
  hasCaptions: boolean;
  categories: string[];
  tags: string[];
  actors: string[];
  /** The `.nfo`'s `<personal_note>` (Min, 2026-12-22), as the form starts with it; `""` = none. */
  personalNote: string;
}

/**
 * The form's fields for a parse, as Save would send them untouched: the ID trimmed and
 * upper-cased, JAV as the category (Min, 2026-12-14) unless the Queue card picked others
 * (2026-12-27), Japanese, no captions, the parsed tags and actors, the length rounded to
 * whole seconds. `extraTags` (Intake with metadata's Autopilot tags, 2026-12-29) follow
 * the parsed tags; one already parsed (case ignored) is not added twice.
 */
export function filingFieldsFromPrefill(
  prefill: IntakePrefill,
  categories: readonly string[] = [DEFAULT_NEW_VIDEO_CATEGORY],
  extraTags: readonly string[] = [],
): AutopilotFilingFields {
  return {
    videoCode: prefill.videoCode.trim().toUpperCase(),
    title: prefill.title,
    description: prefill.description,
    durationSeconds: Math.max(0, Math.round(prefill.durationSeconds)),
    isVr: prefill.isVr,
    language: NEW_VIDEO_LANGUAGE,
    hasCaptions: NEW_VIDEO_HAS_CAPTIONS,
    categories: autopilotCategories(categories),
    tags: extraTags.length === 0 ? [...prefill.tags] : mergeNames(prefill.tags, extraTags),
    actors: [...prefill.actors],
    personalNote: prefill.personalNote ?? "",
  };
}

/**
 * Why Autopilot can't file this as it stands — the cases where the form's File video
 * button stays off — or `undefined` when it can.
 */
export function autopilotSkipReason(
  fields: { title: string; durationSeconds: number | undefined },
  partCount: number,
): string | undefined {
  if (fields.title.trim() === "") return "no title could be parsed";
  if (fields.durationSeconds === undefined || fields.durationSeconds <= 0) return "its length could not be read";
  if (partCount === 0) return "it has no video file";
  return undefined;
}

/** "<ID> - <Title>", or whichever there is, or "Video" — the saved line's name. */
export function savedVideoName(fields: { videoCode: string; title: string }): string {
  return [fields.videoCode.trim(), fields.title.trim()].filter((part) => part !== "").join(" - ") || "Video";
}

/** The log lines, worded once. `label` is the queue item's label. */
export const autopilotLog = {
  /** The server run's second line (2026-12-27): the Queue card's category pick. */
  filingUnder: (categories: readonly string[]) => `Filing under ${autopilotCategories(categories).join(", ")}.`,
  /** Intake with metadata's Autopilot tags (2026-12-29); logged only when some were picked. */
  addingTags: (tags: readonly string[]) => `Adding tags to every video: ${tags.join(", ")}.`,
  /** Intake with metadata (2026-12-29): the ID is filed already, so nothing is looked up. */
  alreadyInLibrary: (videoCode: string, title: string) =>
    `${videoCode} is already in the library as “${title}” — nothing was looked up or moved`,
  filled: (label: string) => `${label}: form filled from the parsed data.`,
  skipped: (label: string, reason?: string) => (reason ? `Skipped ${label}: ${reason}.` : `Skipped ${label}.`),
  failed: (label: string, error: string) => `${label}: ${error}.`,
  noPlayablePart: (label: string) => `${label}: no part plays in the browser, so no screenshots were taken.`,
  screenshotsCaptured: (label: string, count: number) =>
    `${label}: ${count} sample screenshot${count === 1 ? "" : "s"} captured.`,
  screenshotsNotTaken: (label: string, error: string) => `${label}: screenshots not taken — ${error}`,
  /** The folder brought its own `<ID>_SS_##.jpg` (2026-12-27): no frame is grabbed. */
  screenshotsFromFolder: (label: string, count: number) =>
    `${label}: ${count} screenshot${count === 1 ? "" : "s"} from the folder (no frames grabbed).`,
  thumbnailTaken: (label: string, frameNumber: number) => `${label}: thumbnail taken from frame ${frameNumber}.`,
  thumbnailNotTaken: (label: string, error: string) => `${label}: no thumbnail — ${error}`,
  saved: (name: string) => `${name} is saved.`,
  savedWithoutPictures: (name: string, failed: string[]) =>
    `${name} is saved, but these pictures were not — add them again in Edit: ${failed.join("; ")}`,
  erased: (folder: string) => `Erased ${folder}.`,
  notErased: (error: string) => `The folder was not erased: ${error}`,
};
