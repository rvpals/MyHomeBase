// "Autopilot (#) on server" (Min, 2026-12-22): the intake queue filed in the background
// on the app server, so the browser can be minimised or closed. The same steps the
// browser's Autopilot takes on each New Video form — parse, two sample screenshots (and
// a thumbnail from the 5th frame when the folder brought none), file, save the pictures,
// erase the folder when the settings say so — with ffmpeg grabbing the frames instead of
// a `<video>`. Every step is logged in the same words (`autopilot-filing.ts`); a video
// that can't be filed is logged and skipped, and the run goes on.
//
// The run takes its steps as `AutopilotSteps`, so the orchestration is tested with fakes;
// `autopilotStepsFor` binds them to the real use-cases. The job it runs in lives in
// `autopilot-job-registry.ts` — memory, not a table (Min, 2026-12-22): a restart loses the
// live view, never a filed video, and every line also goes to the System Log.

import { z } from "zod";
import type { ImageUploadInput } from "@/lib/shared/image-upload";
import { joinVideoPath } from "@/lib/video/roots";
import {
  autopilotCategoriesSchema,
  autopilotLog,
  autopilotSkipReason,
  filingFieldsFromPrefill,
  savedVideoName,
  type AutopilotFilingFields,
} from "./autopilot-filing";
import type { AutopilotJobReporter, VideoAutopilotJobRegistry } from "./autopilot-job-registry";
import { AUTOPILOT_THUMBNAIL_FRAME, SAMPLE_SCREENSHOT_COUNT, frameNumberTime, sampleFrameTimes } from "./frame-sample";
import {
  MAX_INTAKE_QUEUE_LIMIT,
  intakeQueueItemSchema,
  type IntakeQueueItem,
  type IntakeQueueLogTone,
} from "./intake-queue";
import type { IntakeTagRule } from "./intake-tag-rules";
import type { VideoFrameGrabber, VideoImageProcessor, VideoLibraryFiles, VideoLibraryRepository } from "./ports";
import { VIDEO_MAX_SCREENSHOTS } from "./schema";
import type { VideoLibrarySettings } from "./settings";
import type { IntakePrefill } from "./types";
import {
  addVideoScreenshot,
  eraseIntakeSourceFolder,
  fileVideoFromIntake,
  fileVideoFromPickedFiles,
  prefillFromIntakeFolder,
  prefillFromPickedFiles,
  setVideoThumbnail,
} from "./video-library";

/** The longest edge a grabbed frame is made at, as on the forms; the save shrinks it again. */
export const SERVER_FRAME_MAX_EDGE = 1920;

/** What one run does to one video, step by step. */
export interface AutopilotSteps {
  prefill(item: IntakeQueueItem): Promise<IntakePrefill>;
  file(prefill: IntakePrefill, fields: AutopilotFilingFields): Promise<{ videoId: number; warnings: string[] }>;
  setThumbnail(videoId: number, image: ImageUploadInput): Promise<void>;
  addScreenshot(videoId: number, image: ImageUploadInput): Promise<void>;
  /** Erases a filed metadata folder; resolves to the folder erased. */
  eraseFolder(folder: string): Promise<string>;
  grabFrame(absolutePath: string, seconds: number): Promise<ImageUploadInput>;
  /** A part's full path, for ffmpeg. */
  partPath(prefill: IntakePrefill, fileName: string): string;
}

export interface IntakeAutopilotOptions {
  /** Asked at each erase, so a switch turned off mid-run is honoured. */
  shouldErase: () => boolean;
  /** For the sample times; tests pass a fixed one. */
  random?: () => number;
  /** The Queue card's category pick (2026-12-27); absent = JAV. The first is the folder. */
  categories?: readonly string[];
  /** Intake with metadata's Autopilot tags (2026-12-29): added to the parsed tags. Absent = none. */
  tags?: readonly string[];
}

export interface IntakeAutopilotOutcome {
  filed: number;
  skipped: number;
  /** Stop was pressed: what was left is in the job's remaining list. */
  stopped: boolean;
}

