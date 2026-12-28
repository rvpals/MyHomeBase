// What the Intake with metadata screen lists from the input folder (Min, 2026-12-28):
// every `.mp4` at its top level (one video each) and every sub-folder (one video each,
// its `.mp4` files the parts), with the ID and note read from the name and why one
// can't be queued. Nothing is changed.

import path from "node:path";
import { checkVideoPrepRun, planPrepItems, planVrItems, isInputFileName, type VideoPrepFileStore } from "@/lib/video-prep";
import type { IntakeMetadataCandidate } from "./items";

export interface IntakeMetadataListing {
  /** The input folder, resolved inside the root. */
  inputPath: string;
  candidates: IntakeMetadataCandidate[];
  /** Top-level files that are not `.mp4`, left alone. */
  otherFiles: number;
}

/**
 * Lists the input folder. Throws a worded `VideoPrepError` for a folder outside the root
 * or missing. Files first (A–Z), then folders (natural order). A repeated ID is marked on
 * the later one, across files and folders alike.
 */
export async function listIntakeMetadataInput(
  root: string,
  rawInputPath: string,
  files: VideoPrepFileStore,
): Promise<IntakeMetadataListing> {
  // The output is not chosen yet: the input stands in for it, so only the input is checked.
  const { inputPath } = await checkVideoPrepRun(
    { inputPath: rawInputPath, outputPath: rawInputPath, cleanUpInput: false },
    root,
    files,
  );
  const topLevel = await files.listFiles(inputPath);
  const fileItems = planPrepItems(topLevel.filter(isInputFileName));
  const folders: { name: string; fileNames: string[] }[] = [];
  for (const name of await files.listFolders(inputPath)) {
    if (name.startsWith(".") || name.startsWith("@")) continue; // .DS_Store-likes and Synology's @eaDir
    folders.push({ name, fileNames: await files.listFiles(path.join(inputPath, name)) });
  }
  const folderItems = planVrItems(folders);

  const seen = new Map<string, string>();
  const candidates: IntakeMetadataCandidate[] = [];
  for (const [kind, plan] of [
    ...fileItems.map((item) => ["file", item] as const),
    ...folderItems.map((item) => ["folder", item] as const),
  ]) {
    let skipReason = plan.skipReason;
    if (skipReason === undefined && plan.videoCode !== "") {
      const first = seen.get(plan.videoCode);
      if (first !== undefined) skipReason = `same video ID (${plan.videoCode}) as ${first}`;
      else seen.set(plan.videoCode, plan.fileName);
    }
    candidates.push({
      kind,
      name: plan.fileName,
      videoCode: plan.videoCode,
      personalNote: plan.personalNote,
      partCount: plan.files.length,
      ...(skipReason !== undefined ? { skipReason } : {}),
    });
  }
  return { inputPath, candidates, otherFiles: topLevel.length - fileItems.length };
}
