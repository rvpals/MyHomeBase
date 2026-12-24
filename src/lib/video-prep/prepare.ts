// Video Library Preparation's run (Min, 2026-12-22). For each `.mp4` at the top level of
// the input folder, A–Z:
//
//   1. Read the video ID and the note from the name. No ID, or an ID an earlier file
//      already had: skipped.
//   2. `<output>/<ID>` already there: skipped — a run never writes into a folder it did
//      not create.
//   3. Look the ID up: r18.dev, then libredmm, JavBus, Jav321 (2026-12-23) — the first
//      source that finds it wins. None does: skipped, the input left alone.
//   4. Fetch the cover. None usable: the folder is still built, without `fanart.jpg`
//      (the Video Library's intake accepts that, with a note).
//   5. Create the folder and put the video in as `<ID>.mp4`: with "Clean up input" on
//      it is MOVED (2026-12-23: a rename on one volume, instant, rather than a full copy
//      and a delete); off, it is COPIED (a copy-on-write clone where the filesystem can).
//      Check its size; write `fanart.jpg` and `<ID>.nfo` (with `<personal_note>`). Any
//      failure here moves a moved video back, removes the half-built folder, and leaves
//      the input as it was.
//
// Stop is honoured between files: the file being worked on is always finished, so a
// stop never leaves a half-copied video. A source that fails 3 lookups in a row (timed
// out, blocked, rate-limited, down) is left out for the rest of the run, and the next
// source answers instead; the run only gives up when EVERY source has been left out.

import path from "node:path";
import { resolveInsideRoot } from "@/lib/shared/file-root";
import { SOURCE_TRIP_AFTER, writeMovieNfo, type MovieSourceChain, type ScrapedMovie } from "@/lib/video-metadata";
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
  /** The fallback chain of sources (`FallbackMovieSource`); its breakers reset per run. */
  source: MovieSourceChain;
  covers: CoverFetcher;
  /** Milliseconds, for timing the copy or move in the Log. `Date.now` when absent. */
  now?: () => number;
}

export const FANART_FILE_NAME = "fanart.jpg";

/** "1.4 GB", "820 MB" — for the log. */
export function formatBytes(bytes: number): string {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  if (bytes >= 1024 ** 2) return `${Math.round(bytes / 1024 ** 2)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** "0.1 s", "42 s", "1:12" — how long a copy or move took. */
export function formatElapsed(ms: number): string {
  const seconds = ms / 1000;
  if (seconds < 10) return `${seconds.toFixed(1)} s`;
  if (seconds < 60) return `${Math.round(seconds)} s`;
  const whole = Math.round(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

/** " (58 MB/s)" for a transfer that took a second or more; "" for an instant one. */
export function formatRate(bytes: number, ms: number): string {
  if (ms < 1000) return "";
  return ` (${Math.round(bytes / 1024 ** 2 / (ms / 1000))} MB/s)`;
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
  reporter.log("info", `Sources, in order: ${deps.source.name}.`);
  deps.source.startRun();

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

    if (deps.source.exhausted() && index + 1 < items.length) {
      summary.notReached = items.length - index - 1;
      summary.gaveUp = `every source failed ${SOURCE_TRIP_AFTER} lookups in a row (${deps.source.trippedSources().join(", ")})`;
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
}

async function prepareOne(
  item: VideoPrepItem,
  inputPath: string,
  outputPath: string,
  cleanUpInput: boolean,
  deps: VideoPrepDeps,
  reporter: VideoPrepReporter,
): Promise<ItemOutcome> {
  const skipped = (reason: string): ItemOutcome => {
    reporter.log("warn", `  Skipped: ${reason}. The input file is left as it is.`);
    return { result: "skipped", cleanedUp: false };
  };
  if (item.skipReason !== undefined) return skipped(item.skipReason);

  const code = item.videoCode;
  const folder = path.join(outputPath, code);
  if (await deps.files.exists(folder)) return skipped(`${code} already exists in the output folder`);

  let movie: ScrapedMovie;
  try {
    const found = await deps.source.lookupDetailed(code);
    // Every source tried before the one that answered, and why it didn't.
    for (const attempt of found.attempts) {
      if (attempt.outcome === "found") continue;
      reporter.log(attempt.outcome === "not_found" ? "info" : "warn", `  ${attempt.source}: ${attempt.message}.`);
    }
    if (!found.movie) {
      return skipped(found.error?.kind === "not_found" ? `no source has ${code}` : `no source could be asked about ${code}`);
    }
    movie = found.movie;
  } catch (error) {
    return skipped(`the lookup failed (${messageOf(error)})`);
  }
  reporter.log("info", `  Found on ${movie.source}: ${movie.title || "(no title)"}`);

  let cover: Uint8Array | undefined;
  if (movie.coverUrl === "") {
    reporter.log("warn", `  No ${FANART_FILE_NAME}: ${movie.source} lists no cover for ${code}.`);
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
    return { result: "failed", cleanedUp: false };
  }

  // The video: MOVED when the input is to be cleaned up (2026-12-23 — a rename on one
  // volume, instant whatever the size), COPIED when it is kept (a copy-on-write clone
  // where the filesystem allows). Timed, so the Log shows which path each file took.
  const target = path.join(folder, videoName);
  const clock = deps.now ?? Date.now;
  let moved = false;
  try {
    const size = await deps.files.fileSize(source);
    reporter.log("info", `  ${cleanUpInput ? "Moving" : "Copying"} the video as ${videoName} (${formatBytes(size)})…`);
    const startedAt = clock();
    let how: string;
    if (cleanUpInput) {
      how = (await deps.files.moveFile(source, target)) === "renamed" ? "Moved" : "Moved (copied across volumes)";
      moved = true;
    } else {
      await deps.files.copyFile(source, target);
      how = "Copied";
    }
    const elapsed = clock() - startedAt;
    const placed = await deps.files.fileSize(target);
    if (placed !== size) throw new Error(`the video in the folder is ${placed} bytes, the original ${size}`);
    reporter.log("info", `  ${how} ${item.fileName} in ${formatElapsed(elapsed)}${formatRate(size, elapsed)}.`);
    if (cover) await deps.files.writeFile(path.join(folder, FANART_FILE_NAME), cover);
    await deps.files.writeFile(path.join(folder, `${code}.nfo`), writeMovieNfo(movie, { personalNote: item.personalNote }));
  } catch (error) {
    reporter.log("error", `  Failed: ${messageOf(error)}. The half-built folder is removed; the input file is left as it is.`);
    if (moved) {
      // The video already left the input folder: put it back before the folder goes.
      try {
        await deps.files.moveFile(target, source);
      } catch (moveError) {
        reporter.log("error", `  Could not move ${videoName} back to the input folder (${messageOf(moveError)}). It is in ${folder}; the folder is kept.`);
        return { result: "failed", cleanedUp: false };
      }
    }
    try {
      await deps.files.removeFolder(folder);
    } catch (removeError) {
      reporter.log("error", `  Could not remove ${folder} (${messageOf(removeError)}). Remove it by hand.`);
    }
    return { result: "failed", cleanedUp: false };
  }

  reporter.log(
    "success",
    `  Prepared ${folder}: ${videoName}, ${code}.nfo${cover ? `, ${FANART_FILE_NAME}` : ""}` +
      (item.personalNote !== "" ? ` (personal note: "${item.personalNote}")` : "") +
      ".",
  );
  if (cleanUpInput) reporter.log("info", `  Cleaned up: ${item.fileName} moved out of the input folder.`);
  return { result: "prepared", cleanedUp: cleanUpInput };
}
