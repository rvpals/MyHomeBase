"use client";

// The Video Library intake queue's storage (Min, 2026-12-17): this browser tab's session
// storage, so it survives the trip between Intake and the New Video form and a reload,
// and is gone when the tab closes. Never the database — it is one sitting's to-do list.
//
// One store, read through `useSyncExternalStore`, so the Intake panel, the queue bar and
// the editor all see the same queue and re-render when any of them changes it. The
// rules (what may be added, where the run stands) are `intake-queue.ts` in lib; this
// file only stores and hands out.
//
// Route-local: it knows this module's hrefs.

import { useSyncExternalStore } from "react";
import { notifySuccess, notifyWarning } from "@/components/toast-notify";
import {
  addToIntakeQueue,
  autopilotDoneMessage,
  emptyIntakeQueue,
  parseIntakeQueue,
  shedIntakeQueueLogForStorage,
  type AddToIntakeQueueResult,
  type IntakeQueueItem,
  type IntakeQueueState,
} from "@/lib/video-library/intake-queue";
import { videoLibraryNewFolderHref, videoLibraryNewPickHref, videoLibrarySectionHref } from "./video-library-sections";

const STORAGE_KEY = "myhomebase:video-intake-queue";
const CHANGE_EVENT = "myhomebase:video-intake-queue-change";

const SERVER_SNAPSHOT = emptyIntakeQueue();

// The parsed queue for the raw string last read: `useSyncExternalStore` needs the same
// object back while nothing changed, or it re-renders forever.
let cached: { raw: string | null; state: IntakeQueueState } | undefined;

function readRaw(): string | null {
  try {
    return window.sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function getSnapshot(): IntakeQueueState {
  const raw = readRaw();
  if (cached && cached.raw === raw) return cached.state;
  cached = { raw, state: parseIntakeQueue(raw) };
  return cached.state;
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange);
  // Another tab's session storage is its own, so `storage` events never concern us.
  return () => window.removeEventListener(CHANGE_EVENT, onChange);
}

/** Most halvings of the log tried before a refused save gives up. 2^20 lines is far past any real log. */
const MAX_SHED_ATTEMPTS = 20;

/**
 * Applies a change to the stored queue and tells every reader. Returns the new state.
 *
 * The Log has no line cap (Min, 2026-12-22), so a long one can fill this tab's session
 * storage. When a save is refused, the older half of the log is shed and the save tried
 * again, so the queue itself is always saved. Only a log too short to shed, or storage
 * that refuses even then (blocked), loses the change.
 */
export function updateIntakeQueue(change: (state: IntakeQueueState) => IntakeQueueState): IntakeQueueState {
  let next = change(getSnapshot());
  for (let attempt = 0; ; attempt += 1) {
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      break;
    } catch {
      const shed = attempt < MAX_SHED_ATTEMPTS ? shedIntakeQueueLogForStorage(next) : undefined;
      // Nothing left to shed: the change is lost, and the queue stays as it was.
      if (shed === undefined) break;
      next = shed;
    }
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
  return next;
}

/** The queue as stored right now — for async work (Autopilot) checking it was not stopped meanwhile. */
export function readIntakeQueue(): IntakeQueueState {
  return getSnapshot();
}

/** The queue, live. Empty on the server and on the first client render. */
export function useIntakeQueue(): [IntakeQueueState, typeof updateIntakeQueue] {
  const state = useSyncExternalStore(subscribe, getSnapshot, () => SERVER_SNAPSHOT);
  // A module-level function: already stable, so no `useCallback`.
  return [state, updateIntakeQueue];
}

/**
 * Adds items to the queue (Add to queue, on both Intake screens), then says what happened
 * in one toast: how many went in and why any did not. Returns how many were added.
 */
export function addItemsToIntakeQueue(items: readonly IntakeQueueItem[], limit: number): number {
  const result: AddToIntakeQueueResult = addToIntakeQueue(getSnapshot(), items, limit);
  updateIntakeQueue(() => result.state);
  const { added, refused } = result;
  const addedText = `${added.length} added to the queue`;
  if (refused.length === 0) {
    notifySuccess(added.length === 1 ? `${added[0]?.label} added to the queue.` : `${addedText}.`);
  } else {
    const reasons = refused.map((entry) => `${entry.item.label}: ${entry.reason}`).join("; ");
    notifyWarning(`${addedText}, ${refused.length} not — ${reasons}`);
  }
  return added.length;
}

/**
 * The toast that closes an Autopilot run (Min, 2026-12-22): shown by whichever screen
 * finished the last item, when that change ended an Autopilot run.
 */
export function announceAutopilotDone(before: IntakeQueueState, after: IntakeQueueState): void {
  if (before.running && !after.running && after.autopilot) notifySuccess(autopilotDoneMessage(after));
}

/** The New Video form for a queue item: the same URL File it opens. */
export function intakeQueueItemHref(item: IntakeQueueItem): string {
  return item.kind === "folder" ? videoLibraryNewFolderHref(item.folder) : videoLibraryNewPickHref(item.pickFolder, item.fileNames);
}

/** Where a run goes next: the next item's form, or back to Intake when it is over. */
export function intakeQueueNextHref(state: IntakeQueueState): string {
  const next = state.running ? state.items[0] : undefined;
  return next ? intakeQueueItemHref(next) : videoLibrarySectionHref("intake");
}
