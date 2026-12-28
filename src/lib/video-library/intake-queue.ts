// Video Library → Intake → the queue (Min, 2026-12-17).
//
// Folders ("Intake from a folder") and picked files ("Pick files on the NAS") are queued,
// then filed one after another through the usual New Video form: Save opens the next
// item's form instead of going Home. Each item is one video.
//
// The queue lives in the browser tab (session storage), not the database: it is a
// to-do list for this sitting, never shared. These are the pure rules — what may be
// added, where the run stands, what the log says — so the screens only present them.
// The stored JSON comes back through `parseIntakeQueue`, which validates it like any
// boundary input and falls back to an empty queue.

import { z } from "zod";
import { autopilotCategories } from "./autopilot-filing";
import { DEFAULT_NEW_VIDEO_CATEGORY } from "./library-layout";
import { taxonomyListSchema } from "./schema";

/**
 * The queue's limit (Min, 2026-12-17): set on Configuration → Intake, stored as the
 * `intake_queue_limit` module setting (`settings.ts`). Here, not there, so a client
 * screen can read the range without importing the settings repository.
 */
export const DEFAULT_INTAKE_QUEUE_LIMIT = 50;
export const MIN_INTAKE_QUEUE_LIMIT = 1;
export const MAX_INTAKE_QUEUE_LIMIT = 500;

export const intakeQueueLimitSchema = z.coerce
  .number({ message: "The queue limit must be a number." })
  .int("The queue limit must be a whole number.")
  .min(MIN_INTAKE_QUEUE_LIMIT, `The queue limit must be at least ${MIN_INTAKE_QUEUE_LIMIT}.`)
  .max(MAX_INTAKE_QUEUE_LIMIT, `The queue limit can be at most ${MAX_INTAKE_QUEUE_LIMIT}.`);

/**
 * Autopilot's pause between videos, in seconds (Min, 2026-12-22): set on Configuration →
 * Intake, stored as the `intake_autopilot_pause_seconds` module setting. Long enough to
 * read the filled form before it is filed and the next one opens.
 */
export const DEFAULT_AUTOPILOT_PAUSE_SECONDS = 1;
export const MIN_AUTOPILOT_PAUSE_SECONDS = 0;
export const MAX_AUTOPILOT_PAUSE_SECONDS = 60;

export const autopilotPauseSchema = z.coerce
  .number({ message: "The autopilot pause must be a number of seconds." })
  .min(MIN_AUTOPILOT_PAUSE_SECONDS, `The autopilot pause must be at least ${MIN_AUTOPILOT_PAUSE_SECONDS} seconds.`)
  .max(MAX_AUTOPILOT_PAUSE_SECONDS, `The autopilot pause can be at most ${MAX_AUTOPILOT_PAUSE_SECONDS} seconds.`);

/**
 * The longest Configuration → Intake → "ffmpeg path" accepted (2026-12-22). Here, beside
 * the other intake limits, so the Configuration screen can read it without the settings
 * repository.
 */
export const FFMPEG_PATH_MAX = 500;

/**
 * The Log keeps every line until Clear (Min, 2026-12-22 — it was capped at 200). The one
 * real limit is this tab's session storage (about 5 MB, tens of thousands of lines),
 * which also holds the queue itself: `shedIntakeQueueLogForStorage` makes room there
 * when a save is refused, so a long log can never stop the queue being saved.
 */

/**
 * One queued video.
 * - `folder`: a release folder anywhere on the NAS, by full path (Intake from a folder).
 * - `pick`: file(s) inside the intake folder — `pickFolder` relative to it (`""` = the
 *   intake folder itself), `fileNames` the parts in order (Pick files on the NAS).
 */
export type IntakeQueueItem =
  | { kind: "folder"; folder: string; label: string }
  | { kind: "pick"; pickFolder: string; fileNames: string[]; label: string };

export type IntakeQueueLogTone = "info" | "success" | "warning";

export interface IntakeQueueLogLine {
  /** When it was written, ISO 8601. */
  at: string;
  tone: IntakeQueueLogTone;
  text: string;
}

export interface IntakeQueueState {
  /** What is still to be filed, in order. While running, the first is the one on screen. */
  items: IntakeQueueItem[];
  running: boolean;
  /** Asked once at Start (Min, 2026-12-17): erase each folder item right after it is filed. */
  eraseAfterFiling: boolean;
  /** This run's counts, for "Video 3 of 10" and the closing tally. */
  filed: number;
  skipped: number;
  /**
   * Autopilot (Min, 2026-12-22): each form fills from its parsed data, takes its sample
   * screenshots and files itself, with no one pressing anything; a failure is logged and
   * skipped.
   */
  autopilot: boolean;
  /** Autopilot's pause before each video is filed, in seconds — stored at its start. */
  autopilotPauseSeconds: number;
  /**
   * The categories Autopilot files under (Min, 2026-12-27), picked on the Queue card — JAV
   * unless changed; the first is the folder; empty files as JAV. Kept with the queue, for
   * this tab only.
   */
  autopilotCategories: string[];
  log: IntakeQueueLogLine[];
}

