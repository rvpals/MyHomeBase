// Video Library → Intake with metadata: the background run (Min, 2026-12-28).
//
// The Intake's "Autopilot on server" with one step put in front. For each queued video:
//
//   0. If a library video already holds its ID (Min, 2026-12-29), nothing is done: no
//      lookup, no download, nothing moved. The Log says which video holds it.
//   a. Video Library Preparation's per-video step (`prepareOne`, unchanged) builds
//      `<slot>/<ID>/` in the run's working folder inside the input (work-folder.ts — no
//      output folder is chosen, Min 2026-12-29): it looks the ID up (r18.dev, then libredmm, JavBus, Jav321),
//      writes `<ID>.nfo` (with `<personal_note>`), `fanart.jpg` and `<ID>_SS_01.jpg`,
//      `<ID>_SS_02.jpg`, and moves the `.mp4` file(s) in — copies them with "Clean up
//      input" off. A file is renamed `<ID>.mp4`; a folder's parts keep their names.
//   b. With clean-up on, the input file is gone (moved) and an emptied input sub-folder
//      is removed.
//   c. The Intake's own Autopilot steps (`runIntakeAutopilot` + `autopilotStepsFor`,
//      unchanged) then file `<slot>/<ID>/` exactly as "Intake from a folder" would:
//      parse the .nfo, take fanart.jpg as the thumbnail and the `_SS_` files as the
//      screenshots (no frames grabbed), and file under the Queue card's categories,
//      with its Autopilot tags added to the parsed ones (2026-12-29).
//   d. When the run ends (finished, stopped or crashed), the working folder is swept:
//      a video that was not filed goes back to the input under its own name, and the
//      folder is removed. A run in the same input after a server restart sweeps first.
//
// When no source knows the ID (or the folder is already there, or the name has no ID),
// NOTHING is done for that video (Min, 2026-12-28): the input is left as it was, the Log
// says why, and the run goes on.
//
// Its own job registry (a second instance, its own globalThis key), so it never collides
// with the Intake's run.

import path from "node:path";
import { z } from "zod";
import {
  VideoPrepError,
  checkVideoPrepRun,
  planPrepItems,
  planVrItems,
  prepareOne,
  type VideoPrepDeps,
  type VideoPrepItem,
  type VideoPrepReporter,
} from "@/lib/video-prep";
import {
  MAX_INTAKE_QUEUE_LIMIT,
  VideoAutopilotJobRegistry,
  autopilotCategoriesSchema,
  autopilotLog,
  autopilotStepsFor,
  autopilotTagsSchema,
  findExistingVideoForIntake,
  runIntakeAutopilot,
  type ExistingVideoForIntake,
  type AutopilotJobHooks,
  type AutopilotJobReporter,
  type AutopilotSteps,
  type IntakeAutopilotPorts,
  type IntakeQueueItem,
} from "@/lib/video-library";
import { intakeMetadataItemSchema, type IntakeMetadataItem } from "./items";
import { intakeWorkRoot, openIntakeWorkFolder, recoverIntakeWork, sweepIntakeWorkRun, workSlotName } from "./work-folder";

/** What the screen sends to start a run. */
export const intakeWithMetadataInputSchema = z.object({
  inputPath: z.string().trim().min(1, "Choose the input folder."),
  items: z
    .array(intakeMetadataItemSchema)
    .min(1, "The queue is empty.")
    .max(MAX_INTAKE_QUEUE_LIMIT, `At most ${MAX_INTAKE_QUEUE_LIMIT} videos can be sent at once.`),
  /** The queue-wide category pick: blanks and repeats dropped, absent or empty = JAV. */
  categories: autopilotCategoriesSchema,
  /** The queue-wide Autopilot tags (2026-12-29): added to each video's parsed tags; absent or empty = none. */
  tags: autopilotTagsSchema,
  /** Move (on) or copy (off) the video into its folder. On by default, as on Preparation. */
  cleanUpInput: z.boolean().default(true),
  /** Download `<ID>_SS_01.jpg` and `_02`. On by default. */
  downloadScreenshots: z.boolean().default(true),
});
export type IntakeWithMetadataInput = z.input<typeof intakeWithMetadataInputSchema>;

/** What a run works with: the Intake's filing ports and Preparation's lookup/picture/file ports. */
export interface IntakeWithMetadataPorts {
  intake: IntakeAutopilotPorts;
  prep: VideoPrepDeps;
  /** Video Library Preparation's root: the input folder must be inside it. `""` = refused. */
  root: string;
}

