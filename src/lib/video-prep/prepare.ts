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
// VR mode (Min, 2026-12-27) is the same run with one difference: each SUB-FOLDER of the
// input is one video (`DEVR-066/`), and every `.mp4` in it is a part — moved or copied
// together, under their own names, all or nothing. With clean-up on, the emptied input
// sub-folder is removed; one still holding other files is kept.
//
// Stop is honoured between files: the file being worked on is always finished, so a
// stop never leaves a half-copied video. A source that fails 3 lookups in a row (timed
// out, blocked, rate-limited, down) is left out for the rest of the run, and the next
// source answers instead; the run only gives up when EVERY source has been left out.

import path from "node:path";
import { resolveInsideRoot } from "@/lib/shared/file-root";
import { SOURCE_TRIP_AFTER, writeMovieNfo, type MovieSourceChain, type ScrapedMovie } from "@/lib/video-metadata";
import { isInputFileName, planPrepItems, planVrItems, type InputFolder } from "./file-name";
import { PREP_SCREENSHOT_COUNT, PREP_SCREENSHOT_TRIES, screenshotFileName } from "./images";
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

/** The videos a run will work through, and what it leaves alone, as the Log puts it. */
async function planRun(
  input: VideoPrepRunInput,
  inputPath: string,
  files: VideoPrepFileStore,
): Promise<{ items: VideoPrepItem[]; found: string }> {
  const topLevel = await files.listFiles(inputPath);
  if (!input.vrMode) {
    const items = planPrepItems(topLevel.filter(isInputFileName));
    const others = topLevel.length - items.length;
    return {
      items,
      found:
        `Found ${items.length} .mp4 file${items.length === 1 ? "" : "s"} in ${inputPath}` +
        (others > 0 ? ` (${others} other file${others === 1 ? "" : "s"} left alone).` : "."),
    };
  }
  // VR mode: each sub-folder is one video; loose files at the top are not read.
  const folders: InputFolder[] = [];
  for (const name of await files.listFolders(inputPath)) {
    folders.push({ name, fileNames: await files.listFiles(path.join(inputPath, name)) });
  }
  const items = planVrItems(folders);
  const loose = topLevel.filter(isInputFileName).length;
  return {
    items,
    found:
      `VR mode: found ${items.length} folder${items.length === 1 ? "" : "s"} in ${inputPath}, one video each` +
      (loose > 0 ? ` (${loose} loose .mp4 file${loose === 1 ? "" : "s"} at the top left alone: VR mode reads folders).` : "."),
  };
}

/** Runs the whole preparation. Resolves with the tally; throws only a `VideoPrepError` or a crash. */
export async function prepareVideos(
  input: VideoPrepRunInput,
  root: string,
  deps: VideoPrepDeps,
  reporter: VideoPrepReporter,
): Promise<VideoPrepSummary> {
  const { inputPath, outputPath } = await checkVideoPrepRun(input, root, deps.files);
  const { items, found } = await planRun(input, inputPath, deps.files);
  const vrMode = input.vrMode === true;

  const summary: VideoPrepSummary = {
    total: items.length,
    prepared: 0,
    skipped: 0,
    failed: 0,
    cleanedUp: 0,
    notReached: 0,
    stopped: false,
  };
  reporter.log("info", found);
  reporter.log("info", `Output folder: ${outputPath}. Clean up input after each item: ${input.cleanUpInput ? "on" : "off"}. VR Video: ${vrMode ? "on" : "off"}.`);
  reporter.progress(0, items.length);
  reporter.log("info", `Sources, in order: ${deps.source.name}.`);
  deps.source.startRun();

  for (const [index, item] of items.entries()) {
    if (reporter.shouldStop()) {
      summary.stopped = true;
      summary.notReached = items.length - index;
      reporter.log("warn", `Stopped. ${summary.notReached} video(s) were not processed and are left as they are.`);
      break;
    }
    reporter.log("info", `[${index + 1}/${items.length}] ${item.fileName}${item.folderName ? ` (${item.files.length} .mp4 file${item.files.length === 1 ? "" : "s"})` : ""}`);
    const outcome = await prepareOne(item, inputPath, outputPath, input, deps, reporter);
    summary[outcome.result] += 1;
    if (outcome.cleanedUp) summary.cleanedUp += 1;
    reporter.progress(index + 1, items.length);

    if (deps.source.exhausted() && index + 1 < items.length) {
      summary.notReached = items.length - index - 1;
      summary.gaveUp = `every source failed ${SOURCE_TRIP_AFTER} lookups in a row (${deps.source.trippedSources().join(", ")})`;
      reporter.log("error", `Gave up: ${summary.gaveUp}. ${summary.notReached} video(s) were not processed. Try again later.`);
      break;
    }
  }

  reporter.log(
    summary.failed > 0 ? "warn" : "success",
    `Done. ${summary.prepared} prepared, ${summary.skipped} skipped, ${summary.failed} failed` +
      (input.cleanUpInput ? `, ${summary.cleanedUp} cleaned up from the input` : "") +
      (summary.notReached > 0 ? `, ${summary.notReached} not reached` : "") +
      ".",
  );
  return summary;
}