/** One queued item, as stored and as sent to "Autopilot on server". */
export const intakeQueueItemSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("folder"), folder: z.string().min(1), label: z.string() }),
  z.object({
    kind: z.literal("pick"),
    pickFolder: z.string(),
    fileNames: z.array(z.string().min(1)).min(1),
    label: z.string(),
  }),
]);

/** The stored queue's shape: what `parseIntakeQueue` accepts. */
export const intakeQueueSchema = z.object({
  items: z.array(intakeQueueItemSchema),
  running: z.boolean(),
  eraseAfterFiling: z.boolean(),
  filed: z.number().int().min(0),
  skipped: z.number().int().min(0),
  // Defaulted, so a queue stored before Autopilot existed still reads back.
  autopilot: z.boolean().default(false),
  autopilotPauseSeconds: autopilotPauseSchema.default(DEFAULT_AUTOPILOT_PAUSE_SECONDS),
  // Absent from a queue stored before the pick existed: JAV. Empty stays empty (JAV at filing).
  autopilotCategories: z.preprocess((names) => names ?? [DEFAULT_NEW_VIDEO_CATEGORY], taxonomyListSchema),
  log: z.array(
    z.object({ at: z.string(), tone: z.enum(["info", "success", "warning"]), text: z.string() }),
  ),
});

export function emptyIntakeQueue(): IntakeQueueState {
  return {
    items: [],
    running: false,
    eraseAfterFiling: false,
    filed: 0,
    skipped: 0,
    autopilot: false,
    autopilotPauseSeconds: DEFAULT_AUTOPILOT_PAUSE_SECONDS,
    autopilotCategories: [DEFAULT_NEW_VIDEO_CATEGORY],
    log: [],
  };
}

/**
 * The Queue card's category pick (2026-12-27), kept as picked — may be empty while the
 * reader changes it; Autopilot files an empty pick as JAV (`autopilotCategories`).
 */
export function setIntakeQueueAutopilotCategories(state: IntakeQueueState, categories: readonly string[]): IntakeQueueState {
  const picked = categories.map((name) => name.trim()).filter((name) => name !== "");
  return { ...state, autopilotCategories: picked };
}

/** The stored JSON back as a queue; anything missing, corrupt or out of shape is an empty one. */
export function parseIntakeQueue(raw: string | null | undefined): IntakeQueueState {
  if (!raw) return emptyIntakeQueue();
  try {
    const parsed = intakeQueueSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : emptyIntakeQueue();
  } catch {
    return emptyIntakeQueue();
  }
}

function trimSeparators(path: string): string {
  return path.replace(/[/\\]+$/, "");
}

/** A picked file's path relative to the intake folder, for comparing items. */
function pickedPath(pickFolder: string, fileName: string): string {
  const folder = trimSeparators(pickFolder);
  return folder === "" ? fileName : `${folder}/${fileName}`;
}

function pickedPathsOf(item: IntakeQueueItem): string[] {
  return item.kind === "pick" ? item.fileNames.map((name) => pickedPath(item.pickFolder, name)) : [];
}

/** Why an item can't join the queue as it stands, or `undefined` when it can. */
function refusalOf(items: readonly IntakeQueueItem[], item: IntakeQueueItem): string | undefined {
  if (item.kind === "folder") {
    const folder = trimSeparators(item.folder);
    const taken = items.some((queued) => queued.kind === "folder" && trimSeparators(queued.folder) === folder);
    return taken ? "already in the queue" : undefined;
  }
  const taken = new Set(items.flatMap(pickedPathsOf));
  const clash = pickedPathsOf(item).find((path) => taken.has(path));
  return clash === undefined ? undefined : `${clash} is already in the queue`;
}

export interface AddToIntakeQueueResult {
  state: IntakeQueueState;
  added: IntakeQueueItem[];
  refused: { item: IntakeQueueItem; reason: string }[];
}

/**
 * Adds items at the end, in order. One already queued — the same folder, or a picked file
 * another item holds — is refused with the reason, and the rest still go in. `limit` (the
 * Configuration screen's queue limit, 2026-12-17) caps how many the queue holds: past it,
 * each item is refused as "the queue is full".
 */
