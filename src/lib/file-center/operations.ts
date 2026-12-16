import path from "node:path";
import type { Writable } from "node:stream";
import { finished } from "node:stream/promises";
import { writableSink, ZipStreamWriter } from "../zip";
import { codeOf, describeFileError, FileCenterError, isAbortError } from "./errors";
import { isAlreadyCompressed } from "./kinds";
import { numberedName, uniqueName, validateEntryName, withZipExtension } from "./names";
import {
  baseNameOf,
  confine,
  confineFolder,
  isSameOrInside,
  joinRelative,
  resolveRoot,
  toRelative,
  type ConfinedPath,
} from "./paths";
import type { FileCenterFileStore } from "./ports";
import type { ConflictPolicy, FileCenterJobInput, JobReporter, ZipCompression } from "./types";

// Copy, move, delete and zip: the use-cases behind File Center's toolbar.
//
// Each is checked first (`checkFileCenterJob`, cheap, before anything changes, so a bad
// request is an answer to the click) and then run (`runFileCenterJob`, long, reporting
// as it goes). The web runs the second half in the background; the CLI awaits it.
//
// The rules that keep a reader's files safe, all enforced here rather than in a screen:
// - A file is written as `.name.part` and renamed into place only once complete, so an
//   interruption never leaves a half-written file under the real name.
// - A move across volumes copies first and deletes the original only once every file
//   in it arrived. An interruption leaves both copies, never neither.
// - Delete goes to the root's `#recycle` folder unless the reader asks for permanent.
// - Links are never followed while walking a folder, so nothing outside the root is
//   copied, zipped or deleted through one.
// - One failed file is recorded and skipped; the job carries on with the rest.

/** The prefix of an in-progress file. Hidden (a dot-file), so listings don't show it. */
function partNameFor(name: string): string {
  return `.${name}.part`;
}

/**
 * Abandons a half-written `.part` file: closes its stream, THEN deletes it.
 *
 * The order matters on Windows, where a file still open can't be deleted — removing it
 * straight after `destroy()` failed quietly and left the `.part` behind. `finished`
 * settles once the stream has closed (it rejects with "premature close", which is the
 * expected outcome here, hence the catch).
 */
async function discardPart(output: Writable, part: string, store: FileCenterFileStore): Promise<void> {
  output.destroy();
  await finished(output).catch(() => undefined);
  await store.remove(part).catch(() => undefined);
}

/** The recycle folder's name — Synology's own, so at a share's top it IS the share's bin. */
export const RECYCLE_FOLDER = "#recycle";

/** Whether a relative path is the recycle folder or inside it. */
export function isInRecycle(relative: string): boolean {
  const first = relative.split("/")[0]?.toLowerCase();
  return first === RECYCLE_FOLDER;
}

interface Counts {
  items: number;
  bytes: number;
}

/** Files and bytes under a path, links skipped. A folder with no files counts 0 items. */
async function countTree(absolute: string, store: FileCenterFileStore, signal?: AbortSignal): Promise<Counts> {
  const facts = await store.stat(absolute);
  if (!facts.isFolder) return { items: 1, bytes: facts.size };
  const total: Counts = { items: 0, bytes: 0 };
  for (const item of await store.readFolder(absolute)) {
    signal?.throwIfAborted();
    if (item.isSymbolicLink) continue;
    const counts = await countTree(path.join(absolute, item.name), store, signal);
    total.items += counts.items;
    total.bytes += counts.bytes;
  }
  return total;
}

/** A job, checked and ready to run. */
export interface CheckedJob {
  input: FileCenterJobInput;
  sources: ConfinedPath[];
  destination?: ConfinedPath;
}

/**
 * Validates a job against the disk before anything changes. Throws `FileCenterError`
 * with a reader-facing message.
 *
 * Sources are de-duplicated, and one inside another selected folder is dropped — the
 * folder brings it along, and handling it twice would copy it twice or fail the second
 * delete.
 */