/** What `prepareOne` did with one video. Exported for Video Library → Intake with metadata (2026-12-28). */
export interface ItemOutcome {
  result: "prepared" | "skipped" | "failed";
  cleanedUp: boolean;
}

/**
 * The cover as JPEG, or `undefined`. From the source that found the video; when that
 * fails (Min, 2026-12-27), from the other sources in chain order — the first whose
 * cover downloads wins. Every step is logged; a missing cover never fails the video.
 */
async function fetchCoverWithFallback(
  code: string,
  movie: ScrapedMovie,
  deps: VideoPrepDeps,
  reporter: VideoPrepReporter,
): Promise<Uint8Array | undefined> {
  if (movie.coverUrl !== "") {
    try {
      return await deps.covers.fetchCover(movie.coverUrl);
    } catch (error) {
      reporter.log("warn", `  ${movie.source}'s cover failed: ${messageOf(error)}`);
    }
  } else {
    reporter.log("warn", `  ${movie.source} lists no cover for ${code}.`);
  }
  for await (const { attempt, movie: other } of deps.source.alternatives(code, movie.source)) {
    if (!other) {
      reporter.log("info", `  ${attempt.source} for the cover: ${attempt.message}.`);
      continue;
    }
    if (other.coverUrl === "") {
      reporter.log("info", `  ${attempt.source} for the cover: it lists none.`);
      continue;
    }
    try {
      const cover = await deps.covers.fetchCover(other.coverUrl);
      reporter.log("info", `  The cover comes from ${attempt.source} instead.`);
      return cover;
    } catch (error) {
      reporter.log("warn", `  ${attempt.source}'s cover failed too: ${messageOf(error)}`);
    }
  }
  reporter.log("warn", `  No ${FANART_FILE_NAME}: no source has a usable cover for ${code}.`);
  return undefined;
}

/**
 * Up to two screenshots as JPEG (Min, 2026-12-27), from the list the source gave, in its
 * order: one that fails is skipped and the next tried, up to `PREP_SCREENSHOT_TRIES`.
 * Fewer, or none, never fails the video.
 */
async function fetchScreenshots(
  code: string,
  movie: ScrapedMovie,
  deps: VideoPrepDeps,
  reporter: VideoPrepReporter,
): Promise<Uint8Array[]> {
  if (movie.screenshotUrls.length === 0) {
    reporter.log("info", `  No screenshots: ${movie.source} lists none for ${code}.`);
    return [];
  }
  const shots: Uint8Array[] = [];
  for (const url of movie.screenshotUrls.slice(0, PREP_SCREENSHOT_TRIES)) {
    if (shots.length >= PREP_SCREENSHOT_COUNT) break;
    try {
      shots.push(await deps.covers.fetchScreenshot(url));
    } catch (error) {
      reporter.log("warn", `  A screenshot was skipped: ${messageOf(error)}`);
    }
  }
  reporter.log(shots.length === PREP_SCREENSHOT_COUNT ? "info" : "warn", `  Screenshots: ${shots.length} of ${PREP_SCREENSHOT_COUNT} downloaded.`);
  return shots;
}

/** One file of a video: where it is, and where it goes. */
interface PartPlan {
  name: string;
  source: string;
  target: string;
}

/**
 * Prepares ONE video into `<outputPath>/<ID>/`. Exported unchanged (2026-12-28) so Video
 * Library → Intake with metadata can prepare each queued video just before filing it.
 * The caller checks the folders first (`checkVideoPrepRun`) and starts the source chain's
 * run (`source.startRun()`).
 */
