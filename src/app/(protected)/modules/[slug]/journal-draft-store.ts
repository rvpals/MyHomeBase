"use client";

// Where the New Entry form keeps its unsaved draft: this browser's localStorage, so it
// survives a closed tab, a reload and a trip to another module, and since 2026-12-28
// the server as well (migration 0219), so it follows the writer to another device.
// The browser copy is written first and synchronously: a closing tab can't be relied
// on to finish a server call. The rules (shape, parsing, what counts as empty, which
// copy is newer) are lib's journal/draft.ts; this file only reads, writes and clears.
//
// Every call swallows a storage or network failure (private mode, blocked site data,
// full store, server unreachable): losing the draft is not worth breaking the form over.

import { parseJournalDraft, type JournalDraft } from "@/lib/journal";
import { discardJournalDraftAction, saveJournalDraftAction } from "./journal-draft-actions";

/** The stored draft, or undefined when there is none or it can't be read. */
export function readJournalDraft(key: string): JournalDraft | undefined {
  try {
    return parseJournalDraft(window.localStorage.getItem(key));
  } catch {
    return undefined;
  }
}

export function writeJournalDraft(key: string, draft: JournalDraft): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(draft));
  } catch {
    // Not remembered; the form itself is untouched.
  }
}

export function clearJournalDraft(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Nothing more to do.
  }
}

/**
 * What the form has queued for storage but not yet written: a draft, "clear", or
 * nothing. Held in a ref by the form so the debounce timer, the tab's `pagehide` and
 * the form's unmount all write the same latest value.
 */
export type PendingJournalDraft = JournalDraft | "clear" | null;

/**
 * Writes whatever is queued and empties the queue. Returns the draft's `savedAt`
 * after a write, null after a clear, and undefined when nothing was queued.
 */
export function flushPendingJournalDraft(
  key: string,
  pending: { current: PendingJournalDraft },
): string | null | undefined {
  const next = pending.current;
  if (next === null) return undefined;
  pending.current = null;
  if (next === "clear") {
    clearJournalDraft(key);
    return null;
  }
  writeJournalDraft(key, next);
  return next.savedAt;
}

/** Sends a draft to the server copy, fire and forget. The browser copy still holds it on failure. */
export function sendJournalDraftToServer(draft: JournalDraft): void {
  saveJournalDraftAction(draft).catch(() => {});
}

/** Removes the server copy, fire and forget. */
export function removeJournalDraftFromServer(): void {
  discardJournalDraftAction().catch(() => {});
}

/**
 * The server-copy twin of `flushPendingJournalDraft`: sends whatever is queued and
 * empties the queue. Kept separate because the server is written less often than
 * the browser (every few seconds, not every second).
 */
export function flushPendingServerJournalDraft(pending: { current: PendingJournalDraft }): void {
  const next = pending.current;
  if (next === null) return;
  pending.current = null;
  if (next === "clear") removeJournalDraftFromServer();
  else sendJournalDraftToServer(next);
}
