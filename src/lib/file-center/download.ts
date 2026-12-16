import path from "node:path";
import type { Writable } from "node:stream";
import { writableSink, ZipStreamWriter } from "../zip";
import { FileCenterError } from "./errors";
import { inlineContentType } from "./kinds";
import { writeZipEntries, zipSourcesFor, type ZipSource } from "./operations";
import { baseNameOf, confine, isSameOrInside, parentOf, resolveRoot, type ConfinedPath } from "./paths";
import type { FileCenterFileStore } from "./ports";

// Getting files from the NAS to the reader's device: one file as it is, several (or a
// folder) as a zip built while it downloads. Nothing is staged on disk or held whole in
// memory either way.

export type DownloadPlan =
  | {
      kind: "file";
      absolutePath: string;
      fileName: string;
      size: number;
      /** Set when the browser may show it inline; otherwise it always downloads. */
      inlineType?: string;
    }
  | { kind: "zip"; archiveName: string; sources: ZipSource[] };

/**
 * The `Content-Disposition` header for a download.
 *
 * `filename*=UTF-8''…` carries the real name; the plain `filename=` beside it must still
 * be present and must hold no quote, backslash or non-ASCII byte, or older clients
 * reject the whole header. Same rule as the CSV browser's export route.
 */
export function contentDisposition(disposition: "inline" | "attachment", fileName: string): string {
  const ascii = fileName.replace(/[^\x20-\x7E]/g, "_").replace(/["\\]/g, "_") || "download";
  return `${disposition}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
}

/** `YYYY-MM-DD` in local time, for a default archive name. */
function localDate(now: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/**
 * Works out what a download of `paths` is. Every path is confined first.
 *
 * Archive names: one folder → `Folder.zip`; several items → `<their folder>-<date>.zip`.
 */
export async function planDownload(
  root: string,
  paths: readonly string[],
  store: FileCenterFileStore,
  now: Date = new Date(),
): Promise<DownloadPlan> {
  if (paths.length === 0) throw new FileCenterError("Select at least one item.");
  const confined: ConfinedPath[] = [];
  for (const requested of paths) confined.push(await confine(root, requested, store));
  const sources = confined.filter(
    (source) => !confined.some((other) => other !== source && other.relative !== source.relative && isSameOrInside(other.absolute, source.absolute)),
  );

  if (sources.length === 1) {
    const only = sources[0];
    const facts = await store.stat(only.absolute);
    const name = only.relative === "" ? path.basename(resolveRoot(root)) : baseNameOf(only.relative);
    if (!facts.isFolder) {
      return { kind: "file", absolutePath: only.absolute, fileName: name, size: facts.size, inlineType: inlineContentType(name) };
    }
    return { kind: "zip", archiveName: `${name}.zip`, sources: zipSourcesFor(sources) };
  }

  const parent = parentOf(sources[0].relative) ?? "";
  const folderName = parent === "" ? path.basename(resolveRoot(root)) : baseNameOf(parent);
  return { kind: "zip", archiveName: `${folderName}-${localDate(now)}.zip`, sources: zipSourcesFor(sources) };
}

/**
 * Streams a zip plan into `output` and ends it. Compression is "auto": media is stored,
 * everything else deflated. `signal` stops it when the reader cancels the download.
 */
export async function writeDownloadZip(
  plan: Extract<DownloadPlan, { kind: "zip" }>,
  output: Writable,
  store: FileCenterFileStore,
  signal?: AbortSignal,
): Promise<void> {
  const writer = new ZipStreamWriter(writableSink(output));
  await writeZipEntries(plan.sources, writer, store, { compression: "auto", signal });
  await writer.finish();
  output.end();
}
