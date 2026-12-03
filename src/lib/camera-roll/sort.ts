import path from "node:path";
import { EXIF_HEADER_BYTES, readExifDateTime } from "../journal-photos";
import { createConcurrencyLimit } from "../shared/concurrency";
import { shuffle, type RandomSource } from "../shared/random";
import {
  KIND_FOLDERS,
  canThumbnail,
  classifyFile,
  dateSourceOf,
  extensionOf,
  isIgnoredFile,
  stemOf,
} from "./classify";
import { readMp4CreationTime } from "./mp4-date";
import { formatStem, parseNameFormat, wallClockOf, type NameToken } from "./name-format";
import { isSameOrInside, resolveWithinRoot } from "./paths";
import { claimUniqueName, planRenames, type RenameRequest } from "./plan-names";
import type { CameraRollFileStore, ThumbnailMaker } from "./ports";
import type {
  CameraRollReporter,
  CameraRollRunInput,
  CameraRollSummary,
  MediaKind,
  SourceFile,
  VerifyPair,
  WallClock,
} from "./types";
import { verifyCopies } from "./verify";

// The Camera Roll Sorter's one use-case. Called by the Tools screen (through the run
// registry, so it can be polled) and by the `camera-roll-sort` CLI command, with the
// same inputs and the same effects.
//
//   1. Sort: every top-level file of the source is copied (or moved) into
//      <target>/PHOTO, <target>/VIDEO or <target>/MISC. Never overwrites: a name already
//      taken there gets `_2`, `_3`, …
//   2. Photos: read each one's date (EXIF, else file date), plan every new name at once,
//      then rename — five at a time.
//   3. Videos: the same, dated from the MP4/MOV header, else the file date.
//   4. Optional ("Verify the files after processing", copies only, never on a dry run):
//      every renamed photo and video is compared with its original — size, then
//      SHA-256. See verify.ts.
//
// "Five at a time" is the screen's "five threads": the work is waiting on the NAS, not
// on the CPU, so five concurrent async workers do what five threads would, without
// worker-thread plumbing. Only files THIS run placed are renamed — anything already in
// PHOTO/VIDEO from an earlier run is left alone, and its names are respected.

/** How many files are worked on at once. */
export const CAMERA_ROLL_CONCURRENCY = 5;

/** How many random photos the gallery shows over a run. */
export const MAX_GALLERY_THUMBNAILS = 24;

/** Gallery thumbnail size, shorter side, in pixels. */
export const GALLERY_THUMBNAIL_SIZE = 160;

/** A refusal before any file was touched. The message is written for the screen. */
export class CameraRollError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CameraRollError";
  }
}

export interface CameraRollDeps {
  files: CameraRollFileStore;
  /** Omit to run without the gallery (the CLI does). */
  thumbnails?: ThumbnailMaker;
  random?: RandomSource;
  concurrency?: number;
}

/** A file this run put into a kind folder. */
interface PlacedFile {
  kind: MediaKind;
  /** Its name in the kind folder (planned only, on a dry run). */
  name: string;
  /** Its name in the source folder — what a dry run reads, since nothing was copied. */
  sourceName: string;
  /** Last-modified time of the original — what the file-date fallback reads. */
  modifiedAt: Date;
}

interface CheckedRun {
  sourcePath: string;
  targetPath: string;
  tokens: NameToken[];
}