export async function checkFileCenterJob(
  input: FileCenterJobInput,
  root: string,
  store: FileCenterFileStore,
): Promise<CheckedJob> {
  resolveRoot(root);
  const confined: ConfinedPath[] = [];
  for (const source of input.sources) {
    const checked = await confine(root, source, store);
    if (checked.relative === "") throw new FileCenterError("The File Center folder itself can't be copied, moved, deleted or zipped.");
    if (!confined.some((other) => other.relative === checked.relative)) confined.push(checked);
  }
  const sources = confined.filter(
    (source) => !confined.some((other) => other !== source && isSameOrInside(other.absolute, source.absolute)),
  );
  if (sources.length === 0) throw new FileCenterError("Select at least one item.");

  if (input.kind === "delete") return { input, sources };

  const destination = await confineFolder(root, input.destination, store);
  if (input.kind === "zip") {
    const problem = validateEntryName(withZipExtension(input.archiveName.trim()));
    if (problem) throw new FileCenterError(`Archive name: ${problem}`);
    return { input, sources, destination };
  }

  for (const source of sources) {
    if ((await store.stat(source.absolute)).isFolder && isSameOrInside(source.absolute, destination.absolute)) {
      throw new FileCenterError(`/${source.relative} can't be ${input.kind === "copy" ? "copied" : "moved"} into itself.`);
    }
  }
  return { input, sources, destination };
}

/** A short description of a job, for the jobs list and the CLI. */
export function describeJob(input: FileCenterJobInput): string {
  const what = input.sources.length === 1 ? `"${baseNameOf(input.sources[0])}"` : `${input.sources.length} items`;
  switch (input.kind) {
    case "copy":
      return `Copy ${what} to /${input.destination}`;
    case "move":
      return `Move ${what} to /${input.destination}`;
    case "delete":
      return `${input.permanent ? "Permanently delete" : "Delete"} ${what}`;
    case "zip":
      return `Zip ${what} into ${withZipExtension(input.archiveName.trim())}`;
  }
}

/** What a finished job hands back. */
export interface JobOutcome {
  resultPath?: string;
}

/** The running job's plumbing, threaded through the recursive helpers. */
class JobContext {
  failureCount = 0;

  constructor(
    readonly root: string,
    readonly store: FileCenterFileStore,
    readonly reporter: JobReporter,
  ) {}

  get signal(): AbortSignal {
    return this.reporter.signal;
  }

  relative(absolute: string): string {
    return toRelative(this.root, absolute);
  }

  fail(absolute: string, message: string): void {
    this.failureCount += 1;
    this.reporter.failure(this.relative(absolute), message);
  }

  /** Counts work as handled without doing it (skipped, failed, renamed in one go). */
  account(counts: Counts): void {
    this.reporter.bytes(counts.bytes);
    this.reporter.itemsDone(counts.items);
  }

  /** `countTree` that never throws: an unreadable tree counts as one item. */
  async countQuietly(absolute: string): Promise<Counts> {
    try {
      return await countTree(absolute, this.store, this.signal);
    } catch (error) {
      if (isAbortError(error, this.signal)) throw error;
      return { items: 1, bytes: 0 };
    }
  }
}

/** Runs a checked job to the end. Throws only on cancel or a job-wide failure. */
export async function runFileCenterJob(
  job: CheckedJob,
  root: string,
  store: FileCenterFileStore,
  reporter: JobReporter,
): Promise<JobOutcome> {
  const context = new JobContext(root, store, reporter);
  const totals: Counts = { items: 0, bytes: 0 };
  for (const source of job.sources) {
    const counts = await context.countQuietly(source.absolute);
    totals.items += counts.items;
    totals.bytes += counts.bytes;
  }
  reporter.started(totals.items, totals.bytes);

  const { input } = job;
  if (input.kind === "delete") {
    await deleteSources(job.sources, input.permanent, context);
    return {};
  }
  if (input.kind === "zip") return zipSources(job.sources, job.destination!, input.archiveName, input.compression, context);

  for (const source of job.sources) {
    reporter.signal.throwIfAborted();
    const name = baseNameOf(source.relative);
    if (input.kind === "copy") await copyInto(source.absolute, job.destination!.absolute, name, input.conflict, context);
    else await moveInto(source.absolute, job.destination!.absolute, name, input.conflict, context);
  }
  return {};
}

/**
 * Where a source lands, after the conflict policy has had its say. `undefined` means
 * "don't" (skipped, or a file-versus-folder clash, already accounted for).
 */
