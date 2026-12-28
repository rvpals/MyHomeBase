// Video Library → Intake with metadata (Min, 2026-12-28): what one queued video is.
//
// An item is a NAME in the input folder: a `.mp4` file (`NSIS-0449 (some note).mp4`, one
// video) or a sub-folder (`DEVR-066 (some note)/`, one video whose every `.mp4` is a
// part). The run builds `<output>/<ID>/` from it with Video Library Preparation's
// per-video step, then files that folder with the Intake's own Autopilot steps.
//
// Pure and client-safe: no Node, no barrel. The screen and the queue store import it.

import { z } from "zod";

export type IntakeMetadataItemKind = "file" | "folder";

/** One queued video: a file or a sub-folder directly inside the input folder. */
export interface IntakeMetadataItem {
  kind: IntakeMetadataItemKind;
  /** Its name in the input folder: never a path. */
  name: string;
}

/** What the screen lists from the input folder, before anything is queued. */
export interface IntakeMetadataCandidate extends IntakeMetadataItem {
  /** Upper-case video ID from the name, or `""`. */
  videoCode: string;
  /** The text in the name's first `( … )`; becomes `<personal_note>`. */
  personalNote: string;
  /** The `.mp4` files it holds: 1 for a file, every `.mp4` of a folder. */
  partCount: number;
  /** Why it cannot be queued (no ID, no `.mp4`, a repeated ID), or `undefined`. */
  skipReason?: string;
}

/** A name in the input folder: one segment, no separators, not `.`/`..`. */
const itemNameSchema = z
  .string()
  .trim()
  .min(1, "An item has no name.")
  .max(400, "That name is too long.")
  .refine((name) => !/[\\/]/.test(name) && name !== "." && name !== "..", "An item must be a name inside the input folder.");

export const intakeMetadataItemSchema = z.object({
  kind: z.enum(["file", "folder"]),
  name: itemNameSchema,
});

/** Whether two items are the same video (same kind, same name). */
export function sameIntakeMetadataItem(a: IntakeMetadataItem, b: IntakeMetadataItem): boolean {
  return a.kind === b.kind && a.name === b.name;
}

const MP4_NAME = /\.mp4$/i;

/**
 * The run's items as the job registry keeps them — `{ label }` is the input name —
 * turned back into queue items, for "Back to the queue". A name ending `.mp4` is a
 * file; anything else a folder (the screen never lists a folder named `*.mp4`).
 */
export function itemsFromRemaining(remaining: readonly { label: string }[]): IntakeMetadataItem[] {
  return remaining.map(({ label }) => ({ kind: MP4_NAME.test(label) ? "file" : "folder", name: label }));
}

/**
 * Adds the picked candidates to a queue, A–Z order kept as picked. Refused: one that
 * cannot be queued, one already queued, and anything past `limit`. Returns the new queue
 * and how many were added / left out, for the screen's toast.
 */
export function addToIntakeMetadataQueue(
  queue: readonly IntakeMetadataItem[],
  picked: readonly IntakeMetadataCandidate[],
  limit: number,
): { items: IntakeMetadataItem[]; added: number; alreadyQueued: number; overLimit: number; unusable: number } {
  const items = [...queue];
  let added = 0;
  let alreadyQueued = 0;
  let overLimit = 0;
  let unusable = 0;
  for (const candidate of picked) {
    if (candidate.skipReason !== undefined) {
      unusable += 1;
      continue;
    }
    const item: IntakeMetadataItem = { kind: candidate.kind, name: candidate.name };
    if (items.some((queued) => sameIntakeMetadataItem(queued, item))) {
      alreadyQueued += 1;
      continue;
    }
    if (items.length >= limit) {
      overLimit += 1;
      continue;
    }
    items.push(item);
    added += 1;
  }
  return { items, added, alreadyQueued, overLimit, unusable };
}