export async function prepareOne(
  item: VideoPrepItem,
  inputPath: string,
  outputPath: string,
  options: VideoPrepRunInput,
  deps: VideoPrepDeps,
  reporter: VideoPrepReporter,
): Promise<ItemOutcome> {
  const cleanUpInput = options.cleanUpInput;
  const leftAs = item.folderName ? "The input folder is left as it is." : "The input file is left as it is.";
  const skipped = (reason: string): ItemOutcome => {
    reporter.log("warn", `  Skipped: ${reason}. ${leftAs}`);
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

  const cover = await fetchCoverWithFallback(code, movie, deps, reporter);
  const screenshots = options.downloadScreenshots === false ? [] : await fetchScreenshots(code, movie, deps, reporter);

  // A plain file is renamed to `<ID>.mp4`; a VR folder's parts keep their own names (Min,
  // 2026-12-27: the Video Library's intake names the parts when it files them).
  const sourceFolder = item.folderName ? path.join(inputPath, item.folderName) : inputPath;
  const parts: PartPlan[] = item.files.map((name) => ({
    name,
    source: path.join(sourceFolder, name),
    target: path.join(folder, item.folderName ? name : `${code}${path.extname(name).toLowerCase()}`),
  }));

  try {
    await deps.files.makeFolder(folder);
  } catch (error) {
    reporter.log("error", `  Failed: could not create ${folder} (${messageOf(error)}).`);
    return { result: "failed", cleanedUp: false };
  }

  // Each file: MOVED when the input is to be cleaned up (2026-12-23 — a rename on one
  // volume, instant whatever the size), COPIED when it is kept (a copy-on-write clone
  // where the filesystem allows). Timed, so the Log shows which path each file took.
  const clock = deps.now ?? Date.now;
  const moved: PartPlan[] = [];
  try {
    for (const part of parts) {
      const size = await deps.files.fileSize(part.source);
      const placedAs = path.basename(part.target);
      reporter.log("info", `  ${cleanUpInput ? "Moving" : "Copying"} ${part.name}${placedAs !== part.name ? ` as ${placedAs}` : ""} (${formatBytes(size)})…`);
      const startedAt = clock();
      let how: string;
      if (cleanUpInput) {
        how = (await deps.files.moveFile(part.source, part.target)) === "renamed" ? "Moved" : "Moved (copied across volumes)";
        moved.push(part);
      } else {
        await deps.files.copyFile(part.source, part.target);
        how = "Copied";
      }
      const elapsed = clock() - startedAt;
      const placed = await deps.files.fileSize(part.target);
      if (placed !== size) throw new Error(`${placedAs} in the folder is ${placed} bytes, the original ${size}`);
      reporter.log("info", `  ${how} ${part.name} in ${formatElapsed(elapsed)}${formatRate(size, elapsed)}.`);
    }
    if (cover) await deps.files.writeFile(path.join(folder, FANART_FILE_NAME), cover);
    for (const [index, shot] of screenshots.entries()) {
      await deps.files.writeFile(path.join(folder, screenshotFileName(code, index + 1)), shot);
    }
    await deps.files.writeFile(path.join(folder, `${code}.nfo`), writeMovieNfo(movie, { personalNote: item.personalNote }));
  } catch (error) {
    reporter.log("error", `  Failed: ${messageOf(error)}. The half-built folder is removed; ${leftAs.charAt(0).toLowerCase()}${leftAs.slice(1)}`);
    // Files already moved out of the input go back, last first, before the folder goes.
    for (const part of [...moved].reverse()) {
      try {
        await deps.files.moveFile(part.target, part.source);
      } catch (moveError) {
        reporter.log("error", `  Could not move ${part.name} back to the input (${messageOf(moveError)}). It is in ${folder}; the folder is kept.`);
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

  const placedNames = parts.map((part) => path.basename(part.target));
  reporter.log(
    "success",
    `  Prepared ${folder}: ${placedNames.join(", ")}, ${code}.nfo${cover ? `, ${FANART_FILE_NAME}` : ""}` +
      (screenshots.length > 0 ? `, ${screenshots.map((_, index) => screenshotFileName(code, index + 1)).join(", ")}` : "") +
      (item.personalNote !== "" ? ` (personal note: "${item.personalNote}")` : "") +
      ".",
  );
  if (!cleanUpInput) return { result: "prepared", cleanedUp: false };

  if (!item.folderName) {
    reporter.log("info", `  Cleaned up: ${item.fileName} moved out of the input folder.`);
    return { result: "prepared", cleanedUp: true };
  }
  // VR: the parts are out; the input sub-folder goes too, but only when nothing is left in it.
  try {
    const removed = await deps.files.removeFolderIfEmpty(sourceFolder);
    reporter.log(
      "info",
      removed
        ? `  Cleaned up: the ${parts.length} .mp4 file(s) moved out, and the empty folder ${item.folderName} removed.`
        : `  Cleaned up: the ${parts.length} .mp4 file(s) moved out; the folder ${item.folderName} is kept, as other files are still in it.`,
    );
  } catch (error) {
    reporter.log("warn", `  The .mp4 files moved out, but the folder ${item.folderName} could not be removed (${messageOf(error)}).`);
  }
  return { result: "prepared", cleanedUp: true };
}