/** Every refusal a run can meet before it starts, in the order a person would fix them. */
export async function checkCameraRollRun(
  input: CameraRollRunInput,
  root: string,
  files: CameraRollFileStore,
): Promise<CheckedRun> {
  if (root.trim() === "") {
    throw new CameraRollError(
      "The Camera Roll Sorter is not set up yet: an administrator has to choose its root " +
        "folder under Administration → Configuration → Application.",
    );
  }
  const sourcePath = resolveWithinRoot(root, input.sourcePath);
  if (sourcePath === undefined) {
    throw new CameraRollError(`The source folder has to be inside ${root}.`);
  }
  const targetPath = resolveWithinRoot(root, input.targetPath);
  if (targetPath === undefined) {
    throw new CameraRollError(`The target folder has to be inside ${root}.`);
  }
  const format = parseNameFormat(input.nameFormat);
  if (!format.ok) throw new CameraRollError(format.error);
  if (input.verifyAfter && !input.keepOriginals) {
    throw new CameraRollError(
      "Verifying needs the original files kept — turn on Keep the original files intact.",
    );
  }

  if (!(await files.isFolder(sourcePath))) {
    throw new CameraRollError(`There is no folder at ${sourcePath}.`);
  }
  // A source that IS one of the target's sort folders would sort files into themselves.
  for (const folder of Object.values(KIND_FOLDERS)) {
    if (isSameOrInside(path.join(targetPath, folder), sourcePath)) {
      throw new CameraRollError(
        `The source folder can't be the target's ${folder} folder — pick the camera roll itself.`,
      );
    }
  }
  return { sourcePath, targetPath, tokens: format.tokens };
}

