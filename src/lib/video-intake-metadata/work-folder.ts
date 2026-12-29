// Video Library → Intake with metadata's working folder (Min, 2026-12-29). There is no
// output folder to choose: each run builds its `<ID>/` folders in a hidden folder inside
// the INPUT folder, and removes it when the run ends.
//
//   <input>/.intake-work/run-<time>/file-<input file name>/<ID>/      a queued .mp4
//   <input>/.intake-work/run-<time>/folder-<input folder name>/<ID>/  a queued sub-folder
//
// Inside the input so every move stays a rename on one volume (a temp folder elsewhere
// would copy each video twice). The dot keeps it out of the input listing. The slot's
// name is the video's input name, so a video still in it can always be put back where it
// came from — after a failed filing, a Stop, or a server restart (the next run in that
// input folder puts those back first).

import path from "node:path";
import { isInputFileName, type VideoPrepFileStore } from "@/lib/video-prep";
import type { IntakeQueueLogTone } from "@/lib/video-library";
import type { IntakeMetadataItem } from "./items";

export const INTAKE_WORK_FOLDER_NAME = ".intake-work";

const SLOT_PREFIX = { file: "file-", folder: "folder-" } as const;

type Log = (tone: IntakeQueueLogTone, text: string) => void;

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** `<input>/.intake-work`: every run's working folders live under it. */
export function intakeWorkRoot(inputPath: string): string {
  return path.join(inputPath, INTAKE_WORK_FOLDER_NAME);
}

/** One queued video's slot in the run folder, named after its input name. */
export function workSlotName(item: IntakeMetadataItem): string {
  return `${SLOT_PREFIX[item.kind]}${item.name}`;
}

/** The queued video a slot was made for; undefined for a name this module never makes. */
export function itemOfWorkSlot(slot: string): IntakeMetadataItem | undefined {
  for (const kind of ["file", "folder"] as const) {
    const prefix = SLOT_PREFIX[kind];
    if (slot.startsWith(prefix) && slot.length > prefix.length) return { kind, name: slot.slice(prefix.length) };
  }
  return undefined;
}

/** Makes `<input>/.intake-work/<run>/` and one slot per queued video. Throws if the input can't be written to. */
export async function openIntakeWorkFolder(
  files: VideoPrepFileStore,
  inputPath: string,
  runFolder: string,
  items: readonly IntakeMetadataItem[],
): Promise<void> {
  const root = intakeWorkRoot(inputPath);
  if (!(await files.isFolder(root))) await files.makeFolder(root);
  await files.makeFolder(runFolder);
  for (const item of items) {
    const slot = path.join(runFolder, workSlotName(item));
    if (!(await files.exists(slot))) await files.makeFolder(slot);
  }
}

/**
 * Puts every video still in a slot back in the input, then removes the slot. A video
 * whose original is still there (Clean up input off: it was a copy) is only dropped when
 * the sizes match. Returns false, the slot kept and the Log saying where, when anything
 * could not be put back — a video is never deleted.
 */
async function restoreSlot(files: VideoPrepFileStore, inputPath: string, slotFolder: string, log: Log): Promise<boolean> {
  const item = itemOfWorkSlot(path.basename(slotFolder));
  try {
    const videos: string[] = [];
    for (const name of (await files.listFiles(slotFolder)).filter(isInputFileName)) videos.push(path.join(slotFolder, name));
    for (const sub of await files.listFolders(slotFolder)) {
      for (const name of (await files.listFiles(path.join(slotFolder, sub))).filter(isInputFileName)) {
        videos.push(path.join(slotFolder, sub, name));
      }
    }
    if (videos.length > 0) {
      if (!item) {
        log("warning", `${slotFolder} holds a video but is not a slot this run makes, so it is kept. Move it by hand.`);
        return false;
      }
      const targetFolder = item.kind === "file" ? inputPath : path.join(inputPath, item.name);
      if (!(await files.isFolder(targetFolder))) await files.makeFolder(targetFolder);
      for (const video of videos) {
        const target = item.kind === "file" ? path.join(inputPath, item.name) : path.join(targetFolder, path.basename(video));
        const shown = path.relative(inputPath, target);
        if (await files.exists(target)) {
          if ((await files.fileSize(target)) === (await files.fileSize(video))) continue; // the original, still there
          log("warning", `${shown} is in the input folder and differs from the one in ${slotFolder}, which is kept. Sort it out by hand.`);
          return false;
        }
        await files.moveFile(video, target);
        log("info", `Put ${shown} back in the input folder.`);
      }
    }
    await files.removeFolder(slotFolder);
    return true;
  } catch (error) {
    log("warning", `Could not put back what is in ${slotFolder} (${messageOf(error)}). It is kept; move it by hand.`);
    return false;
  }
}

/**
 * The end of a run: every slot's unfiled video back in the input, then the run folder
 * and (when nothing else is in it) `.intake-work` removed. Never throws.
 */
export async function sweepIntakeWorkRun(
  files: VideoPrepFileStore,
  inputPath: string,
  runFolder: string,
  log: Log,
): Promise<void> {
  try {
    if (!(await files.isFolder(runFolder))) return;
    let kept = 0;
    for (const slot of await files.listFolders(runFolder)) {
      if (!(await restoreSlot(files, inputPath, path.join(runFolder, slot), log))) kept++;
    }
    if (kept > 0) {
      log("warning", `The working folder ${runFolder} is kept: ${kept} video folder(s) in it could not be put back.`);
      return;
    }
    await files.removeFolder(runFolder);
    const root = intakeWorkRoot(inputPath);
    if (await files.isFolder(root)) await files.removeFolderIfEmpty(root);
  } catch (error) {
    log("warning", `Could not clean up the working folder ${runFolder} (${messageOf(error)}).`);
  }
}

/**
 * Before a run: puts back the videos an interrupted run (server restart) left in this
 * input's `.intake-work`. Call only while no run is going. Returns how many it found.
 */
export async function recoverIntakeWork(files: VideoPrepFileStore, inputPath: string, log: Log): Promise<number> {
  const root = intakeWorkRoot(inputPath);
  if (!(await files.isFolder(root))) return 0;
  const runs = await files.listFolders(root);
  for (const run of runs) {
    log("warning", `Found ${run} in ${root}, left by a run that did not finish: putting its videos back first.`);
    await sweepIntakeWorkRun(files, inputPath, path.join(root, run), log);
  }
  if (runs.length === 0 && (await files.isFolder(root))) await files.removeFolderIfEmpty(root).catch(() => false);
  return runs.length;
}