function messageOf(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

/** Runs the queue to its end, or until Stop. Never throws for one video's failure. */
export async function runIntakeAutopilot(
  items: readonly IntakeQueueItem[],
  steps: AutopilotSteps,
  options: IntakeAutopilotOptions,
  reporter: AutopilotJobReporter,
): Promise<IntakeAutopilotOutcome> {
  let filed = 0;
  let skipped = 0;
  for (const item of items) {
    if (reporter.signal.aborted) return { filed, skipped, stopped: true };
    reporter.working(item.label);
    const outcome = await fileOneItem(item, steps, options, reporter);
    if (outcome === "stopped") return { filed, skipped, stopped: true };
    if (outcome === "filed") filed += 1;
    else skipped += 1;
    reporter.itemDone(outcome);
  }
  return { filed, skipped, stopped: false };
}

async function fileOneItem(
  item: IntakeQueueItem,
  steps: AutopilotSteps,
  options: IntakeAutopilotOptions,
  reporter: AutopilotJobReporter,
): Promise<"filed" | "skipped" | "stopped"> {
  const label = item.label;
  const log = (tone: IntakeQueueLogTone, text: string) => reporter.log(tone, text);

  let prefill: IntakePrefill;
  try {
    prefill = await steps.prefill(item);
  } catch (error) {
    log("warning", autopilotLog.skipped(label, messageOf(error, "it could not be read")));
    return "skipped";
  }
  const fields = filingFieldsFromPrefill(prefill, options.categories, options.tags);
  log("info", autopilotLog.filled(label));
  const reason = autopilotSkipReason(fields, prefill.parts.length);
  if (reason) {
    log("warning", autopilotLog.skipped(label, reason));
    return "skipped";
  }

  // The frames: from the first part, as the form's player shows it first.
  const first = prefill.parts[0];
  const path = steps.partPath(prefill, first.fileName);
  const length = first.durationSeconds > 0 ? first.durationSeconds : fields.durationSeconds;
  const grab = async (seconds: number, what: string): Promise<ImageUploadInput> => {
    const started = Date.now();
    const image = await steps.grabFrame(path, seconds);
    reporter.debug?.(() => `${label}: ${what} at ${seconds.toFixed(2)} s took ${Date.now() - started} ms (${first.fileName}).`);
    return image;
  };

  // The folder's own `<ID>_SS_##.jpg` screenshots, when it brought any (Min, 2026-12-27):
  // they are the screenshots, and no frame is grabbed.
  const folderShots = (prefill.screenshots ?? []).slice(0, VIDEO_MAX_SCREENSHOTS) as ImageUploadInput[];
  const screenshots: ImageUploadInput[] = [...folderShots];
  let screenshotError: string | undefined;
  if (folderShots.length > 0) {
    log("info", autopilotLog.screenshotsFromFolder(label, folderShots.length));
  } else {
    const count = Math.min(SAMPLE_SCREENSHOT_COUNT, VIDEO_MAX_SCREENSHOTS);
    try {
      for (const [index, seconds] of sampleFrameTimes(length, count, options.random).entries()) {
        if (reporter.signal.aborted) return "stopped";
        try {
          screenshots.push(await grab(seconds, `screenshot ${index + 1}`));
        } catch (error) {
          screenshotError ??= messageOf(error, "the frame could not be grabbed");
        }
      }
    } catch (error) {
      screenshotError = messageOf(error, "no sample times");
    }
    if (screenshots.length > 0) log("info", autopilotLog.screenshotsCaptured(label, screenshots.length));
  }
  if (screenshotError) log("warning", autopilotLog.screenshotsNotTaken(label, screenshotError));

  let thumbnail = prefill.thumbnail as ImageUploadInput | undefined;
  if (!thumbnail) {
    if (reporter.signal.aborted) return "stopped";
    try {
      thumbnail = await grab(frameNumberTime(AUTOPILOT_THUMBNAIL_FRAME, length), "thumbnail");
      log("info", autopilotLog.thumbnailTaken(label, AUTOPILOT_THUMBNAIL_FRAME));
    } catch (error) {
      log("warning", autopilotLog.thumbnailNotTaken(label, messageOf(error, "the frame could not be grabbed")));
    }
  }

  // The last point Stop is honoured: once filing starts, this video is seen through.
  if (reporter.signal.aborted) return "stopped";

  let filedVideo: { videoId: number; warnings: string[] };
  try {
    filedVideo = await steps.file(prefill, fields);
  } catch (error) {
    log("warning", autopilotLog.failed(label, messageOf(error, "could not be filed")));
    log("info", autopilotLog.skipped(label));
    return "skipped";
  }

  const failed: string[] = [];
  if (thumbnail) {
    try {
      await steps.setThumbnail(filedVideo.videoId, thumbnail);
    } catch (error) {
      failed.push(`thumbnail (${messageOf(error, "refused")})`);
    }
  }
  for (const [index, shot] of screenshots.entries()) {
    try {
      await steps.addScreenshot(filedVideo.videoId, shot);
    } catch (error) {
      failed.push(`screenshot ${index + 1} (${messageOf(error, "refused")})`);
    }
  }
  const name = savedVideoName(fields);
  if (failed.length === 0) log("success", autopilotLog.saved(name));
  else log("warning", autopilotLog.savedWithoutPictures(name, failed));
  for (const warning of filedVideo.warnings) log("warning", warning);

  // A metadata folder, never picked files — as the form decides.
  if (item.kind === "folder" && prefill.pickFolder === undefined && prefill.sourceFolder && options.shouldErase()) {
    try {
      log("success", autopilotLog.erased(await steps.eraseFolder(prefill.sourceFolder)));
    } catch (error) {
      log("warning", autopilotLog.notErased(messageOf(error, "refused")));
    }
  }
  return "filed";
}

/** What the run files with: the use-cases' ports, the tag rules and who is filing. */
export interface IntakeAutopilotPorts {
  repo: VideoLibraryRepository;
  files: VideoLibraryFiles;
  processor: VideoImageProcessor;
  frames: VideoFrameGrabber;
  tagRules: readonly IntakeTagRule[];
  /** The reader who pressed the button: the filed videos' creator. */
  createdBy: number | null;
}

/** The steps bound to the real use-cases — the same ones the forms' actions call. */
export function autopilotStepsFor(ports: IntakeAutopilotPorts): AutopilotSteps {
  const { repo, files, processor, frames, tagRules, createdBy } = ports;
  return {
    prefill: (item) =>
      item.kind === "folder"
        ? prefillFromIntakeFolder(files, processor, item.folder, tagRules)
        : prefillFromPickedFiles(files, processor, item.pickFolder, item.fileNames, tagRules),
    file: async (prefill, fields) => {
      const intakeFileNames = prefill.parts.map((part) => part.fileName);
      if (prefill.pickFolder !== undefined) {
        const { video, warnings } = await fileVideoFromPickedFiles(
          repo,
          files,
          { ...fields, intakeFileNames, pickFolder: prefill.pickFolder },
          createdBy,
        );
        return { videoId: video.id, warnings };
      }
      const video = await fileVideoFromIntake(
        repo,
        files,
        { ...fields, intakeFileNames, sourceFolder: prefill.sourceFolder },
        createdBy,
      );
      return { videoId: video.id, warnings: [] };
    },
    setThumbnail: (videoId, image) => setVideoThumbnail(repo, files, processor, { videoId, image }),
    addScreenshot: async (videoId, image) => {
      await addVideoScreenshot(repo, files, processor, { videoId, image });
    },
    eraseFolder: (folder) => eraseIntakeSourceFolder(files, folder),
    grabFrame: async (absolutePath, seconds) => ({
      mimeType: "image/jpeg",
      base64Data: (await frames.grabFrame(absolutePath, seconds, SERVER_FRAME_MAX_EDGE)).toString("base64"),
    }),
    partPath: (prefill, fileName) => joinVideoPath(prefill.sourceFolder ?? files.intakeRoot, fileName),
  };
}

/** What the browser sends to start a run: the queue's items and the erase answer from Start. */
export const serverAutopilotInputSchema = z.object({
  items: z
    .array(intakeQueueItemSchema)
    .min(1, "The queue is empty.")
    .max(MAX_INTAKE_QUEUE_LIMIT, `At most ${MAX_INTAKE_QUEUE_LIMIT} videos can be sent at once.`),
  eraseAfterFiling: z.boolean(),
  /** The Queue card's category pick (2026-12-27): blanks and repeats dropped, absent or empty = JAV. */
  categories: autopilotCategoriesSchema,
});
export type ServerAutopilotInput = z.input<typeof serverAutopilotInputSchema>;

export interface StartServerAutopilotOptions {
  /** The reader's name, for the card. */
  startedBy: string;
  /** The erase switches as stored NOW — read again at every erase. */
  readEraseSettings: () => Pick<VideoLibrarySettings, "eraseSourceFolder" | "autoEraseSourceFolder">;
  random?: () => number;
}

/**
 * Starts a run in the background and returns at once. Refused while one is running (one
 * at a time, like the File Center) or when the library folder is not set. Not awaited: the
 * catch is the last resort, so an unexpected throw can never leave the job `running`.
 */
export function startServerAutopilot(
  rawInput: unknown,
  ports: IntakeAutopilotPorts,
  registry: VideoAutopilotJobRegistry,
  options: StartServerAutopilotOptions,
): { ok: true; jobId: number } | { ok: false; error: string } {
  const parsed = serverAutopilotInputSchema.safeParse(rawInput);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "That queue could not be read." };
  if (ports.files.libraryRoot.trim() === "") return { ok: false, error: "No library folder is set — see Configuration." };
  const { items, eraseAfterFiling, categories } = parsed.data;

  const opened = registry.create(items, options.startedBy, eraseAfterFiling);
  if (!opened) return { ok: false, error: "Autopilot is already running on the server. Wait for it to finish, or stop it." };
  const { id, reporter } = opened;
  reporter.log("info", autopilotLog.filingUnder(categories));

  const shouldErase = () => {
    const settings = options.readEraseSettings();
    return settings.autoEraseSourceFolder || (settings.eraseSourceFolder && eraseAfterFiling);
  };
  void runIntakeAutopilot(items, autopilotStepsFor(ports), { shouldErase, random: options.random, categories }, reporter)
    .then((outcome) => registry.finish(id, outcome))
    .catch((error: unknown) => registry.fail(id, messageOf(error, "Autopilot stopped on an unexpected error.")));
  return { ok: true, jobId: id };
}