export async function sortCameraRoll(
  input: CameraRollRunInput,
  root: string,
  deps: CameraRollDeps,
  reporter: CameraRollReporter,
): Promise<CameraRollSummary> {
  const { files } = deps;
  const { sourcePath, targetPath, tokens } = await checkCameraRollRun(input, root, files);
  const limit = createConcurrencyLimit(deps.concurrency ?? CAMERA_ROLL_CONCURRENCY);
  const mode = input.keepOriginals ? "copy" : "move";
  // A dry run walks exactly the same steps and plans exactly the same names; it only
  // skips the four writes (ensureFolder, transfer, rename) and says "would".
  const dryRun = input.dryRun;
  // A dry run copies nothing, so there is nothing to compare: verification is skipped.
  const verify = input.verifyAfter === true && input.keepOriginals && !dryRun;

  const listed = await files.listFiles(sourcePath);
  const work = listed.filter((file) => !isIgnoredFile(file.name));
  const byKind: Record<MediaKind, SourceFile[]> = { photo: [], video: [], misc: [] };
  for (const file of work) byKind[classifyFile(file.name)].push(file);

  const summary: CameraRollSummary = {
    dryRun,
    photos: byKind.photo.length,
    videos: byKind.video.length,
    misc: byKind.misc.length,
    renamed: 0,
    leftAsIs: 0,
    failed: 0,
    ignored: listed.length - work.length,
    verified: 0,
    mismatched: 0,
  };

  if (dryRun) {
    reporter.log("info", "DRY RUN — nothing will be created, copied, moved or renamed.");
  }
  reporter.log(
    "info",
    `Total ${summary.photos} photos and ${summary.videos} video files` +
      (summary.misc > 0 ? `, plus ${summary.misc} other files for MISC.` : "."),
  );
  if (summary.ignored > 0) {
    reporter.log("info", `Ignoring ${summary.ignored} hidden or system files (.DS_Store, Thumbs.db, …).`);
  }
  if (work.length === 0) {
    reporter.log("warn", "There is nothing to sort in that folder.");
    return summary;
  }

  // One step per file placed, plus one per photo and video renamed (or left as is), plus
  // — when verifying — one more per photo and video. Not every one will be verified
  // (only the renamed are), so the rest are counted off once verification ends; that
  // keeps the bar's total fixed instead of jumping when verifying starts.
  const verifySteps = verify ? summary.photos + summary.videos : 0;
  const total = work.length + summary.photos + summary.videos + verifySteps;
  let done = 0;
  const step = () => {
    done += 1;
    reporter.progress(done, total);
  };
  reporter.progress(0, total);

  // ---- 1. Sort into PHOTO / VIDEO / MISC ------------------------------------------
  reporter.log(
    "info",
    `${dryRun ? `Would ${mode}` : mode === "copy" ? "Copying" : "Moving"} the files into ${targetPath}…`,
  );
  const placed: PlacedFile[] = [];
  for (const kind of ["photo", "video", "misc"] as const) {
    if (byKind[kind].length === 0) continue;
    const folder = path.join(targetPath, KIND_FOLDERS[kind]);
    if (!dryRun) await files.ensureFolder(folder);
    const taken = new Set((await files.listNames(folder)).map((name) => name.toLowerCase()));
    // Names are claimed up front, in one pass, for the same reason renames are planned:
    // two workers must never pick the same free name.
    const destinations = byKind[kind].map((file) => ({
      file,
      name: claimUniqueName(stemOf(file.name), extensionAsWritten(file.name), taken),
    }));

    await Promise.all(
      destinations.map(({ file, name }) =>
        limit(async () => {
          try {
            if (!dryRun) {
              await files.transfer(path.join(sourcePath, file.name), path.join(folder, name), mode);
            }
            placed.push({ kind, name, sourceName: file.name, modifiedAt: file.modifiedAt });
            if (name !== file.name) {
              reporter.log(
                "info",
                `${KIND_FOLDERS[kind]} already has a ${file.name}; this one ${dryRun ? "would be" : "is"} ${name}.`,
              );
            }
          } catch (error) {
            summary.failed += 1;
            reporter.log("error", `Could not ${mode} ${file.name}: ${messageOf(error)}`);
            // Its rename step will never run, so count it off now.
            if (kind !== "misc") step();
          }
          step();
        }),
      ),
    );
  }
  const placedOf = (kind: MediaKind) => placed.filter((file) => file.kind === kind);
  const verb = dryRun ? `Would ${mode}` : mode === "copy" ? "Copied" : "Moved";
  reporter.log(
    "info",
    `${verb} ${placedOf("photo").length} photos to PHOTO, ${placedOf("video").length} videos to VIDEO` +
      (summary.misc > 0 ? ` and ${placedOf("misc").length} other files to MISC.` : "."),
  );

  // ---- 2 & 3. Date and rename ------------------------------------------------------
  const gallery = pickGallery(placedOf("photo"), deps);
  // Original vs renamed copy, for step 4. Filled only when verifying.
  const verifyPairs: VerifyPair[] = [];
  for (const kind of ["photo", "video"] as const) {
    const batch = placedOf(kind);
    if (batch.length === 0) continue;
    reporter.log("info", `Starting to process the ${batch.length} ${kind === "photo" ? "photos" : "videos"}...`);
    const folder = path.join(targetPath, KIND_FOLDERS[kind]);
    const sourceNameOf = new Map(batch.map((file) => [file.name, file.sourceName]));

    const requests: RenameRequest[] = [];
    await Promise.all(
      batch.map((file) =>
        limit(async () => {
          // A dry run copied nothing, so it reads the source file — read-only.
          const filePath = dryRun ? path.join(sourcePath, file.sourceName) : path.join(folder, file.name);
          if (gallery.has(file.name) && deps.thumbnails) {
            await sendThumbnail(filePath, file.name, deps, reporter);
          }
          try {
            const at = await readWallClock(filePath, file, deps.files, reporter);
            if (at === undefined) {
              summary.leftAsIs += 1;
              step();
              return;
            }
            requests.push({
              currentName: file.name,
              stem: formatStem(tokens, at),
              extension: extensionAsWritten(file.name),
            });
          } catch (error) {
            summary.failed += 1;
            reporter.log("error", `Could not read the date of ${file.name}: ${messageOf(error)}`);
            step();
          }
        }),
      ),
    );

    // On a dry run the placed files aren't in the folder, so their planned names are
    // added to what is — the plan then matches the one a real run would make.
    const existing = await files.listNames(folder);
    const plan = planRenames(requests, dryRun ? [...existing, ...batch.map((file) => file.name)] : existing);
    const alreadyNamed = requests.length - plan.length;
    summary.leftAsIs += alreadyNamed;
    for (let index = 0; index < alreadyNamed; index += 1) step();

    await Promise.all(
      plan.map(({ currentName, newName }) =>
        limit(async () => {
          try {
            reporter.log("info", `${dryRun ? "Would rename" : "Renaming"} file ${currentName} to ${newName}`);
            if (!dryRun) await files.rename(path.join(folder, currentName), path.join(folder, newName));
            summary.renamed += 1;
            if (verify) {
              verifyPairs.push({
                originalPath: path.join(sourcePath, sourceNameOf.get(currentName) ?? currentName),
                copyPath: path.join(folder, newName),
              });
            }
          } catch (error) {
            summary.failed += 1;
            reporter.log("error", `Could not rename ${currentName}: ${messageOf(error)}`);
          }
          step();
        }),
      ),
    );
  }

  // ---- 4. Verify the renamed copies against their originals -------------------------
  if (verify) {
    const result = await verifyCopies(verifyPairs, files, limit, reporter, step);
    summary.verified = result.verified;
    summary.mismatched = result.mismatched;
    for (let index = verifyPairs.length; index < verifySteps; index += 1) step();
  }

  reporter.log(
    summary.failed > 0 || summary.mismatched > 0 ? "warn" : "info",
    (dryRun ? "Dry run: " : "") +
      `Processing total ${work.length} files completed.` +
      (summary.failed > 0 ? ` ${summary.failed} could not be processed — see the errors above.` : "") +
      (summary.mismatched > 0 ? ` ${summary.mismatched} copies DO NOT match their original.` : "") +
      (dryRun ? " Nothing was changed." : ""),
  );
  return summary;
}

