"use client";

// Where the New Entry form keeps its unsaved draft: this browser's localStorage, so it
// survives a closed tab, a reload and a trip to another module. Never the database — a
// draft is one writer's unfinished page on one device. The rules (shape, parsing, what
// counts as empty) are lib's journal/draft.ts; this file only reads, writes and clears.
//
// Every call swallows a storage failure (private mode, blocked site data, full store):
// losing the draft is not worth breaking the form over.

import { parseJournalDraft, type JournalDraft } from "@/lib/journal";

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
