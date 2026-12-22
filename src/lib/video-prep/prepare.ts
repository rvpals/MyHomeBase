// Video Library Preparation's run (Min, 2026-12-22). For each `.mp4` at the top level of
// the input folder, A–Z:
//
//   1. Read the video ID and the note from the name. No ID, or an ID an earlier file
//      already had: skipped.
//   2. `<output>/<ID>` already there: skipped — a run never writes into a folder it did
//      not create.
//   3. Look the ID up on r18.dev. Not found: skipped, the input left alone.
//   4. Fetch the cover. None usable: the folder is still built, without `fanart.jpg`
//      (the Video Library's intake accepts that, with a note).
//   5. Create the folder; copy the video in as `<ID>.mp4` and check the copy's size;
//      write `fanart.jpg` and `<ID>.nfo` (with `<personal_note>`). Any failure here
//      removes the half-built folder and leaves the input alone.
//   6. With "Clean up input" on, delete the input file — only now, after 5 succeeded.
//
// Stop is honoured between files: the file being worked on is always finished, so a
// stop never leaves a half-copied video. Three r18.dev refusals in a row (blocked,
// rate-limited, down) end the run: every later lookup would fail the same way.

import path from "node:path";
import { resolveInsideRoot } from "@/lib/shared/file-root";
import { ScrapeError, isSourceTrouble, writeMovieNfo, type MovieMetadataSource, type ScrapedMovie } from "@/lib/video-metadata";
import { isInputFileName, planPrepItems } from "./file-name";
import type { CoverFetcher, VideoPrepFileStore } from "./ports";
import type { VideoPrepItem, VideoPrepReporter, VideoPrepRunInput, VideoPrepSummary } from "./types";

/** A refusal the reader caused (a bad folder), worded for them — not a crash. */
export class VideoPrepError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "VideoPrepError";
  }
}

export interface VideoPrepDeps {
  files: VideoPrepFileStore;
  source: MovieMetadataSource;
  covers: CoverFetcher;
}

/** Consecutive source refusals after which the run gives up. */
export const MAX_SOURCE_TROUBLE_IN_A_ROW = 3;

export const FANART_FILE_NAME = "fanart.jpg";