/**
 * When the file was taken, or `undefined` when it is to be left with its name.
 * Logs why whenever it falls back or skips, so the reader can see which files did.
 */
async function readWallClock(
  filePath: string,
  file: PlacedFile,
  files: CameraRollFileStore,
  reporter: CameraRollReporter,
): Promise<WallClock | undefined> {
  const source = dateSourceOf(file.name);
  if (source === "skip") {
    reporter.log("info", `Leaving ${file.name} as it is — .${extensionOf(file.name)} files are not renamed.`);
    return undefined;
  }
  if (source === "exif") {
    const exif = readExifDateTime(await files.readHead(filePath, EXIF_HEADER_BYTES));
    if (exif !== undefined) {
      const [year, month, day] = exif.date.split("-").map(Number);
      const [hour, minute, second] = (exif.time ?? "00:00:00").split(":").map(Number);
      if (exif.time === undefined) {
        reporter.log("warn", `${file.name} has an EXIF date but no time; using 00:00:00.`);
      }
      return { year, month, day, hour, minute, second };
    }
    reporter.log("warn", `No EXIF date in ${file.name}; using its file date instead.`);
  }
  if (source === "mp4") {
    const { size } = await files.stat(filePath);
    const created = await readMp4CreationTime(
      (offset, length) => files.readRange(filePath, offset, length),
      size,
    );
    if (created !== undefined) return wallClockOf(created);
    reporter.log("warn", `No recording date inside ${file.name}; using its file date instead.`);
  }
  return wallClockOf(file.modifiedAt);
}

/** The names of the photos that will appear in the gallery, chosen at random. */
function pickGallery(photos: PlacedFile[], deps: CameraRollDeps): Set<string> {
  if (!deps.thumbnails) return new Set();
  const candidates = photos.filter((file) => canThumbnail(file.name));
  const chosen = shuffle(candidates, deps.random ?? Math.random).slice(0, MAX_GALLERY_THUMBNAILS);
  return new Set(chosen.map((file) => file.name));
}

/** Reads the placed copy (never the original) and hands a thumbnail on. Best effort. */
async function sendThumbnail(
  filePath: string,
  name: string,
  deps: CameraRollDeps,
  reporter: CameraRollReporter,
): Promise<void> {
  try {
    const bytes = await deps.files.readAll(filePath);
    const jpeg = await deps.thumbnails!.render(bytes, { size: GALLERY_THUMBNAIL_SIZE });
    reporter.thumbnail(name, jpeg);
  } catch {
    // The gallery is entertainment; a photo sharp can't decode just isn't shown.
  }
}

/** The extension exactly as written (`JPG` stays `JPG`), or `""`. */
function extensionAsWritten(name: string): string {
  const stem = stemOf(name);
  return stem.length === name.length ? "" : name.slice(stem.length + 1);
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