async function resolveTarget(
  sourceAbsolute: string,
  sourceIsFolder: boolean,
  targetFolder: string,
  name: string,
  policy: ConflictPolicy,
  context: JobContext,
): Promise<{ target: string; merge: boolean } | undefined> {
  const { store } = context;
  const target = path.join(targetFolder, name);
  if (!(await store.exists(target))) return { target, merge: false };

  // Copying into the folder it is already in: always a new name, whatever the policy —
  // "overwrite" would mean replacing a file with itself.
  if (target === sourceAbsolute || policy === "rename") {
    const freeName = await uniqueName(name, (candidate) => store.exists(path.join(targetFolder, candidate)));
    return { target: path.join(targetFolder, freeName), merge: false };
  }
  if (policy === "skip") {
    context.account(await context.countQuietly(sourceAbsolute));
    return undefined;
  }
  const existingIsFolder = (await store.stat(target).catch(() => undefined))?.isFolder;
  if (existingIsFolder !== sourceIsFolder) {
    context.fail(sourceAbsolute, `Skipped: a ${existingIsFolder ? "folder" : "file"} called "${name}" is already there.`);
    context.account(await context.countQuietly(sourceAbsolute));
    return undefined;
  }
  // Overwrite: a folder merges into the one there; a file replaces the one there.
  return { target, merge: sourceIsFolder };
}

/** Copies one file through a `.part` file. Resolves whether it arrived. */
async function copyFileSafely(source: string, target: string, size: number, context: JobContext): Promise<boolean> {
  const { store, reporter } = context;
  reporter.working(context.relative(source));
  const part = path.join(path.dirname(target), partNameFor(path.basename(target)));
  let copied = 0;
  try {
    await store.copyFile(source, part, {
      signal: context.signal,
      onBytes: (bytes) => {
        copied += bytes;
        reporter.bytes(bytes);
      },
    });
    // Only reached for "overwrite" (or a name taken since we checked): the new copy is
    // complete in the `.part` file before the old one goes.
    if (await store.exists(target)) await store.remove(target);
    await store.rename(part, target);
  } catch (error) {
    await store.remove(part).catch(() => undefined);
    if (isAbortError(error, context.signal)) throw error;
    context.fail(source, `Not copied: ${describeFileError(error)}.`);
    reporter.bytes(Math.max(0, size - copied));
    reporter.itemsDone(1);
    return false;
  }
  reporter.itemsDone(1);
  return true;
}

/** Copies a file or a folder tree into `targetFolder` as `name`. */
async function copyInto(
  source: string,
  targetFolder: string,
  name: string,
  policy: ConflictPolicy,
  context: JobContext,
): Promise<void> {
  const { store } = context;
  try {
    const facts = await store.stat(source);
    const resolved = await resolveTarget(source, facts.isFolder, targetFolder, name, policy, context);
    if (!resolved) return;
    if (!facts.isFolder) {
      await copyFileSafely(source, resolved.target, facts.size, context);
      return;
    }
    if (!resolved.merge) await store.makeFolder(resolved.target);
    for (const item of await store.readFolder(source)) {
      context.signal.throwIfAborted();
      const child = path.join(source, item.name);
      if (item.isSymbolicLink) {
        context.fail(child, "Skipped: it is a link.");
        continue;
      }
      await copyInto(child, resolved.target, item.name, policy, context);
    }
  } catch (error) {
    if (isAbortError(error, context.signal)) throw error;
    context.fail(source, `Not copied: ${describeFileError(error)}.`);
  }
}

/** Moves a file or folder tree into `targetFolder` as `name`. Resolves whether all of it moved. */
async function moveInto(
  source: string,
  targetFolder: string,
  name: string,
  policy: ConflictPolicy,
  context: JobContext,
): Promise<boolean> {
  const { store } = context;
  try {
    const facts = await store.stat(source);
    if (path.join(targetFolder, name) === source) {
      // Already where it was asked to go.
      context.account(await context.countQuietly(source));
      return true;
    }
    const resolved = await resolveTarget(source, facts.isFolder, targetFolder, name, policy, context);
    if (!resolved) return false;

    if (resolved.merge) {
      let allMoved = true;
      for (const item of await store.readFolder(source)) {
        context.signal.throwIfAborted();
        const child = path.join(source, item.name);
        if (item.isSymbolicLink) {
          context.fail(child, "Skipped: it is a link.");
          allMoved = false;
          continue;
        }
        allMoved = (await moveInto(child, resolved.target, item.name, policy, context)) && allMoved;
      }
      if (allMoved) await store.removeEmptyFolder(source);
      return allMoved;
    }

    const counts = await context.countQuietly(source);
    context.reporter.working(context.relative(source));
    try {
      // Same volume: one rename, instant whatever the size.
      await store.rename(source, resolved.target);
      context.account(counts);
      return true;
    } catch (error) {
      if (codeOf(error) !== "EXDEV") throw error;
    }

    // Another volume: copy everything, then delete the original only if all of it
    // arrived and (for a file) the copy is the same size.
    const failuresBefore = context.failureCount;
    await copyInto(source, path.dirname(resolved.target), path.basename(resolved.target), "overwrite", context);
    if (context.failureCount !== failuresBefore) return false;
    if (!facts.isFolder && (await store.stat(resolved.target)).size !== facts.size) {
      context.fail(source, "Kept the original: the copy's size doesn't match.");
      return false;
    }
    await store.remove(source);
    return true;
  } catch (error) {
    if (isAbortError(error, context.signal)) throw error;
    context.fail(source, `Not moved: ${describeFileError(error)}.`);
    return false;
  }
}