/** "1.4 GB", "820 MB" — for the log. */
export function formatBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  if (bytes >= 1024 ** 2) return `${Math.round(bytes / 1024 ** 2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

function confine(root: string, folder: string, label: string): string {
  try {
    return resolveInsideRoot(root, folder, {
      notSet: "No root folder is set up for Video Library Preparation yet. An administrator sets it at Administration → Configuration → Application.",
      outside: `The ${label} has to be inside ${root}.`,
    });
  } catch (error) {
    throw new VideoPrepError(messageOf(error));
  }
}

/**
 * Checks a request and resolves its folders: both inside the root, both existing folders.
 * Throws a `VideoPrepError` worded for the reader.
 */
export async function checkVideoPrepRun(
  input: VideoPrepRunInput,
  root: string,
  files: VideoPrepFileStore,
): Promise<{ inputPath: string; outputPath: string }> {
  const inputPath = confine(root, input.inputPath, "input folder");
  const outputPath = confine(root, input.outputPath, "output folder");
  if (!(await files.isFolder(inputPath))) throw new VideoPrepError(`There is no folder at ${inputPath}.`);
  if (!(await files.isFolder(outputPath))) throw new VideoPrepError(`There is no folder at ${outputPath}.`);
  return { inputPath, outputPath };
}

/** Runs the whole preparation. Resolves with the tally; throws only a `VideoPrepError` or a crash. */
export async function prepareVideos(
  input: VideoPrepRunInput,
  root: string,
  deps: VideoPrepDeps,
  reporter: VideoPrepReporter,
): Promise<VideoPrepSummary> {
  const { inputPath, outputPath } = await checkVideoPrepRun(input, root, deps.files);
  const allNames = await deps.files.listFiles(inputPath);
  const items = planPrepItems(allNames.filter(isInputFileName));
  const others = allNames.length - items.length;

  const summary: VideoPrepSummary = {
    total: items.length,
    prepared: 0,
    skipped: 0,
    failed: 0,
    cleanedUp: 0,
    notReached: 0,
    stopped: false,
  };
  reporter.log(
    "info",
    `Found ${items.length} .mp4 file${items.length === 1 ? "" : "s"} in ${inputPath}` +
      (others > 0 ? ` (${others} other file${others === 1 ? "" : "s"} left alone).` : "."),
  );
  reporter.log("info", `Output folder: ${outputPath}. Clean up input after each item: ${input.cleanUpInput ? "on" : "off"}.`);
  reporter.progress(0, items.length);

  let troubleInARow = 0;
  for (const [index, item] of items.entries()) {
    if (reporter.shouldStop()) {
      summary.stopped = true;
      summary.notReached = items.length - index;
      reporter.log("warn", `Stopped. ${summary.notReached} file(s) were not processed and are left as they are.`);
      break;
    }
    reporter.log("info", `[${index + 1}/${items.length}] ${item.fileName}`);
    const outcome = await prepareOne(item, inputPath, outputPath, input.cleanUpInput, deps, reporter);
    summary[outcome.result] += 1;
    if (outcome.cleanedUp) summary.cleanedUp += 1;
    reporter.progress(index + 1, items.length);

    troubleInARow = outcome.sourceTrouble ? troubleInARow + 1 : 0;
    if (troubleInARow >= MAX_SOURCE_TROUBLE_IN_A_ROW && index + 1 < items.length) {
      summary.notReached = items.length - index - 1;
      summary.gaveUp = `r18.dev refused ${MAX_SOURCE_TROUBLE_IN_A_ROW} lookups in a row`;
      reporter.log("error", `Gave up: ${summary.gaveUp}. ${summary.notReached} file(s) were not processed. Try again later.`);
      break;
    }
  }

  reporter.log(
    summary.failed > 0 ? "warn" : "success",
    `Done. ${summary.prepared} prepared, ${summary.skipped} skipped, ${summary.failed} failed` +
      (input.cleanUpInput ? `, ${summary.cleanedUp} input file(s) cleaned up` : "") +
      (summary.notReached > 0 ? `, ${summary.notReached} not reached` : "") +
      ".",
  );
  return summary;
}

interface ItemOutcome {
  result: "prepared" | "skipped" | "failed";
  cleanedUp: boolean;
  /** The source refused (blocked / rate-limited / down), as opposed to not knowing this video. */
  sourceTrouble: boolean;
}

async function prepareOne(
  item: VideoPrepItem,
  inputPath: string,
  outputPath: string,
  cleanUpInput: boolean,
  deps: VideoPrepDeps,
  reporter: VideoPrepReporter,
): Promise<ItemOutcome> {
  const skipped = (reason: string, sourceTrouble = false): ItemOutcome => {
    reporter.log("warn", `  Skipped: ${reason}. The input file is left as it is.`);
    return { result: "skipped", cleanedUp: false, sourceTrouble };
  };
  if (item.skipReason !== undefined) return skipped(item.skipReason);

  const code = item.videoCode;
  const folder = path.join(outputPath, code);
  if (await deps.files.exists(folder)) return skipped(`${code} already exists in the output folder`);

  let movie: ScrapedMovie;
  try {
    movie = await deps.source.lookup(code);
  } catch (error) {
    const reason = error instanceof ScrapeError ? error.message : `the lookup failed (${messageOf(error)})`;
    return skipped(reason.replace(/\.$/, ""), isSourceTrouble(error));
  }
  reporter.log("info", `  Found on ${deps.source.name}: ${movie.title || "(no title)"}`);

  let cover: Uint8Array | undefined;
  if (movie.coverUrl === "") {
    reporter.log("warn", `  No ${FANART_FILE_NAME}: ${deps.source.name} lists no cover for ${code}.`);
  } else {
    try {
      cover = await deps.covers.fetchCover(movie.coverUrl);
    } catch (error) {
      reporter.log("warn", `  No ${FANART_FILE_NAME}: ${messageOf(error)}`);
    }
  }

  const source = path.join(inputPath, item.fileName);
  const videoName = `${code}${path.extname(item.fileName).toLowerCase()}`;
  try {
    await deps.files.makeFolder(folder);
  } catch (error) {
    reporter.log("error", `  Failed: could not create ${folder} (${messageOf(error)}).`);
    return { result: "failed", cleanedUp: false, sourceTrouble: false };
  }

  try {
    const size = await deps.files.fileSize(source);
    reporter.log("info", `  Copying the video as ${videoName} (${formatBytes(size)})…`);
    const target = path.join(folder, videoName);
    await deps.files.copyFile(source, target);
    const copied = await deps.files.fileSize(target);
    if (copied !== size) throw new Error(`the copy is ${copied} bytes, the original ${size}`);
    if (cover) await deps.files.writeFile(path.join(folder, FANART_FILE_NAME), cover);
    await deps.files.writeFile(path.join(folder, `${code}.nfo`), writeMovieNfo(movie, { personalNote: item.personalNote }));
  } catch (error) {
    reporter.log("error", `  Failed: ${messageOf(error)}. The half-built folder is removed; the input file is left as it is.`);
    try {
      await deps.files.removeFolder(folder);
    } catch (removeError) {
      reporter.log("error", `  Could not remove ${folder} (${messageOf(removeError)}). Remove it by hand.`);
    }
    return { result: "failed", cleanedUp: false, sourceTrouble: false };
  }

  reporter.log(
    "success",
    `  Prepared ${folder}: ${videoName}, ${code}.nfo${cover ? `, ${FANART_FILE_NAME}` : ""}` +
      (item.personalNote !== "" ? ` (personal note: "${item.personalNote}")` : "") +
      ".",
  );

  if (!cleanUpInput) return { result: "prepared", cleanedUp: false, sourceTrouble: false };
  try {
    await deps.files.deleteFile(source);
    reporter.log("info", `  Cleaned up: erased ${item.fileName} from the input folder.`);
    return { result: "prepared", cleanedUp: true, sourceTrouble: false };
  } catch (error) {
    reporter.log("warn", `  Could not erase ${item.fileName} from the input folder (${messageOf(error)}). Its folder is complete.`);
    return { result: "prepared", cleanedUp: false, sourceTrouble: false };
  }
}