export function addToIntakeQueue(
  state: IntakeQueueState,
  items: readonly IntakeQueueItem[],
  limit: number = Number.POSITIVE_INFINITY,
): AddToIntakeQueueResult {
  const next = [...state.items];
  const added: IntakeQueueItem[] = [];
  const refused: AddToIntakeQueueResult["refused"] = [];
  for (const item of items) {
    const reason = next.length >= limit ? `the queue is full (limit ${limit})` : refusalOf(next, item);
    if (reason) {
      refused.push({ item, reason });
      continue;
    }
    next.push(item);
    added.push(item);
  }
  return { state: { ...state, items: next }, added, refused };
}

/** Whether a folder is queued already — `FolderBrowser` shows those ticked and locked. */
export function queuedFolderPaths(state: IntakeQueueState): string[] {
  return state.items.flatMap((item) => (item.kind === "folder" ? [item.folder] : []));
}

/** Takes one item out, by its place in the list. A bad index changes nothing. */
export function removeFromIntakeQueue(state: IntakeQueueState, index: number): IntakeQueueState {
  if (index < 0 || index >= state.items.length) return state;
  return { ...state, items: state.items.filter((_, at) => at !== index) };
}

/** Empties the list and stops; the log stays until it is cleared on its own. */
export function clearIntakeQueueItems(state: IntakeQueueState): IntakeQueueState {
  return { ...state, items: [], running: false, autopilot: false };
}

export function clearIntakeQueueLog(state: IntakeQueueState): IntakeQueueState {
  return { ...state, log: [] };
}

/** Adds one log line. Nothing is dropped: the Log grows until Clear (Min, 2026-12-22). */
export function appendIntakeQueueLog(
  state: IntakeQueueState,
  tone: IntakeQueueLogTone,
  text: string,
  now: Date = new Date(),
): IntakeQueueState {
  return { ...state, log: [...state.log, { at: now.toISOString(), tone, text }] };
}

/**
 * Room in a full session storage (Min, 2026-12-22): the state with the older half of
 * its log dropped and a warning line in their place, saying how many went. Only the
 * log is ever shed, never a queued video. `undefined` when the log is already too short
 * for shedding to help, and the caller gives up as it did before.
 */
export function shedIntakeQueueLogForStorage(state: IntakeQueueState, now: Date = new Date()): IntakeQueueState | undefined {
  if (state.log.length <= 2) return undefined;
  const dropped = Math.ceil(state.log.length / 2);
  const notice: IntakeQueueLogLine = {
    at: now.toISOString(),
    tone: "warning",
    text: `${dropped} older log line${dropped === 1 ? " was" : "s were"} dropped: this browser tab's storage is full. Clear the log to start afresh.`,
  };
  return { ...state, log: [notice, ...state.log.slice(dropped)] };
}