async function deleteSources(sources: ConfinedPath[], permanent: boolean, context: JobContext): Promise<void> {
  const { store, reporter } = context;
  const recycleRoot = path.join(resolveRoot(context.root), RECYCLE_FOLDER);
  for (const source of sources) {
    context.signal.throwIfAborted();
    reporter.working(source.relative);
    const counts = await context.countQuietly(source.absolute);
    try {
      if (permanent || isInRecycle(source.relative)) {
        // Something already in the bin can only go for good.
        await store.remove(source.absolute);
      } else {
        // Keep the folder structure inside the bin, so a restore knows where it came from.
        const binFolder = path.join(recycleRoot, ...source.relative.split("/").slice(0, -1));
        await store.makeFolder(binFolder);
        const name = await uniqueName(baseNameOf(source.relative), (candidate) => store.exists(path.join(binFolder, candidate)));
        try {
          await store.rename(source.absolute, path.join(binFolder, name));
        } catch (error) {
          if (codeOf(error) === "EXDEV") {
            throw new FileCenterError(`it is on a different disk from ${RECYCLE_FOLDER}; delete it permanently instead`);
          }
          throw error;
        }
      }
    } catch (error) {
      if (isAbortError(error, context.signal)) throw error;
      context.fail(source.absolute, `Not deleted: ${describeFileError(error)}.`);
    }
    context.account(counts);
  }
}

/** One top-level item going into a zip, and the name it gets there. */
export interface ZipSource {
  absolutePath: string;
  entryName: string;
}

export interface ZipWriteOptions {
  compression: ZipCompression;
  signal?: AbortSignal;
  onBytes?: (bytes: number) => void;
  onFile?: (absolute: string) => void;
  onFileDone?: () => void;
  onSkip?: (absolute: string, message: string) => void;
  /** Absolute paths to leave out — the archive's own `.part` file, when zipping its folder. */
  exclude?: ReadonlySet<string>;
}

/**
 * Top-level entry names for a set of paths: each one's own name, with a clash (two
 * `notes.txt` from different folders, via a subfolder search) numbered.
 */
export function zipSourcesFor(paths: readonly ConfinedPath[]): ZipSource[] {
  const used = new Set<string>();
  return paths.map((source) => {
    const base = safeEntryName(baseNameOf(source.relative));
    let name = base;
    for (let n = 2; used.has(name.toLowerCase()); n += 1) name = numberedName(base, n);
    used.add(name.toLowerCase());
    return { absolutePath: source.absolute, entryName: name };
  });
}

/** A backslash is legal in a Linux file name but not in a zip entry name. */
function safeEntryName(name: string): string {
  return name.replace(/\\/g, "_");
}

/** Writes sources into a zip, walking folders. Does not call `finish`. */
export async function writeZipEntries(
  sources: readonly ZipSource[],
  writer: ZipStreamWriter,
  store: FileCenterFileStore,
  options: ZipWriteOptions,
): Promise<void> {
  async function add(absolute: string, entryName: string): Promise<void> {
    options.signal?.throwIfAborted();
    const facts = await store.stat(absolute);
    if (facts.isFolder) {
      await writer.addFolder(entryName, facts.modifiedAt);
      const items = await store.readFolder(absolute);
      items.sort((a, b) => a.name.localeCompare(b.name));
      for (const item of items) {
        const child = path.join(absolute, item.name);
        if (options.exclude?.has(child)) continue;
        if (item.isSymbolicLink) {
          options.onSkip?.(child, "Left out of the zip: it is a link.");
          continue;
        }
        await add(child, `${entryName}/${safeEntryName(item.name)}`);
      }
      return;
    }
    options.onFile?.(absolute);
    try {
      await writer.addFile(entryName, store.openRead(absolute), {
        modifiedAt: facts.modifiedAt,
        compress: options.compression === "auto" && !isAlreadyCompressed(entryName),
        sizeHint: facts.size,
        signal: options.signal,
        onBytes: options.onBytes,
      });
    } catch (error) {
      if (isAbortError(error, options.signal)) throw error;
      // Half an entry is already in the archive, so it can't be skipped — the zip fails.
      throw new FileCenterError(`Could not read ${entryName}: ${describeFileError(error)}.`);
    }
    options.onFileDone?.();
  }

  for (const source of sources) await add(source.absolutePath, source.entryName);
}