const messageOf = (error: unknown, fallback: string) => (error instanceof Error ? error.message : fallback);

/** Preparation's log lines, into the run's log, each led by the video's name. */
function prepReporterFor(label: string, reporter: AutopilotJobReporter): VideoPrepReporter {
  return {
    log: (level, text) =>
      reporter.log(level === "success" ? "success" : level === "info" ? "info" : "warning", `${label}: ${text.trim()}`),
    progress: () => {},
    shouldStop: () => reporter.signal.aborted,
  };
}

/** The one item Preparation plans for a queued name, read from the input folder now. */
export async function planIntakeMetadataItem(
  item: IntakeMetadataItem,
  inputPath: string,
  files: VideoPrepDeps["files"],
): Promise<VideoPrepItem> {
  const full = path.join(inputPath, item.name);
  if (item.kind === "file") {
    if (!(await files.exists(full)) || (await files.isFolder(full))) {
      throw new Error("it is no longer in the input folder");
    }
    return planPrepItems([item.name])[0] as VideoPrepItem;
  }
  if (!(await files.isFolder(full))) throw new Error("that folder is no longer in the input folder");
  return planVrItems([{ name: item.name, fileNames: await files.listFiles(full) }])[0] as VideoPrepItem;
}

export interface IntakeWithMetadataContext {
  inputPath: string;
  /** This run's folder under `<input>/.intake-work`; each video is built in its slot there. */
  workFolder: string;
  items: readonly IntakeMetadataItem[];
  cleanUpInput: boolean;
  downloadScreenshots: boolean;
  prep: VideoPrepDeps;
  reporter: AutopilotJobReporter;
  /**
   * The library video already holding an ID, or `undefined` (Min, 2026-12-29). Asked
   * before Preparation, so a video already filed is never looked up, downloaded or moved.
   */
  findExisting: (videoCode: string) => ExistingVideoForIntake | undefined;
}

/**
 * The Intake's steps with Preparation put in front of `prefill`. The queue item handed to
 * the Intake's run is `<slot>/<ID>` labelled with the input name; its prefill first
 * builds that folder, and only then reads it as the Intake does. A video Preparation
 * skips or fails is refused here (thrown), which the Intake's run logs as skipped.
 */
export function intakeWithMetadataSteps(base: AutopilotSteps, context: IntakeWithMetadataContext): AutopilotSteps {
  const byName = new Map(context.items.map((item) => [item.name, item]));
  return {
    ...base,
    prefill: async (queued) => {
      const item = byName.get(queued.label);
      if (!item) throw new Error("it is not in this run's queue");
      const plan = await planIntakeMetadataItem(item, context.inputPath, context.prep.files);
      // Same rule as Save's duplicate refusal: checked first, so nothing is fetched for a filed ID.
      const existing = plan.videoCode === "" ? undefined : context.findExisting(plan.videoCode);
      if (existing) throw new Error(autopilotLog.alreadyInLibrary(existing.videoCode, existing.title));
      const slot = path.join(context.workFolder, workSlotName(item));
      const outcome = await prepareOne(
        plan,
        context.inputPath,
        slot,
        {
          inputPath: context.inputPath,
          outputPath: slot,
          cleanUpInput: context.cleanUpInput,
          vrMode: item.kind === "folder",
          downloadScreenshots: context.downloadScreenshots,
        },
        context.prep,
        prepReporterFor(queued.label, context.reporter),
      );
      if (outcome.result === "skipped") throw new Error("nothing was done for this video (the reason is above)");
      if (outcome.result === "failed") throw new Error("its folder could not be built (the reason is above)");
      return base.prefill(queued);
    },
  };
}

/** The Intake run's queue items: one `<slot>/<ID>` folder per queued name, labelled by the name. */
export function queueItemsFor(items: readonly IntakeMetadataItem[], workFolder: string): IntakeQueueItem[] {
  return items.map((item): IntakeQueueItem => {
    const plan = item.kind === "file" ? planPrepItems([item.name])[0] : planVrItems([{ name: item.name, fileNames: [] }])[0];
    const code = plan?.videoCode ?? "";
    const folder = path.join(workFolder, workSlotName(item), code === "" ? item.name : code);
    return { kind: "folder", folder, label: item.name };
  });
}