function plural(count: number, noun: string): string {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

/**
 * Starts a run: counts reset, the erase answer stored, a log line written. An empty queue
 * can't start.
 */
export function startIntakeQueue(state: IntakeQueueState, eraseAfterFiling: boolean, now?: Date): IntakeQueueState {
  if (state.items.length === 0) throw new Error("The queue is empty.");
  const started = { ...state, running: true, eraseAfterFiling, filed: 0, skipped: 0, autopilot: false };
  const erase = eraseAfterFiling ? " — each folder is erased once its video is filed" : "";
  return appendIntakeQueueLog(started, "info", `Queue started: ${plural(state.items.length, "video")}${erase}.`, now);
}

/**
 * Starts an Autopilot run (Min, 2026-12-22): the same run as Start, but each video is
 * filed with no one pressing anything, `pauseSeconds` after its form fills. An empty
 * queue can't start; the pause is checked like the setting it comes from.
 */
export function startIntakeAutopilot(
  state: IntakeQueueState,
  eraseAfterFiling: boolean,
  pauseSeconds: number,
  now?: Date,
): IntakeQueueState {
  if (state.items.length === 0) throw new Error("The queue is empty.");
  const pause = autopilotPauseSchema.parse(pauseSeconds);
  const started = {
    ...state,
    running: true,
    eraseAfterFiling,
    filed: 0,
    skipped: 0,
    autopilot: true,
    autopilotPauseSeconds: pause,
  };
  const erase = eraseAfterFiling ? " — each folder is erased once its video is filed" : "";
  return appendIntakeQueueLog(
    started,
    "info",
    `Autopilot started: ${plural(state.items.length, "video")}, ${pause} s pause each, ${categoriesPhrase(state.autopilotCategories)}${erase}.`,
    now,
  );
}

/** "filing under JAV, Drama" — for the run's start line. */
function categoriesPhrase(categories: readonly string[]): string {
  return `filing under ${autopilotCategories(categories).join(", ")}`;
}

/** "Autopilot is done for 8 entries." — with the skipped count when any were skipped. */
export function autopilotDoneMessage(state: Pick<IntakeQueueState, "filed" | "skipped">): string {
  const entries = `${state.filed} ${state.filed === 1 ? "entry" : "entries"}`;
  return `Autopilot is done for ${entries}${state.skipped > 0 ? ` (${state.skipped} skipped)` : ""}.`;
}

/** The item on screen while running; `undefined` otherwise. */
export function currentIntakeQueueItem(state: IntakeQueueState): IntakeQueueItem | undefined {
  return state.running ? state.items[0] : undefined;
}

/** "Video `position` of `total`" for the run. Items added mid-run count toward the total. */
export function intakeQueuePosition(state: IntakeQueueState): { position: number; total: number } {
  const done = state.filed + state.skipped;
  return { position: done + 1, total: done + state.items.length };
}

/**
 * The current item is done — filed or skipped: it leaves the list and the count moves.
 * When it was the last, the run ends with the tally in the log.
 */
export function finishCurrentIntakeQueueItem(
  state: IntakeQueueState,
  outcome: "filed" | "skipped",
  now?: Date,
): IntakeQueueState {
  if (!state.running || state.items.length === 0) return state;
  const advanced: IntakeQueueState = {
    ...state,
    items: state.items.slice(1),
    filed: state.filed + (outcome === "filed" ? 1 : 0),
    skipped: state.skipped + (outcome === "skipped" ? 1 : 0),
  };
  if (advanced.items.length > 0) return advanced;
  // `autopilot` stays as it was, so the screen that finished the run can tell it was one.
  return appendIntakeQueueLog(
    { ...advanced, running: false },
    "info",
    advanced.autopilot
      ? autopilotDoneMessage(advanced)
      : `Queue finished: ${advanced.filed} filed, ${advanced.skipped} skipped.`,
    now,
  );
}

/** "Autopilot stopped: 3 filed, 1 skipped, 2 videos still queued." — browser and server runs alike. */
export function stoppedMessage(run: string, filed: number, skipped: number, remaining: number): string {
  return `${run} stopped: ${filed} filed, ${skipped} skipped, ${plural(remaining, "video")} still queued.`;
}

/** Stops the run with what is left still queued, for later. */
export function stopIntakeQueue(state: IntakeQueueState, now?: Date): IntakeQueueState {
  if (!state.running) return state;
  return appendIntakeQueueLog(
    { ...state, running: false, autopilot: false },
    "info",
    stoppedMessage(state.autopilot ? "Autopilot" : "Queue", state.filed, state.skipped, state.items.length),
    now,
  );
}

/** What the New Video page was opened for, from its URL or its prefill. */
export type IntakeQueueTarget =
  | { kind: "folder"; folder: string }
  | { kind: "pick"; pickFolder: string; fileNames: readonly string[] };

/** Whether a queue item is the one this page shows: same folder, or same picked files in order. */
export function intakeQueueItemMatches(item: IntakeQueueItem, target: IntakeQueueTarget): boolean {
  if (item.kind === "folder") {
    return target.kind === "folder" && trimSeparators(item.folder) === trimSeparators(target.folder);
  }
  return (
    target.kind === "pick" &&
    trimSeparators(item.pickFolder) === trimSeparators(target.pickFolder) &&
    item.fileNames.length === target.fileNames.length &&
    item.fileNames.every((name, index) => name === target.fileNames[index])
  );
}

/** The running queue's current item when it is the one this page shows; `undefined` otherwise. */
export function intakeQueueItemOnPage(
  state: IntakeQueueState,
  target: IntakeQueueTarget | undefined,
): IntakeQueueItem | undefined {
  const current = currentIntakeQueueItem(state);
  return current && target && intakeQueueItemMatches(current, target) ? current : undefined;
}

/** The last segment of a path, for a folder item's label. */
export function folderLabelOf(folder: string): string {
  const trimmed = trimSeparators(folder);
  return trimmed.slice(Math.max(trimmed.lastIndexOf("/"), trimmed.lastIndexOf("\\")) + 1) || trimmed;
}

/** A path's parent, or the path itself at the top — where to reopen a browser after queueing. */
export function parentFolderOf(folder: string): string {
  const trimmed = trimSeparators(folder);
  const cut = Math.max(trimmed.lastIndexOf("/"), trimmed.lastIndexOf("\\"));
  return cut <= 0 ? folder : trimmed.slice(0, cut);
}