async function zipSources(
  sources: ConfinedPath[],
  destination: ConfinedPath,
  requestedName: string,
  compression: ZipCompression,
  context: JobContext,
): Promise<JobOutcome> {
  const { store, reporter } = context;
  const archiveName = await uniqueName(withZipExtension(requestedName.trim()), (candidate) =>
    store.exists(path.join(destination.absolute, candidate)),
  );
  const part = path.join(destination.absolute, partNameFor(archiveName));
  const output = store.openWrite(part);
  const writer = new ZipStreamWriter(writableSink(output));
  try {
    await writeZipEntries(zipSourcesFor(sources), writer, store, {
      compression,
      signal: context.signal,
      onBytes: (bytes) => reporter.bytes(bytes),
      onFile: (absolute) => reporter.working(context.relative(absolute)),
      onFileDone: () => reporter.itemsDone(1),
      onSkip: (absolute, message) => context.fail(absolute, message),
      exclude: new Set([part]),
    });
    await writer.finish();
    output.end();
    await finished(output);
    await store.rename(part, path.join(destination.absolute, archiveName));
  } catch (error) {
    await discardPart(output, part, store);
    throw error;
  }
  return { resultPath: joinRelative(destination.relative, archiveName) };
}

/** Creates a folder. Resolves its relative path. */
export async function createFolder(
  root: string,
  parent: string,
  name: string,
  store: FileCenterFileStore,
): Promise<string> {
  const trimmed = name.trim();
  const problem = validateEntryName(trimmed);
  if (problem) throw new FileCenterError(problem);
  const folder = await confineFolder(root, parent, store);
  const target = path.join(folder.absolute, trimmed);
  if (await store.exists(target)) throw new FileCenterError(`"${trimmed}" is already there.`);
  await store.makeFolder(target);
  return joinRelative(folder.relative, trimmed);
}

export interface UploadInput {
  root: string;
  /** The folder to put it in, relative to the root. */
  folder: string;
  fileName: string;
  source: AsyncIterable<Uint8Array>;
  /** The Tools upload cap. Enforced as the bytes arrive, not after. */
  maxBytes: number;
}

export class UploadTooLargeError extends FileCenterError {}

/**
 * Streams an upload to disk. A name already taken gets `name (2)` — an upload never
 * replaces a file. Written as a `.part` file and renamed when complete, so a dropped
 * connection leaves nothing behind under the real name.
 */
export async function saveUpload(
  input: UploadInput,
  store: FileCenterFileStore,
): Promise<{ path: string; renamed: boolean }> {
  const fileName = input.fileName.trim();
  const problem = validateEntryName(fileName);
  if (problem) throw new FileCenterError(problem);
  const folder = await confineFolder(input.root, input.folder, store);
  const isTaken = (candidate: string) => store.exists(path.join(folder.absolute, candidate));
  const part = path.join(folder.absolute, partNameFor(`${fileName}.${Date.now()}`));

  const output = store.openWrite(part);
  const sink = writableSink(output);
  let received = 0;
  try {
    for await (const chunk of input.source) {
      received += chunk.length;
      if (received > input.maxBytes) {
        throw new UploadTooLargeError(`${fileName} is bigger than the upload limit.`);
      }
      await sink.write(chunk);
    }
    output.end();
    await finished(output);
    // Named at the end, not the start: another upload of the same name may have
    // finished in the meantime.
    const finalName = await uniqueName(fileName, isTaken);
    await store.rename(part, path.join(folder.absolute, finalName));
    return { path: joinRelative(folder.relative, finalName), renamed: finalName !== fileName };
  } catch (error) {
    await discardPart(output, part, store);
    throw error;
  }
}