export interface StartIntakeWithMetadataOptions {
  /** The reader's name, for the card. */
  startedBy: string;
  random?: () => number;
  /** Names the run's working folder (`run-<ms>`); tests pin it. */
  now?: () => number;
}

/**
 * Starts a run in the background and returns once it is under way. Refused: a bad
 * request, an input folder outside the root or missing, no library folder, or a run
 * already going. Not awaited: the catch is the last resort, so an unexpected throw can
 * never leave the job `running`. The working folder is swept however the run ends.
 */
export async function startIntakeWithMetadata(
  rawInput: unknown,
  ports: IntakeWithMetadataPorts,
  registry: VideoAutopilotJobRegistry,
  options: StartIntakeWithMetadataOptions,
): Promise<{ ok: true; jobId: number } | { ok: false; error: string }> {
  const parsed = intakeWithMetadataInputSchema.safeParse(rawInput);
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "That queue could not be read." };
  if (ports.intake.files.libraryRoot.trim() === "") return { ok: false, error: "No library folder is set — see Configuration." };
  const input = parsed.data;

  let inputPath: string;
  try {
    // Only the input is chosen: it stands in for the output, so only it is checked.
    ({ inputPath } = await checkVideoPrepRun(
      { inputPath: input.inputPath, outputPath: input.inputPath, cleanUpInput: input.cleanUpInput },
      ports.root,
      ports.prep.files,
    ));
  } catch (error) {
    if (error instanceof VideoPrepError) return { ok: false, error: error.message };
    throw error;
  }

  const workFolder = path.join(intakeWorkRoot(inputPath), `run-${(options.now ?? Date.now)()}`);
  const queueItems = queueItemsFor(input.items, workFolder);
  // The folders are always erased (by the sweep), so the card never asks.
  const opened = registry.create(queueItems, options.startedBy, false);
  if (!opened) return { ok: false, error: "Intake with metadata is already running. Wait for it to finish, or stop it." };
  const { id, reporter } = opened;
  const log = reporter.log.bind(reporter);
  reporter.log("info", autopilotLog.filingUnder(input.categories));
  if (input.tags.length > 0) reporter.log("info", autopilotLog.addingTags(input.tags));
  reporter.log(
    "info",
    `Input folder: ${inputPath}. Working folder: ${workFolder} (removed when the run ends). ` +
      `Clean up input: ${input.cleanUpInput ? "on" : "off"}. Download screenshots: ${input.downloadScreenshots ? "on" : "off"}.`,
  );
  reporter.log("info", `Sources, in order: ${ports.prep.source.name}.`);
  ports.prep.source.startRun();

  const files = ports.prep.files;
  const steps = intakeWithMetadataSteps(autopilotStepsFor(ports.intake), {
    inputPath,
    workFolder,
    items: input.items,
    cleanUpInput: input.cleanUpInput,
    downloadScreenshots: input.downloadScreenshots,
    prep: ports.prep,
    reporter,
    findExisting: (videoCode) => findExistingVideoForIntake(ports.intake.repo, videoCode),
  });
  const run = async () => {
    try {
      // Started only once the registry said no other run is going: nothing else is in `.intake-work`.
      await recoverIntakeWork(files, inputPath, log);
      await openIntakeWorkFolder(files, inputPath, workFolder, input.items);
      return await runIntakeAutopilot(
        queueItems,
        steps,
        { shouldErase: () => false, random: options.random, categories: input.categories, tags: input.tags },
        reporter,
      );
    } finally {
      await sweepIntakeWorkRun(files, inputPath, workFolder, log);
    }
  };
  void run()
    .then((outcome) => registry.finish(id, outcome))
    .catch((error: unknown) => registry.fail(id, messageOf(error, "Intake with metadata stopped on an unexpected error.")));
  return { ok: true, jobId: id };
}

const GLOBAL_KEY = Symbol.for("myhomebase.videoIntakeWithMetadataJobs");

/**
 * This process's one run — a SECOND `VideoAutopilotJobRegistry`, never the Intake's, so
 * the two never refuse or overwrite each other. `hooks` apply only when it is first made.
 */
export function intakeWithMetadataJobs(hooks?: AutopilotJobHooks): VideoAutopilotJobRegistry {
  const holder = globalThis as unknown as Record<symbol, VideoAutopilotJobRegistry | undefined>;
  holder[GLOBAL_KEY] ??= new VideoAutopilotJobRegistry(hooks);
  return holder[GLOBAL_KEY];
}
